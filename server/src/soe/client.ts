import { createHmac, randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import { isHanWord } from './score.js'

/**
 * 腾讯云智聆口语评测（新版）服务端客户端。
 *
 * 新版只提供 WebSocket 接口（基础版的云 API 3.0 已停止对新客户开放）：
 * - 地址：`wss://soe.cloud.tencent.com/soe/api/<AppId>?<参数>&signature=...`
 * - 鉴权：把 host+path+排序后的参数拼成签名原文，用 SecretKey 做 HmacSHA1 再 Base64
 * - 音频：16k / 16bit / 单声道，用 rec_mode=1 录音模式一次性送完整段（≤60 秒）
 * - 结果：中间消息带 result（类 JS 对象字符串），收到 final=1 表示结束
 *
 * 文档：https://cloud.tencent.com/document/product/1774/107497
 */

const WSS_HOST = 'soe.cloud.tencent.com'
const WSS_PATH_PREFIX = '/soe/api'
/** 段落模式上限 120 字 */
export const MAX_REF_TEXT_CHARS = 120
/** 录音模式一次最多 60 秒，留几秒余量 */
export const MAX_AUDIO_SECONDS = 55

export interface SoeCredentials {
  secretId: string
  secretKey: string
  /** 新版接口把 AppID 放在 URL 路径里，必填 */
  appId: string
  /** 苛刻指数 1.0–4.0，儿童场景建议 1.0–1.8 */
  scoreCoeff?: number
}

export interface SoeEvaluateInput {
  /** 评测参考文本：古诗原文（保留标点也可以，接口会忽略） */
  refText: string
  /** 完整音频字节（WAV 头 + PCM 数据） */
  audio: Buffer
  /** 1 句子模式 / 2 段落模式（默认，适合整首背诵） */
  evalMode?: 1 | 2
  sessionId?: string
}

export interface SoeWordScore {
  word: string
  accuracy: number
  /** 0 正常，1 增读，2 漏读，3 错读，4 未录入 */
  matchTag?: number
}

export interface SoeEvaluateResult {
  sessionId: string
  requestId: string | null
  /** 建议分 0–100 */
  score: number
  /** 发音准确度 0–100 */
  accuracy: number
  /** 流利度 0–1 */
  fluency: number
  /** 完整度 0–1 */
  completion: number
  status: string
  words: SoeWordScore[]
}

export class SoeError extends Error {
  readonly code: string
  readonly requestId: string | null
  /** 是否值得让用户重试（网络抖动 / 引擎忙），false 表示参数或配置问题 */
  readonly retryable: boolean

  constructor(code: string | number, message: string, requestId: string | null = null) {
    super(message)
    this.name = 'SoeError'
    this.code = String(code)
    this.requestId = requestId
    this.retryable = /^(Timeout|NetworkError|5000|5002|4008|4009)$/.test(String(code))
  }
}

/** 新版错误码 → 人话 */
export function soeCodeMessage(code: number | string): string {
  const value = Number(code)
  if (value === 4003) return 'AppID 还没开通口语评测服务，请到腾讯云控制台开通'
  if (value === 4004) return '口语评测资源包用完了，请到腾讯云控制台充值或开通后付费'
  if (value === 4007) return '录音格式没被识别，请重新录一次'
  if (value === 4011) return '录音片段太大，请重新录一次'
  if (value === 4014 || value === 4106) return '这次录得太长了，背到一半可以停下来分段'
  if (value === 4008 || value === 4009) return '评测连接断开了，请再背一次'
  if (value === 5000 || value === 5002) return '评测引擎正忙，歇几秒再背一次'
  if (value === 4001) return '评测参数不合法，请让家长检查后台配置'
  return '这次录音没有评测成功，请再背一次'
}

export interface SoeSignedUrl {
  url: string
  /** 签名原文，排查鉴权问题时很有用 */
  signStr: string
  signature: string
}

/**
 * 生成带签名的 WebSocket 地址。
 * 签名原文不用 URL 编码，实际请求里 key 和 value 都要编码；signature 必须编码。
 */
export function buildSoeUrl(input: {
  appId: string
  secretKey: string
  params: Record<string, string>
  host?: string
  pathPrefix?: string
}): SoeSignedUrl {
  const host = input.host ?? WSS_HOST
  const prefix = input.pathPrefix ?? WSS_PATH_PREFIX
  const keys = Object.keys(input.params).sort()
  const raw = keys.map((key) => `${key}=${input.params[key]}`).join('&')
  const signStr = `${host}${prefix}/${input.appId}?${raw}`
  const signature = createHmac('sha1', input.secretKey).update(signStr, 'utf8').digest('base64')
  const query = keys
    .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(input.params[key])}`)
    .join('&')
  return {
    url: `wss://${host}${prefix}/${input.appId}?${query}&signature=${encodeURIComponent(signature)}`,
    signStr,
    signature
  }
}

/** 只要够用的 socket 形状，方便单测注入假连接 */
export interface SoeSocketLike {
  send(data: string | Buffer): void
  close(): void
  on(event: 'message', handler: (data: unknown) => void): void
  on(event: 'error', handler: (error: Error) => void): void
  on(event: 'close', handler: () => void): void
}

