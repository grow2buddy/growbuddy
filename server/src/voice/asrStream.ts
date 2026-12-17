import { createHmac, randomInt } from 'node:crypto'
import WebSocket from 'ws'
import { VoiceError, type TencentVoiceCredentials } from './tencent.js'

/**
 * 腾讯云实时语音识别 V2（wss）代理——M4 的流式链路。
 *
 * 为什么不直接让终端连腾讯云：
 * - 密钥只能在服务端，终端与电脑端都不能拿到 SecretKey；
 * - 终端只需要一条「本地 WS 说 PCM」的心智模型，多一跳对它透明。
 *
 * 签名是 HmacSHA1（不是 TC3）：把参数按字典序排好拼成 query，整体做一次 HMAC 再 base64。
 * 这个 URL 只在这一个文件里拼，方便单测钉住参数顺序与转义。
 */

const ASR_V2_HOST = 'asr.cloud.tencent.com'
export const ASR_STREAM_ENGINE = '16k_zh'
/** 40ms @16k/16bit = 1280 字节，腾讯云推荐的分片粒度 */
export const ASR_STREAM_CHUNK_BYTES = 1280

export interface AsrStreamParams extends TencentVoiceCredentials {
  engineType?: string
  /** 同场会话内的说话人编号，0–9；不是跨会话声纹 */
  voiceId?: string
  needVad?: 0 | 1
  /** 秒级时间戳，默认取整秒 */
  timestamp?: number
  /**
   * 链接有效秒数，默认 60。
   * 注意腾讯云收的是「过期时刻」的绝对时间戳，不是时长——拼 URL 时换算成 timestamp + 这个值。
   */
  expired?: number
  nonce?: number
  /** 临时热词：打卡项目名、孩子名、勋章这类词。腾讯云上限 128 个 */
  hotwords?: string[]
  /** 热词权重 1–11（11 是超级热词，给多了反而拉低字准率），默认 10 */
  hotwordWeight?: number
  extra?: Record<string, string | number>
}

/** 电脑端把热词放在 WS 地址的 ?hotwords= 里，逗号分隔；这里只做拆分和截断 */
export function parseHotwordsQuery(value: unknown, limit = 64): string[] {
  if (typeof value !== 'string') return []
  return value
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, limit)
}

