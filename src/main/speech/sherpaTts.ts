/**
 * 离线 TTS：sherpa-onnx-node 的 OfflineTts，加载 VITS / Piper 语音包。
 *
 * 设计要点：
 * - 模型不进安装包，第一次真正用到时才下载（见 models.ts）；没装好就报错，
 *   由合成链回落到云端，绝不阻塞调用方；
 * - 加载放在启动后 idle 预热（warm），失败退避 60 秒，避免每次说话都重试拖慢首帧；
 * - 加载和推理都是同步占用主线程，所以同一时刻只允许一个合成任务排队。
 */

import { existsSync } from 'node:fs'
import { isAbsolute, join, normalize, relative } from 'node:path'
import {
  SpeechError,
  pcm16FromFloat,
  pcmAt,
  ttsCapabilities,
  type SpeechCapabilities,
  type TtsProvider,
  type TtsRequest,
  type TtsResult,
  type VoiceTtsSettings
} from '../../shared/speech/provider'
import type { InstalledModel, TtsModelStore } from './models'

/** sherpa-onnx-node 的 OfflineTts 只声明我们用到的那一小块 */
interface OfflineTtsAudio {
  samples: Float32Array | number[]
  sampleRate: number
}

export interface OfflineTtsInstance {
  generate(input: { text: string; sid?: number; speed?: number }): OfflineTtsAudio
}

export interface SherpaTtsOptions {
  models: TtsModelStore
  /** 现取设置：模型 id 与来源可能在家长端改 */
  getSettings: () => VoiceTtsSettings
  log?: (event: string, data?: Record<string, unknown>) => void
  now?: () => number
  /** 测试注入：绕开原生模块与真实模型 */
  loadModel?: (model: InstalledModel) => Promise<OfflineTtsInstance | null>
}

export interface SherpaTtsProvider extends TtsProvider {
  /** 只加载盘上已有的模型，不触发下载；启动后 idle 预热用 */
  warm(): Promise<void>
}

const LOAD_BACKOFF_MS = 60_000