export type SoeConnect = (url: string) => SoeSocketLike

function defaultConnect(url: string): SoeSocketLike {
  return new WebSocket(url) as unknown as SoeSocketLike
}

function toText(data: unknown): string {
  if (typeof data === 'string') return data
  if (Buffer.isBuffer(data)) return data.toString('utf8')
  if (data instanceof ArrayBuffer) return Buffer.from(data).toString('utf8')
  if (Array.isArray(data)) return Buffer.concat(data as Buffer[]).toString('utf8')
  return String(data ?? '')
}

function pickNumber(text: string, field: string): number | null {
  const match = text.match(new RegExp(`(?:^|[{,\\s])${field}:\\s*(-?[\\d.]+)`))
  if (!match) return null
  const value = Number(match[1])
  return Number.isFinite(value) ? value : null
}

/**
 * 解析评测结果。
 * 实测新版返回的是标准 JSON 对象（`result` 是对象，字级字段叫 `MatchTag`）；
 * 文档示例里出现过类 JS 对象字符串，这里两种都兼容。
 */
export function parseSoeResult(raw: unknown, sessionId: string): SoeEvaluateResult {
  if (raw && typeof raw === 'object') {
    const data = raw as {
      SuggestedScore?: number
      PronAccuracy?: number
      PronFluency?: number
      PronCompletion?: number
      Words?: { Word?: string; PronAccuracy?: number; MatchTag?: number; Tag?: number }[]
    }
    const accuracy = num(data.PronAccuracy, 0)
    const suggested =
      typeof data.SuggestedScore === 'number' && Number.isFinite(data.SuggestedScore)
        ? data.SuggestedScore
        : null
    const words: SoeWordScore[] = (data.Words ?? [])
      .map((item) => ({
        word: typeof item.Word === 'string' ? item.Word.trim() : '',
        accuracy: num(item.PronAccuracy, 0),
        matchTag: typeof item.MatchTag === 'number' ? item.MatchTag : item.Tag
      }))
      // 增读会在 Words 里塞一个「*」这类占位项，没有对应原文，留下来只会显示成「* 读错」
      .filter((item) => isHanWord(item.word))
      .slice(0, 200)
    return {
      sessionId,
      requestId: null,
      // 引擎明确返回 0 / 负数时就是 0 分；只有缺字段才退回准确度。
      score: Math.min(100, Math.max(0, suggested ?? accuracy)),
      accuracy: Math.min(100, Math.max(0, accuracy)),
      fluency: Math.min(1, Math.max(0, num(data.PronFluency, 0))),
      completion: Math.min(1, Math.max(0, num(data.PronCompletion, 0))),
      status: 'Finished',
      words
    }
  }

  const text = typeof raw === 'string' ? raw : ''
  const suggested = pickNumber(text, 'SuggestedScore')
  const accuracy = pickNumber(text, 'PronAccuracy') ?? 0
  const fluency = pickNumber(text, 'PronFluency') ?? 0
  const completion = pickNumber(text, 'PronCompletion') ?? 0
  // 完全没开口时 SuggestedScore 会是负数，收敛到 0；只有缺字段才用准确度兜底。
  const score = suggested !== null ? Math.max(0, suggested) : Math.max(0, accuracy)

  const words: SoeWordScore[] = []
  const arrayText = text.match(/Words:\s*\[([\s\S]*)\]/)?.[1] ?? ''
  for (const chunk of arrayText.split('}')) {
    // Word 后面紧跟 Tag / 逗号 / 结尾，用前瞻把它切干净，避免把「床 Tag:0」整段吞进去
    const wordMatch = chunk.match(/Word:\s*"?([^",}\]]*?)"?(?=\s+[A-Za-z]+:|,|}|\])/)
    if (!wordMatch) continue
    const word = wordMatch[1].trim()
    if (!word || !isHanWord(word)) continue
    const tag = chunk.match(/(?:^|[\s,{])Tag:\s*(\d+)/)?.[1]
    const acc = chunk.match(/PronAccuracy:\s*(-?[\d.]+)/)?.[1]
    words.push({
      word,
      accuracy: acc ? Number(acc) : 0,
      matchTag: tag ? Number(tag) : undefined
    })
    if (words.length >= 200) break
  }

  return {
    sessionId,
    requestId: null,
    score: Math.min(100, Math.max(0, score)),
    accuracy: Math.min(100, Math.max(0, accuracy)),
    fluency: Math.min(1, Math.max(0, fluency)),
    completion: Math.min(1, Math.max(0, completion)),
    status: 'Finished',
    words
  }
}

function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/** 读取 WAV 头里的采样率与声道，客户端传错格式时给出明确提示 */
export function readWavInfo(audio: Buffer): { sampleRate: number; channels: number; bits: number } | null {
  if (audio.length < 44) return null
  if (audio.toString('ascii', 0, 4) !== 'RIFF' || audio.toString('ascii', 8, 12) !== 'WAVE') return null
  const channels = audio.readUInt16LE(22)
  const sampleRate = audio.readUInt32LE(24)
  const bits = audio.readUInt16LE(34)
  return { sampleRate, channels, bits }
}

