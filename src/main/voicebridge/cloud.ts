import { buildWav } from './audio.js'
import { AUDIO_RATE } from './protocol.js'
import { openTranscriptStream, type TranscriptStream } from './asrStream.js'

/**
 * 服务端语音代理的客户端（电脑端 → 自家 server → 腾讯云）。
 *
 * 密钥在服务端，电脑端只带设备令牌；这样电脑端换机、重装都不用重新配腾讯云。
 * 失败时抛 CloudVoiceError，pipeline 依据 code 决定「回退本地 SAPI」还是「直接告诉孩子」。
 */

export class CloudVoiceError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryable = true
  ) {
    super(message)
    this.name = 'CloudVoiceError'
  }
}

/** 一轮对话上报内容：只有文本与耗时，没有音频 */
export interface VoiceTurnInput {
  transcript: string
  reply: string
  emotion?: string
  latencyMs?: number
  audioMs?: number
  /** 这一轮算在谁头上：声纹认出来就是那个孩子，认不出是默认孩子 */
  childId?: string
  childName?: string
}

export interface VoiceTurnRecord extends VoiceTurnInput {
  id: number
  deviceId: string
  createdAt: string
}

export interface PoemEvalSummary {
  score: number
  pass: boolean
  passScore: number
  missCount: number
  unclearCount: number
  weakCount: number
  reason: string
}

export interface CloudVoiceOptions {
  /** 例如 https://sync.example.com；本机调试 http://127.0.0.1:8787 */
  baseUrl?: string
  /** 设备令牌（与 sync 用的是同一个） */
  token?: string
  /**
   * 动态取地址与令牌：云端同步是登录后才有的，电脑端可能在启动之后才配对成功，
   * 所以这里允许每次请求现取，而不是启动时把值定死。
   */
  endpoint?: () => { baseUrl: string; token: string } | null
  timeoutMs?: number
  fetchImpl?: typeof fetch
  /** 实时识别流的 socket 工厂（单测注入） */
  asrSocketFactory?: (url: string, headers: Record<string, string>) => import('./asrStream.js').AsrSocketLike
  /** 临时热词：打卡项目名、孩子名、勋章这类词，识别时一起交给腾讯云 */
  hotwords?: () => string[]
  log?(event: string, data?: Record<string, unknown>): void
}

interface VoiceStatus {
  enabled: boolean
  configured: boolean
  source: string
  asrEngine: string
  ttsVoiceType: number
  ttsSampleRate: number
}

const DEFAULT_TIMEOUT_MS = 20_000

function trimBase(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '')
}