export function createSherpaTtsProvider(options: SherpaTtsOptions): SherpaTtsProvider {
  const now = options.now ?? Date.now
  const log = (event: string, data?: Record<string, unknown>) => options.log?.(event, data)
  const instances = new Map<string, OfflineTtsInstance>()
  const loading = new Map<string, Promise<OfflineTtsInstance | null>>()
  const failedUntil = new Map<string, number>()
  let queue: Promise<unknown> = Promise.resolve()

  function inside(dir: string, path: string): string {
    const target = normalize(join(dir, path))
    const rel = relative(dir, target)
    if (!rel || rel.startsWith('..') || isAbsolute(rel)) {
      throw new SpeechError('BadAudio', '语音包配置里的文件路径不合法', false)
    }
    return target
  }

  function modelId(): string {
    return options.getSettings().modelId
  }

  async function load(model: InstalledModel): Promise<OfflineTtsInstance | null> {
    const id = model.manifest.id
    const cached = instances.get(id)
    if (cached) return cached
    const blockedUntil = failedUntil.get(id) ?? 0
    if (now() < blockedUntil) return null
    const running = loading.get(id)
    if (running) return running

    const task = (async () => {
      const startedAt = Date.now()
      try {
        const instance = options.loadModel
          ? await options.loadModel(model)
          : await loadNative(model)
        if (!instance) throw new Error('OfflineTts 初始化失败')
        instances.set(id, instance)
        failedUntil.delete(id)
        log('speech.sherpa.ready', { id, ms: Date.now() - startedAt })
        return instance
      } catch (error) {
        failedUntil.set(id, now() + LOAD_BACKOFF_MS)
        log('speech.sherpa.load-failed', {
          id,
          error: error instanceof Error ? error.message : String(error)
        })
        return null
      } finally {
        loading.delete(id)
      }
    })()
    loading.set(id, task)
    return task
  }

  async function loadNative(model: InstalledModel): Promise<OfflineTtsInstance> {
    const dir = model.dir
    const config = model.manifest.config
    const paths = {
      model: inside(dir, config.model),
      tokens: inside(dir, config.tokens),
      dataDir: config.dataDir ? inside(dir, config.dataDir) : '',
      dictDir: config.dictDir ? inside(dir, config.dictDir) : '',
      lexicon: config.lexicon ? inside(dir, config.lexicon) : ''
    }
    for (const [key, path] of Object.entries(paths)) {
      if (!path) continue
      // dataDir / dictDir 是目录，其余是文件
      if (!existsSync(path)) throw new Error(`语音包缺少 ${key}：${path}`)
    }
    const mod = (await import('sherpa-onnx-node')) as unknown as {
      default?: { OfflineTts?: new (config: unknown) => OfflineTtsInstance }
      OfflineTts?: new (config: unknown) => OfflineTtsInstance
    }
    const api = mod.default ?? mod
    const Ctor = api.OfflineTts
    if (!Ctor) throw new Error('sherpa-onnx-node 里没有 OfflineTts')
    return new Ctor({
      maxNumSentences: 2,
      model: {
        vits: {
          model: paths.model,
          tokens: paths.tokens,
          ...(paths.dataDir ? { dataDir: paths.dataDir } : {}),
          ...(paths.dictDir ? { dictDir: paths.dictDir } : {}),
          ...(paths.lexicon ? { lexicon: paths.lexicon } : {}),
          noiseScale: 0.667,
          noiseScaleW: 0.8,
          lengthScale: 1
        },
        numThreads: 1,
        debug: false,
        provider: 'cpu'
      }
    })
  }

  function synthesizeNow(instance: OfflineTtsInstance, request: TtsRequest): TtsResult {
    const sid = Number(request.voice)
    const speed = Number.isFinite(request.speed) && Number(request.speed) > 0 ? Number(request.speed) : 1
    let audio: OfflineTtsAudio
    try {
      audio = instance.generate({
        text: request.text,
        ...(Number.isInteger(sid) && sid >= 0 ? { sid } : {}),
        speed
      })
    } catch (error) {
      throw new SpeechError(
        'Upstream',
        `离线语音合成失败：${error instanceof Error ? error.message : String(error)}`
      )
    }
    const samples = audio.samples instanceof Float32Array ? audio.samples : Float32Array.from(audio.samples)
    if (!samples.length) throw new SpeechError('BadAudio', '离线语音没有产出声音')
    const pcm = pcm16FromFloat(samples)
    const out = audio.sampleRate && audio.sampleRate !== request.sampleRate
      ? pcmAt({ pcm, sampleRate: audio.sampleRate }, request.sampleRate)
      : { pcm, sampleRate: request.sampleRate }
    return {
      ...out,
      provider: 'sherpa',
      modelId: modelId() || undefined,
      voice: request.voice
    }
  }

  return {
    id: 'sherpa',
    label: '离线语音包',

    capabilities(): SpeechCapabilities {
      return ttsCapabilities(true, [16_000, 22_050, 24_000])
    },

    async warm(): Promise<void> {
      const id = modelId()
      if (!id) return
      const model = await options.models.installed(id)
      if (!model) return
      await load(model)
    },

    async synthesize(request: TtsRequest): Promise<TtsResult> {
      const settings = options.getSettings()
      if (!settings.modelId) {
        throw new SpeechError('NotConfigured', '还没有选择离线语音包', false)
      }
      const model = await options.models.ensure({
        modelId: settings.modelId,
        manifestUrl: settings.modelManifestUrl
      })
      const instance = await load(model)
      if (!instance) {
        throw new SpeechError('Unavailable', '离线语音包没加载起来，稍后会再试')
      }
      // 原生推理同步占主线程：串行排队，避免两句话同时把界面顶住
      const task = queue.then(() => synthesizeNow(instance, request))
      queue = task.catch(() => undefined)
      return task
    }
  }
}
