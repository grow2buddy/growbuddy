/**
 * 统一 TTS 路由：cache → cloud → sherpa → system-sapi（顺序来自 settings.voice.tts.chain）。
 *
 * 三个调用点（语音桥 localTts、家长端试听、终端 POST /voice）都只认这里：
 * - 进：要播的文本 + 目标采样率；
 * - 出：PCM16 单声道（内部）或 WAV（传输边界）；
 * - 中间：按链路逐个 provider 试，失败就下一个，最后一个仍失败才把错误交给调用方。
 *
 * 缓存键带 provider/model/voice/speed/sampleRate，切引擎不会播出上一个引擎的声音。
 */

import { TERMINAL_LIMITS } from '../../shared/hardware'
import type { AppData } from '../../shared/types'
import {
  SpeechError,
  encodeWav,
  normalizeVoiceTtsSettings,
  pcmAt,
  preferredTtsProvider,
  resolveTtsChain,
  ttsCacheKey,
  type PcmAudio,
  type SpeechCapabilities,
  type TtsChainStep,
  type TtsModelStatus,
  type TtsProvider,
  type TtsProviderId,
  type TtsProviderState,
  type TtsRequest,
  type TtsStatus,
  type VoiceTtsSettings
} from '../../shared/speech/provider'
import { TtsCache } from '../voicebridge/ttsCache'
import { createCloudVoice, type CloudVoice } from '../voicebridge/cloud'
import { createCloudTtsProvider } from './cloudTts'
import { createSherpaTtsProvider, type SherpaTtsProvider } from './sherpaTts'
import { createSystemSapiTtsProvider } from './systemSapi'
import { createTtsModelStore, type TtsModelStore } from './models'

export interface SpeechServiceOptions {
  getData: () => AppData | null
  /** 云端同步当前地址与令牌；没登录返回 null */
  getEndpoint: () => { baseUrl: string; token: string } | null
  /** userData/models/tts */
  modelsDir: string
  /** 测试注入 */
  cloud?: CloudVoice | null
  models?: TtsModelStore
  providers?: Partial<Record<TtsProviderId, TtsProvider>>
  fetchImpl?: typeof fetch
  log?: (event: string, data?: Record<string, unknown>) => void
  now?: () => number
  platform?: NodeJS.Platform
}

export interface SpeakOptions {
  /** 目标采样率，设备播放默认 24k，语音桥内部 16k */
  sampleRate?: number
  /** 云端是腾讯云 VoiceType，sherpa 是说话人 sid */
  voice?: string | number
  speed?: number
}

export interface SpokenWav {
  wav: Buffer
  provider: TtsProviderId
  sampleRate: number
  modelId?: string
}

export interface SpeechService {
  /** 合成到 PCM16（内部调用） */
  synthesize(request: TtsRequest): Promise<PcmAudio & { provider: TtsProviderId; modelId?: string }>
  /** 合成到 WAV（传输边界：设备播放 / 试听 / 语音桥） */
  speak(text: string, options?: SpeakOptions): Promise<SpokenWav>
  status(): Promise<TtsStatus>
  /** 启动后 idle 预热：只加载盘上已有模型，不下载 */
  warmup(delayMs?: number): void
  cacheStats(): { entries: number; bytes: number; hits: number; misses: number }
  clearCache(): void
  /** 家长端改完设置后让链上状态立即反映 */
  capabilities(): SpeechCapabilities
}

const MAX_TTS_CHARS = Math.max(TERMINAL_LIMITS.voiceText, 200)