/** RFC3986 转义：腾讯云签名要求空格是 %20、不接受 + */
function escape(value: string): string {
  return encodeURIComponent(value).replace(/[!'()*]/g, (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase())
}

const HOTWORD_LIMIT = 128
const HOTWORD_MAX_CHARS = 10

/**
 * 拼腾讯云的临时热词表：「词|权重」，多个用英文逗号分隔。
 *
 * 热词里不能有空格、逗号和竖线（会把整张表拆坏），单个最多 10 个汉字。
 * 真机上「勋章」被识别成「肾脏」「胜脏」，项目名也常听岔——把词表带上去能少错几次。
 */
export function buildHotwordList(words: string[], weight = 10): string {
  const safeWeight = Math.max(1, Math.min(Math.trunc(weight) || 10, 11))
  const seen = new Set<string>()
  const list: string[] = []
  for (const raw of words) {
    const cleaned = String(raw ?? '').replace(/[\s,，、|｜]/g, '')
    if (!cleaned) continue
    const word = Array.from(cleaned).slice(0, HOTWORD_MAX_CHARS).join('')
    if (seen.has(word)) continue
    seen.add(word)
    list.push(`${word}|${safeWeight}`)
    if (list.length >= HOTWORD_LIMIT) break
  }
  return list.join(',')
}

export function buildAsrStreamUrl(params: AsrStreamParams): string {
  const appId = String(params.appId ?? '').trim()
  if (!appId) throw new VoiceError('NotConfigured', '服务端还没有配置腾讯云 AppID')
  if (!params.secretId || !params.secretKey) {
    throw new VoiceError('NotConfigured', '服务端还没有配置腾讯云语音密钥（SecretId / SecretKey）')
  }

  const timestamp = params.timestamp ?? Math.floor(Date.now() / 1000)
  const ttl = Math.max(1, Math.min(params.expired ?? 60, 90 * 24 * 3600))
  const query: Record<string, string> = {
    // 腾讯云 V2 的引擎参数名是 engine_model_type；写成 engine_type 会被当成未知参数，
    // 引擎缺失后再看 expired（早先误传了秒数而不是绝对时刻）就会报「签名过期」。
    engine_model_type: params.engineType || ASR_STREAM_ENGINE,
    voice_format: '1',
    voice_id: params.voiceId || '0',
    needvad: String(params.needVad ?? 1),
    secretid: params.secretId,
    timestamp: String(timestamp),
    expired: String(timestamp + ttl),
    nonce: String(params.nonce ?? randomInt(1_000_000, 9_999_999))
  }
  for (const [key, value] of Object.entries(params.extra ?? {})) {
    query[key] = String(value)
  }
  if (params.hotwords?.length) {
    const hotwordList = buildHotwordList(params.hotwords, params.hotwordWeight)
    if (hotwordList) query.hotword_list = hotwordList
  }

  const sorted = Object.keys(query)
    .sort()
    .map((key) => `${key}=${escape(query[key]!)}`)
    .join('&')
  const signPath = `${ASR_V2_HOST}/asr/v2/${appId}?${sorted}`
  const signature = createHmac('sha1', params.secretKey).update(signPath).digest('base64')
  return `wss://${signPath}&signature=${escape(signature)}`
}

export interface AsrStreamMessage {
  code?: number
  message?: string
  final?: number
  result?: { voice_text_str?: string; index?: number }
}

export interface AsrStreamRelayOptions {
  credentials: TencentVoiceCredentials
  engineType?: string
  voiceId?: string
  /** 临时热词（打卡项目名、孩子名等），随建连参数一起交给腾讯云 */
  hotwords?: string[]
  hotwordWeight?: number
  /** 中间结果（边说边出）：终端用它显示「聆听中」 */
  onPartial?(text: string, index: number): void
  /** 最终结果：拿到就整轮结束 */
  onFinal?(text: string): void
  onError?(error: VoiceError): void
  /** 上游迟迟不给 final 时，等多久用最后一句收尾（毫秒，默认 1200） */
  finalFallbackMs?: number
  /** 单测注入假 socket */
  socketFactory?(url: string): WebSocket
  params?: Partial<AsrStreamParams>
}

export interface AsrStreamRelay {
  readonly url: string
  send(chunk: Buffer): void
  finish(): void
  close(): void
}

/**
 * 一条实时识别会话：电脑端 PTT 开始时建、松开后 finish，音频按 40ms 分片灌进来。
 * 上行失败只报错不断流——终端那边还有一句话识别兜底（方案 DoD⑥）。
 */
export function createAsrStreamRelay(options: AsrStreamRelayOptions): AsrStreamRelay {
  const url = buildAsrStreamUrl({
    engineType: options.engineType,
    voiceId: options.voiceId,
    hotwords: options.hotwords,
    hotwordWeight: options.hotwordWeight,
    ...options.credentials,
    ...options.params
  })
  const socket = options.socketFactory ? options.socketFactory(url) : new WebSocket(url)
  let closed = false
  let finished = false
  let failed = false
  /** 最后一句识别结果：上游不发 final 时拿它收尾，总比让孩子重说一遍强 */
  let lastText = ''
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null

  /** 收尾：有文字就交出去，一句没有才算失败。注意这里不走 fail()——
   *  close() 会先把 closed 置真，用 fail 会把错误吞掉。 */
  const settleWithLast = (reason: string) => {
    if (finished || failed) return
    if (!lastText) {
      failed = true
      options.onError?.(new VoiceError('AsrStreamFailed', reason, { retryable: true }))
      return
    }
    finished = true
    options.onFinal?.(lastText)
  }

  const fail = (code: string, message: string) => {
    if (closed || failed) return
    failed = true
    options.onError?.(new VoiceError(code, message, { retryable: true }))
  }

  socket.on('message', (raw: WebSocket.RawData) => {
    const text = typeof raw === 'string' ? raw : Buffer.isBuffer(raw) ? raw.toString('utf8') : String(raw)
    let payload: AsrStreamMessage
    try {
      payload = JSON.parse(text) as AsrStreamMessage
    } catch {
      return
    }
    if (payload.code && payload.code !== 0) {
      fail('AsrStreamFailed', payload.message || `实时识别返回 ${payload.code}`)
      return
    }
    const voiceText = payload.result?.voice_text_str ?? ''
    const index = payload.result?.index ?? 0
    if (!voiceText) return
    lastText = voiceText
    if (payload.final === 1) {
      finished = true
      options.onFinal?.(voiceText)
    } else {
      options.onPartial?.(voiceText, index)
    }
  })
  socket.on('error', (error: Error) => fail('AsrStreamError', error.message))
  socket.on('close', () => {
    closed = true
    if (fallbackTimer) {
      clearTimeout(fallbackTimer)
      fallbackTimer = null
    }
    /* 断开前已经拿到过文字，就把它当结果交出去 */
    if (!finished) settleWithLast('实时识别连接提前断开')
  })

  return {
    url,
    send(chunk: Buffer) {
      if (closed || finished) return
      if (socket.readyState !== WebSocket.OPEN) return
      socket.send(chunk, { binary: true })
    },
    finish() {
      /* 腾讯云 V2 靠 needvad=1 自己判结尾；这里只停发，final 由上游给。
       * 上游偶尔只回带标点的中间结果、不给 final=1，等一小会儿就用最后一句收尾。 */
      if (closed) return
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'end' }))
      if (fallbackTimer) clearTimeout(fallbackTimer)
      fallbackTimer = setTimeout(() => {
        fallbackTimer = null
        if (!finished) settleWithLast('实时识别没有返回最终结果')
      }, options.finalFallbackMs ?? 1200)
      fallbackTimer.unref?.()
    },
    close() {
      if (closed) return
      closed = true
      try {
        socket.close()
      } catch {
        // 已经关了
      }
    }
  }
}


