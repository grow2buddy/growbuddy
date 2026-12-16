/**
 * 声纹认人（M6）：主进程侧。
 *
 * 模型是 3D-Speaker 的 CAM++（中文，16k，192 维），运行时用 sherpa-onnx-node，
 * 它能直接把 16k PCM 变成 embedding，省掉自己写 Kaldi fbank 的坑。
 *
 * 三件事在这里收口：
 * 1. 找模型 / 加载运行时（找不到就「不可用」，不许把语音链路带崩）；
 * 2. 一句话 → 向量 → 跟已注册的孩子比，给出三档判断；
 * 3. 注册：让孩子在终端上按住按钮说三句，攒够三段取质心存进设置。
 *
 * 这个文件不 import electron，路径从外面注入，单测不需要真的模型。
 */

import { mkdirSync, existsSync, statSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppData } from '../../shared/types'
import {
  VOICEPRINT_SAMPLES,
  averageVector,
  clampThreshold,
  compareVoiceprints,
  normalizeVoiceprints,
  uncertainFloorOf,
  usableSample,
  type VoiceprintGuess,
  type VoiceprintProfile
} from '../../shared/voiceprint'

export interface VoiceprintModel {
  createStream(): {
    /**
     * enableExternalBuffer 必须显式关掉：sherpa 默认用外部缓冲区，
     * 而 Electron 的 V8 不允许外部 ArrayBuffer，会直接报
     * 「External buffers are not allowed」（真机上就是这么炸的）。
     */
    acceptWaveform(input: { samples: Float32Array; sampleRate: number; enableExternalBuffer?: boolean }): void
    inputFinished?(): void
    free?(): void
  }
  compute(stream: unknown, enableExternalBuffer?: boolean): Float32Array | number[]
}

export interface VoiceprintExtractor {
  extractor: VoiceprintModel
}

export interface RegistrationState {
  childId: string
  collected: number
  total: number
  startedAt: number
}

export interface VoiceprintEngineOptions {
  getData: () => AppData | null
  store?: { mutate: (mutator: (data: AppData) => void) => Promise<unknown> }
  /** 按顺序找模型文件；都找不到就是不可用（不联网下载，装包自带） */
  modelPaths: string[]
  log?: (event: string, data?: Record<string, unknown>) => void
  now?: () => Date
  sampleRate?: number
  /** 测试用：注入假的抽取器，绕开原生模块 */
  loadExtractor?: (modelPath: string) => Promise<VoiceprintModel | null>
}

export interface VoiceprintCaptureResult {
  transcript: string
  reply: string
  done: boolean
}

export interface VoiceprintEngine {
  /** 运行时 + 模型是否就绪（第一次调用才真正加载） */
  ready(): Promise<boolean>
  enabled(): boolean
  setEnabled(value: boolean): Promise<void>
  /** 家长端调认人阈值：越高越严 */
  threshold(): number
  setThreshold(value: number): Promise<void>
  /** 这一句是谁说的；关闭、没档案、模型不可用时返回 null（调用方按默认孩子处理） */
  identify(pcm: Buffer): Promise<VoiceprintGuess | null>
  /** 注册模式下这一句当样本；不在注册模式返回 null */
  capture(deviceId: string, pcm: Buffer): Promise<VoiceprintCaptureResult | null>
  startRegistration(childId: string): boolean
  cancelRegistration(): void
  registration(): RegistrationState | null
  clearProfile(childId: string): Promise<void>
  profiles(): Array<{ childId: string; samples: number; updatedAt: string }>
}

const DEFAULT_RATE = 16_000

function pcmToSamples(pcm: Buffer): Float32Array {
  const count = Math.floor(pcm.length / 2)
  const samples = new Float32Array(count)
  for (let i = 0; i < count; i += 1) {
    const value = pcm.readInt16LE(i * 2)
    samples[i] = value < 0 ? value / 32768 : value / 32767
  }
  return samples
}