function cleanText(text: string): string {
  return String(text ?? '')
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function createSpeechService(options: SpeechServiceOptions): SpeechService {
  const log = (event: string, data?: Record<string, unknown>) => options.log?.(event, data)
  const cache = new TtsCache()
  const models =
    options.models ??
    createTtsModelStore({
      dir: options.modelsDir,
      fetchImpl: options.fetchImpl,
      log,
      now: options.now
    })

  const cloud =
    options.cloud ??
    createCloudVoice({
      endpoint: options.getEndpoint,
      log
    })

  const providers: Record<TtsProviderId, TtsProvider> = {
    cloud: options.providers?.cloud ?? createCloudTtsProvider({ getCloud: () => cloud, log }),
    sherpa:
      options.providers?.sherpa ??
      createSherpaTtsProvider({
        models,
        getSettings: voiceTtsSettings,
        log,
        now: options.now
      }),
    'system-sapi':
      options.providers?.['system-sapi'] ??
      createSystemSapiTtsProvider({ platform: options.platform, log })
  }

  let lastProvider: TtsProviderId | undefined
  let lastError: string | undefined
  let warmed = false

  function voiceTtsSettings(): VoiceTtsSettings {
    return normalizeVoiceTtsSettings(options.getData()?.settings.voice?.tts)
  }

  function chainFor(settings: VoiceTtsSettings): { chain: TtsChainStep[]; engine: string } {
    const engine = options.getData()?.settings.hardware?.terminal?.voice?.provider ?? 'auto'
    return { chain: resolveTtsChain(settings.chain, engine), engine }
  }

  function providerOrder(chain: TtsChainStep[]): TtsProviderId[] {
    return chain.filter((step): step is TtsProviderId => step !== 'cache')
  }

  function cacheKeyOf(
    provider: TtsProviderId,
    request: TtsRequest,
    settings: VoiceTtsSettings
  ): string {
    return ttsCacheKey({
      provider,
      text: request.text,
      sampleRate: request.sampleRate,
      // 只有 sherpa 的音频跟语音包绑定；云端/系统语音不受 modelId 影响，别让它白白失效缓存
      modelId: provider === 'sherpa' ? request.modelId : undefined,
      voice: request.voice,
      speed: request.speed ?? settings.speed
    })
  }

  async function synthesize(
    raw: TtsRequest
  ): Promise<PcmAudio & { provider: TtsProviderId; modelId?: string }> {
    const text = cleanText(raw.text)
    if (!text) throw new SpeechError('BadAudio', '播报文案为空', false)
    if (text.length > MAX_TTS_CHARS) {
      throw new SpeechError('TooLong', `播报文案最多 ${MAX_TTS_CHARS} 字`, false)
    }
    const settings = voiceTtsSettings()
    const { chain } = chainFor(settings)
    const order = providerOrder(chain)
    if (!order.length) {
      throw new SpeechError('NotConfigured', '语音合成链是空的，去家长端语音页至少留一个引擎')
    }
    const request: TtsRequest = {
      ...raw,
      text,
      sampleRate: raw.sampleRate || 24_000,
      speed: raw.speed ?? settings.speed,
      modelId: raw.modelId ?? settings.modelId
    }
    const useCache = chain.includes('cache')

    const failures: SpeechError[] = []
    for (const id of order) {
      const provider = providers[id]
      if (!provider) continue
      // 缓存按链路顺序逐个匹配：换了引擎就先看新引擎有没有缓存，
      // 不会因为上一个引擎留着旧音频而跳过用户刚选的引擎
      if (useCache) {
        const hit = cache.get(cacheKeyOf(id, request, settings))
        if (hit) {
          lastProvider = id
          lastError = undefined
          log('speech.cache.hit', { provider: id, chars: text.length })
          return { pcm: hit.pcm, sampleRate: hit.sampleRate, provider: id }
        }
      }
      try {
        const result = await provider.synthesize(request)
        // 统一口径：不管 provider 自己产出多少采样率，出口一定是调用方要的那个
        const audio = result.sampleRate === request.sampleRate
          ? { pcm: result.pcm, sampleRate: request.sampleRate }
          : pcmAt({ pcm: result.pcm, sampleRate: result.sampleRate }, request.sampleRate)
        if (useCache && audio.pcm.length) {
          // 缓存必须带上实际采样率：默认 16k 会让第二次命中把 24k 音频标成 16k
          cache.set(cacheKeyOf(id, request, settings), Buffer.from(audio.pcm), audio.sampleRate)
        }
        lastProvider = id
        lastError = undefined
        log('speech.tts', {
          provider: id,
          chars: text.length,
          sampleRate: request.sampleRate,
          voice: request.voice ?? null
        })
        return {
          ...audio,
          provider: id,
          modelId: result.modelId
        }
      } catch (error) {
        const failure = error instanceof SpeechError
          ? error
          : new SpeechError('Upstream', error instanceof Error ? error.message : String(error))
        failures.push(failure)
        log('speech.tts.failed', {
          provider: id,
          code: failure.code,
          error: failure.message
        })
      }
    }

    const meaningful = failures.find((item) => item.code !== 'NotConfigured' && item.code !== 'Unavailable')
    const last = meaningful ?? failures[failures.length - 1]
    lastError = failures.map((item) => item.message).join('；')
    if (!meaningful) {
      throw new SpeechError(
        'NotConfigured',
        failures.length
          ? `没有可用的语音合成：${failures.map((item) => item.message).join('；')}`
          : '没有可用的语音合成'
      )
    }
    throw new SpeechError(last.code, last.message, last.retryable)
  }

  async function speak(text: string, speakOptions: SpeakOptions = {}): Promise<SpokenWav> {
    const result = await synthesize({
      text,
      sampleRate: speakOptions.sampleRate ?? 24_000,
      voice: speakOptions.voice === undefined ? undefined : String(speakOptions.voice),
      speed: speakOptions.speed
    })
    return {
      wav: Buffer.from(encodeWav({ pcm: result.pcm, sampleRate: result.sampleRate })),
      provider: result.provider,
      sampleRate: result.sampleRate,
      modelId: result.modelId
    }
  }

  function providerStates(modelStatus: TtsModelStatus | null): TtsProviderState[] {
    let cloudReady = false
    try {
      cloudReady = Boolean(options.getEndpoint())
    } catch {
      cloudReady = false
    }
    const sapiReady = (options.platform ?? process.platform) === 'win32'
    return [
      {
        id: 'cloud',
        label: providers.cloud.label,
        available: cloudReady,
        reason: cloudReady ? undefined : '还没登录云端同步'
      },
      {
        id: 'sherpa',
        label: providers.sherpa.label,
        available: Boolean(modelStatus?.installed && modelStatus.verified),
        reason: modelStatus?.error
      },
      {
        id: 'system-sapi',
        label: providers['system-sapi'].label,
        available: sapiReady,
        reason: sapiReady ? undefined : '只有 Windows 有系统语音'
      }
    ]
  }

  async function status(): Promise<TtsStatus> {
    const settings = voiceTtsSettings()
    const { chain, engine } = chainFor(settings)
    const model = await models.status({
      modelId: settings.modelId,
      manifestUrl: settings.modelManifestUrl
    })
    const preferred = preferredTtsProvider(engine)
    return {
      chain,
      preferred,
      providers: providerStates(model),
      model,
      lastProvider,
      lastError
    }
  }

  function warmup(delayMs = 10_000): void {
    if (warmed) return
    warmed = true
    const timer = setTimeout(() => {
      const shell = providers.sherpa as SherpaTtsProvider
      void shell.warm?.().catch((error: unknown) => {
        log('speech.sherpa.warm-failed', { error: String(error) })
      })
    }, delayMs)
    timer.unref?.()
  }

  return {
    synthesize,
    speak,
    status,
    warmup,
    cacheStats: () => cache.stats(),
    clearCache: () => cache.clear(),
    capabilities(): SpeechCapabilities {
      return {
        tts: true,
        asr: false,
        voiceprint: false,
        eval: false,
        onDevice: false,
        sampleRates: [16_000, 24_000]
      }
    }
  }
}

export type { TtsModelStatus, TtsStatus, TtsModelStore }