export function createCloudVoice(options: CloudVoiceOptions) {
  const fetchImpl = options.fetchImpl ?? fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS

  function resolve(): { base: string; token: string } {
    const current = options.endpoint ? options.endpoint() : null
    const baseUrl = current?.baseUrl ?? options.baseUrl ?? ''
    const token = current?.token ?? options.token ?? ''
    if (!baseUrl.trim() || !token) {
      throw new CloudVoiceError('NotConfigured', '电脑端还没有登录云端同步，语音对话暂时用不了', false)
    }
    return { base: trimBase(baseUrl), token }
  }

  async function call<T>(path: string, body: unknown, method?: 'GET' | 'POST' | 'DELETE'): Promise<T> {
    const { base, token } = resolve()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    let response: Response
    try {
      response = await fetchImpl(`${base}${path}`, {
        method: method ?? (body === undefined ? 'GET' : 'POST'),
        headers: {
          authorization: `Bearer ${token}`,
          // 没有 body 的请求（GET / DELETE）不能带 JSON 头，否则服务端会当成空 body 报 400
          ...(body === undefined ? {} : { 'content-type': 'application/json; charset=utf-8' }),
          'x-client-platform': 'desktop-voicebridge'
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal
      })
    } catch (error) {
      const aborted = (error as { name?: string } | null)?.name === 'AbortError'
      throw new CloudVoiceError(
        aborted ? 'Timeout' : 'Network',
        aborted ? '连自家服务器超时了' : '连不上服务器，检查网络或域名',
        true
      )
    } finally {
      clearTimeout(timer)
    }

    const text = await response.text()
    let parsed: Record<string, unknown> = {}
    try {
      parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {}
    } catch {
      throw new CloudVoiceError('BadResponse', '服务器返回了无法解析的内容', true)
    }
    if (!response.ok) {
      const code = typeof parsed.code === 'string' ? parsed.code : `HTTP${response.status}`
      const message = typeof parsed.error === 'string' ? parsed.error : `服务器返回 ${response.status}`
      throw new CloudVoiceError(code, message, parsed.retryable !== false)
    }
    return parsed as T
  }

  return {
    async status(): Promise<VoiceStatus> {
      return call<VoiceStatus>('/v1/voice/status', undefined)
    },

    /** 16k 单声道 PCM → 识别文本 */
    async transcribe(pcm: Buffer, hotwords: string[] = options.hotwords?.() ?? []): Promise<string> {
      const wav = buildWav(pcm, AUDIO_RATE)
      const body: Record<string, unknown> = { audio: wav.toString('base64') }
      if (hotwords.length) body.hotwords = hotwords.slice(0, 64)
      const result = await call<{ text?: string }>('/v1/voice/asr', body)
      return typeof result.text === 'string' ? result.text : ''
    },

    /** 文本 → WAV（服务端已按配置的采样率合成，可能是 16k 也可能是 24k） */
    async synthesize(text: string, extra: { voiceType?: number } = {}): Promise<Buffer> {
      const result = await call<{ audio?: string }>('/v1/voice/tts', { text, ...extra })
      if (typeof result.audio !== 'string' || !result.audio) {
        throw new CloudVoiceError('EmptyAudio', '服务器没返回音频', true)
      }
      const wav = Buffer.from(result.audio, 'base64')
      if (wav.length <= 44) throw new CloudVoiceError('EmptyAudio', '服务器返回的音频是空的', true)
      return wav
    },

    /** 背诵评测（SOE）：把孩子这一遍的 PCM 与原文送去打分，不走 ASR */
    async evaluatePoem(input: { refText: string; pcm: Buffer; title?: string }): Promise<PoemEvalSummary> {
      const wav = buildWav(input.pcm, AUDIO_RATE)
      const body: Record<string, unknown> = {
        refText: input.refText,
        audio: wav.toString('base64'),
        evalMode: 2
      }
      if (input.title) body.title = input.title
      const result = await call<Record<string, unknown>>('/v1/speech/poem-eval', body)
      const num = (value: unknown, fallback = 0) =>
        typeof value === 'number' && Number.isFinite(value) ? value : fallback
      return {
        score: num(result.score),
        pass: result.pass === true,
        passScore: num(result.passScore, 60),
        missCount: num(result.missCount),
        unclearCount: num(result.unclearCount),
        weakCount: num(result.weakCount),
        reason: typeof result.reason === 'string' ? result.reason : ''
      }
    },

    /** 把孩子说的话和小芽的回答记到家长端（只存文本，不留音频） */
    async uploadVoiceTurn(turn: VoiceTurnInput): Promise<boolean> {
      const result = await call<{ ok?: boolean }>('/v1/voice/turns', turn)
      return result.ok !== false
    },

    /** 家长端拉最近的对话记录（新的在前） */
    async listVoiceTurns(limit = 20): Promise<VoiceTurnRecord[]> {
      const result = await call<{ turns?: VoiceTurnRecord[] }>(`/v1/voice/turns?limit=${limit}`, undefined)
      return Array.isArray(result.turns) ? result.turns : []
    },

    /** 一键清空本家庭的对话记录 */
    async clearVoiceTurns(): Promise<number> {
      const result = await call<{ removed?: number }>('/v1/voice/turns', undefined, 'DELETE')
      return typeof result.removed === 'number' ? result.removed : 0
    },

    /**
     * 实时识别流（M4）：没配置云端时返回 null，调用方自动走整段识别。
     * 注意这里不抛错——建不起流只是慢一点，不该把一轮对话判死。
     */
    openTranscriptStream(handlers: { onPartial?: (text: string) => void } = {}): TranscriptStream | null {
      let current: { base: string; token: string } | null = null
      try {
        current = resolve()
      } catch {
        return null
      }
      return openTranscriptStream({
        endpoint: () =>
          current ? { baseUrl: current.base, token: current.token, hotwords: options.hotwords?.() } : null,
        onPartial: handlers.onPartial,
        onError: (code, message) => options.log?.('bridge.asr-stream-error', { code, message }),
        socketFactory: options.asrSocketFactory
      })
    }
  }
}

export type CloudVoice = ReturnType<typeof createCloudVoice>