export function createVoiceprintEngine(options: VoiceprintEngineOptions): VoiceprintEngine {
  const rate = options.sampleRate ?? DEFAULT_RATE
  const now = options.now ?? (() => new Date())
  let extractor: VoiceprintModel | null = null
  let loadFailedUntil = 0
  let loading: Promise<VoiceprintModel | null> | null = null
  let registration: RegistrationState | null = null
  const vectors: number[][] = []

  const log = (event: string, data?: Record<string, unknown>) => options.log?.(event, data)

  function settings() {
    return normalizeVoiceprints(options.getData()?.settings.hardware.terminal?.voiceprint)
  }

  async function loadExtractor(): Promise<VoiceprintModel | null> {
    if (extractor) return extractor
    if (Date.now() < loadFailedUntil) return null
    if (loading) return loading
    loading = (async () => {
      /* 测试注入的抽取器不需要模型文件；线上必须先确认模型在盘上 */
      const injected = options.loadExtractor
      const modelPath = injected
        ? 'injected'
        : options.modelPaths.find((path) => {
            try {
              return existsSync(path) && statSync(path).size > 1024
            } catch {
              return false
            }
          })
      if (!modelPath) {
        log('voiceprint.model-missing', { tried: options.modelPaths })
        loadFailedUntil = Date.now() + 60_000
        return null
      }
      try {
        const build =
          injected ??
          (async (path: string) => {
            const mod = (await import('sherpa-onnx-node')) as unknown as {
              default?: { SpeakerEmbeddingExtractor?: new (config: unknown) => VoiceprintModel }
              SpeakerEmbeddingExtractor?: new (config: unknown) => VoiceprintModel
            }
            const api = mod.default ?? mod
            const Ctor = api.SpeakerEmbeddingExtractor
            if (!Ctor) throw new Error('sherpa-onnx-node 里没有 SpeakerEmbeddingExtractor')
            return new Ctor({ model: path, numThreads: 1, debug: false, provider: 'cpu' })
          })
        const built = await build(modelPath)
        if (!built) throw new Error('抽取器初始化失败')
        extractor = built
        log('voiceprint.ready', { model: modelPath })
        return built
      } catch (error) {
        loadFailedUntil = Date.now() + 60_000
        log('voiceprint.load-failed', { error: error instanceof Error ? error.message : String(error) })
        return null
      } finally {
        loading = null
      }
    })()
    return loading
  }

  async function embed(pcm: Buffer): Promise<number[] | null> {
    const model = await loadExtractor()
    if (!model) return null
    const startedAt = Date.now()
    try {
      const stream = model.createStream()
      stream.acceptWaveform({ samples: pcmToSamples(pcm), sampleRate: rate, enableExternalBuffer: false })
      stream.inputFinished?.()
      const vector = model.compute(stream, false)
      stream.free?.()
      const list = Array.from(vector as ArrayLike<number>)
      if (!list.length) return null
      log('voiceprint.embed', { ms: Date.now() - startedAt, dim: list.length })
      return list
    } catch (error) {
      log('voiceprint.embed-failed', { error: error instanceof Error ? error.message : String(error) })
      return null
    }
  }

  function childName(childId: string): string {
    return options.getData()?.children.find((child) => child.id === childId)?.name ?? '这个孩子'
  }

  return {
    async ready(): Promise<boolean> {
      return Boolean(await loadExtractor())
    },

    enabled(): boolean {
      return settings().enabled
    },

    async setEnabled(value: boolean): Promise<void> {
      if (!options.store) return
      await options.store.mutate((data) => {
        const terminal = data.settings.hardware.terminal
        terminal.voiceprint = { ...normalizeVoiceprints(terminal.voiceprint), enabled: value }
      })
      log('voiceprint.toggle', { enabled: value })
    },

    threshold(): number {
      return settings().threshold
    },

    async setThreshold(value: number): Promise<void> {
      if (!options.store) return
      const threshold = clampThreshold(value)
      await options.store.mutate((data) => {
        const terminal = data.settings.hardware.terminal
        terminal.voiceprint = { ...normalizeVoiceprints(terminal.voiceprint), threshold }
      })
      log('voiceprint.threshold', { threshold, floor: uncertainFloorOf(threshold) })
    },

    async identify(pcm: Buffer): Promise<VoiceprintGuess | null> {
      const current = settings()
      if (!current.enabled) return null
      const children = new Set((options.getData()?.children ?? []).map((child) => child.id))
      const candidates: Record<string, VoiceprintProfile> = {}
      for (const [childId, profile] of Object.entries(current.profiles)) {
        // 孩子删了、档案留着也不用：别把话算到不存在的人头上
        if (children.has(childId)) candidates[childId] = profile
      }
      if (!Object.keys(candidates).length) return null
      const vector = await embed(pcm)
      if (!vector) return null
      const guess = compareVoiceprints(vector, candidates, { matchThreshold: current.threshold, uncertainFloor: uncertainFloorOf(current.threshold) })
      log('voiceprint.identify', {
        status: guess.status,
        childId: guess.childId,
        score: Math.round(guess.score * 1000) / 1000,
        threshold: current.threshold
      })
      return guess
    },

    startRegistration(childId: string): boolean {
      if (!childId) return false
      if (!(options.getData()?.children ?? []).some((child) => child.id === childId)) return false
      registration = { childId, collected: 0, total: VOICEPRINT_SAMPLES, startedAt: now().getTime() }
      vectors.length = 0
      log('voiceprint.register-start', { childId })
      return true
    },

    cancelRegistration(): void {
      if (!registration) return
      log('voiceprint.register-cancel', { childId: registration.childId, collected: registration.collected })
      registration = null
      vectors.length = 0
    },

    registration(): RegistrationState | null {
      return registration ? { ...registration } : null
    },

    async capture(_deviceId: string, pcm: Buffer): Promise<VoiceprintCaptureResult | null> {
      if (!registration) return null
      const target = registration
      const seconds = pcm.length / 2 / rate
      const vector = await embed(pcm)
      if (!vector) {
        return { transcript: '（录声音）', reply: '我这边还没准备好听声音，稍等一下再说。', done: false }
      }
      const verdict = usableSample(vector, seconds, vectors)
      if (!verdict.ok) {
        const reply =
          verdict.reason === 'short'
            ? '这句太短啦，多说一点，比如「我是测试，我今天画了一幅画」。'
            : '这句听着跟刚才不太像，是不是换人了？再录一次吧。'
        log('voiceprint.register-reject', { childId: target.childId, reason: verdict.reason, score: verdict.score })
        return { transcript: '（录声音）', reply, done: false }
      }
      vectors.push(vector)
      target.collected = vectors.length
      const name = childName(target.childId)
      if (vectors.length < target.total) {
        log('voiceprint.register-sample', { childId: target.childId, collected: vectors.length, score: verdict.score })
        return {
          transcript: '（录声音）',
          reply: `第 ${vectors.length} 句记住了，再说一句。`,
          done: false
        }
      }
      const centroid = averageVector(vectors)
      if (options.store) {
        await options.store.mutate((data) => {
          const terminal = data.settings.hardware.terminal
          const current = normalizeVoiceprints(terminal.voiceprint)
          current.profiles[target.childId] = {
            childId: target.childId,
            vector: centroid,
            // 逐段留着：同一把嗓子不同句子之间只有 0.6–0.85，逐段取最高比只比质心稳
            vectors: vectors.map((vector) => vector.slice()),
            samples: vectors.length,
            updatedAt: now().toISOString()
          }
          // 录完就打开：家长点了「录声音」就是打算用
          current.enabled = true
          terminal.voiceprint = current
        })
      }
      log('voiceprint.register-done', { childId: target.childId, samples: vectors.length })
      registration = null
      vectors.length = 0
      return {
        transcript: '（录声音）',
        reply: `好啦，我记住${name}的声音了。`,
        done: true
      }
    },

    async clearProfile(childId: string): Promise<void> {
      if (!options.store) return
      await options.store.mutate((data) => {
        const terminal = data.settings.hardware.terminal
        const current = normalizeVoiceprints(terminal.voiceprint)
        delete current.profiles[childId]
        terminal.voiceprint = current
      })
      log('voiceprint.clear', { childId })
    },

    profiles(): Array<{ childId: string; samples: number; updatedAt: string }> {
      return Object.values(settings().profiles).map((profile) => ({
        childId: profile.childId,
        samples: profile.samples,
        updatedAt: profile.updatedAt
      }))
    }
  }
}

/** 打包后模型在 resources/voiceprint，开发时在仓库的 resources/voiceprint */
export function voiceprintModelPaths(resourcesPath: string, appPath: string): string[] {
  return [
    `${resourcesPath}/voiceprint/campplus.onnx`,
    `${appPath}/resources/voiceprint/campplus.onnx`
  ]
}

/** 确保模型目录存在（装包自带，这里只是防御写权限问题时的兜底日志） */
export function ensureDir(path: string): void {
  try {
    mkdirSync(dirname(path), { recursive: true })
  } catch {
    /* 目录建不出来就算了，加载时会自己报 model-missing */
  }
}