/** 16k / 16bit / 单声道每秒 32000 字节，用来估算录音时长 */
export function wavDurationSeconds(audio: Buffer): number {
  return Math.max(0, (audio.length - 44) / 32000)
}

/** 一次性把整段录音送上去，等最终结果 */
function evaluateViaSocket(
  connect: SoeConnect,
  url: string,
  audio: Buffer,
  timeoutMs: number
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let settled = false
    let handshaken = false
    let lastResult: unknown = null
    let socket: SoeSocketLike | null = null

    const timer = setTimeout(() => {
      finish(new SoeError('Timeout', '语音评测等太久了，请再背一次'))
    }, timeoutMs)

    function finish(error: SoeError | null, value?: unknown): void {
      if (settled) return
      settled = true
      clearTimeout(timer)
      try {
        socket?.close()
      } catch {
        // 关闭失败不影响结果
      }
      if (error) reject(error)
      else resolve(value ?? null)
    }

    try {
      socket = connect(url)
    } catch (error) {
      clearTimeout(timer)
      settled = true
      reject(
        new SoeError(
          'NetworkError',
          `连不上语音评测服务：${error instanceof Error ? error.message : '网络异常'}`
        )
      )
      return
    }

    socket.on('message', (data) => {
      let message: { code?: number; message?: string; result?: unknown; final?: number }
      try {
        message = JSON.parse(toText(data)) as typeof message
      } catch {
        return
      }
      if (message.code !== undefined && message.code !== 0) {
        finish(new SoeError(message.code, soeCodeMessage(message.code)))
        return
      }
      if (!handshaken) {
        // 握手成功后一次性发送整段音频，再通知结束
        handshaken = true
        socket?.send(audio)
        socket?.send(JSON.stringify({ type: 'end' }))
        return
      }
      if (message.result) lastResult = message.result
      if (message.final === 1) {
        if (!lastResult) finish(new SoeError('EvaluateFailed', '这次录音没有评测成功，请再背一次'))
        else finish(null, lastResult)
      }
    })

    socket.on('error', (error) => {
      finish(new SoeError('NetworkError', `语音评测连接出错：${error.message}`))
    })

    socket.on('close', () => {
      if (!settled) {
        finish(new SoeError('EvaluateFailed', '评测连接提前断开了，请再背一次'))
      }
    })
  })
}

/**
 * 一次性评测一段完整录音（录音模式，整段上传，上限 60 秒）。
 * 超过 55 秒的录音调用方应自己分段。
 */
export async function evaluateSpeech(
  credentials: SoeCredentials,
  input: SoeEvaluateInput,
  options: { connect?: SoeConnect; timeoutMs?: number } = {}
): Promise<SoeEvaluateResult> {
  const appId = (credentials.appId ?? '').trim()
  if (!credentials.secretId || !credentials.secretKey || !appId) {
    throw new SoeError('NotConfigured', '服务端还没有配置语音评测密钥（SecretId / SecretKey / AppID）')
  }
  const refText = input.refText.replace(/\s+/g, '').slice(0, MAX_REF_TEXT_CHARS)
  if (!refText) throw new SoeError('RefTextEmpty', '缺少要评测的诗文')

  const info = readWavInfo(input.audio)
  if (!info) throw new SoeError('BadAudio', '录音格式不对，需要 16k 单声道 WAV')
  if (info.sampleRate !== 16000 || info.channels !== 1 || info.bits !== 16) {
    throw new SoeError(
      'BadAudio',
      `录音需要 16k / 16bit / 单声道（当前 ${info.sampleRate}Hz / ${info.channels} 声道 / ${info.bits}bit）`
    )
  }
  const seconds = wavDurationSeconds(input.audio)
  if (seconds > MAX_AUDIO_SECONDS + 1) {
    throw new SoeError(
      'TooLong',
      `一次最多评测 ${MAX_AUDIO_SECONDS} 秒，背到一半可以停下来分段`
    )
  }

  const sessionId = input.sessionId ?? randomUUID()
  const timestamp = Math.floor(Date.now() / 1000)
  const scoreCoeff = Math.min(4, Math.max(1, credentials.scoreCoeff ?? 1.4))
  const params: Record<string, string> = {
    eval_mode: String(input.evalMode ?? 2),
    expired: String(timestamp + 3600),
    nonce: String(Math.floor(Math.random() * 1_000_000_000)),
    rec_mode: '1',
    ref_text: refText,
    score_coeff: scoreCoeff.toFixed(1),
    secretid: credentials.secretId,
    sentence_info_enabled: '1',
    server_engine_type: '16k_zh',
    text_mode: '0',
    timestamp: String(timestamp),
    voice_format: '1',
    voice_id: sessionId
  }

  const { url } = buildSoeUrl({ appId, secretKey: credentials.secretKey, params })
  const connect = options.connect ?? defaultConnect
  const raw = await evaluateViaSocket(connect, url, input.audio, options.timeoutMs ?? 25_000)
  return parseSoeResult(raw, sessionId)
}
