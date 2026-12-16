import { randomUUID } from 'node:crypto'
import { readWavInfo, wavDurationSeconds } from '../soe/client.js'
import { tc3Headers, type Tc3Params } from '../tencent/sign.js'

/**
 * 腾讯云语音对话客户端（服务端专用）：
 * - 一句话识别 SentenceRecognition（HTTP + TC3-HMAC-SHA256），PTT 整段上传；
 * - 语音合成 TextToVoice（HTTP + TC3-HMAC-SHA256），返回 WAV，终端直接播。
 *
 * 不引腾讯云 SDK：签名走 node:crypto，HTTP 走内置 fetch，便于单测注入假连接。
 * 密钥只在这里出现，调用方从 resolveVoiceConfig 拿，不落日志。
 */

const ASR_HOST = 'asr.tencentcloudapi.com'
const ASR_ACTION = 'SentenceRecognition'
const ASR_VERSION = '2019-06-14'
const TTS_HOST = 'tts.tencentcloudapi.com'
const TTS_ACTION = 'TextToVoice'
const TTS_VERSION = '2019-08-23'
const TTS_REGION = 'ap-beijing'

/** TTS 单次文本上限：超长先切句，避免一次合成几十秒把额度刷光 */
export const MAX_TTS_CHARS = 120
/** 一句话识别一次最多 60 秒、≤3MB，留余量 */
export const MAX_ASR_SECONDS = 60
const MAX_ASR_BYTES = 3 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 10_000

export class VoiceError extends Error {
  readonly code: string
  readonly requestId: string | null
  readonly retryable: boolean

  constructor(code: string, message: string, options: { requestId?: string | null; retryable?: boolean } = {}) {
    super(message)
    this.name = 'VoiceError'
    this.code = code
    this.requestId = options.requestId ?? null
    this.retryable = options.retryable ?? false
  }
}

/** 只用到 fetch 的最小子集，单测里换成假实现即可 */
export type FetchLike = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }
) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>

export interface TencentVoiceCredentials {
  secretId: string
  secretKey: string
  appId: string
}

interface Tc3Response {
  Response?: {
    RequestId?: string
    Error?: { Code?: string; Message?: string }
    [key: string]: unknown
  }
}

function ensureConfigured(credentials: TencentVoiceCredentials): void {
  if (!credentials.secretId || !credentials.secretKey || !credentials.appId) {
    throw new VoiceError('NotConfigured', '服务端还没有配置腾讯云语音密钥（SecretId / SecretKey / AppID）')
  }
}

/** 腾讯云错误码 → 家长能看懂的中文 */
export function voiceCodeMessage(code: string | undefined): string {
  const value = (code ?? '').toLowerCase()
  if (!value) return '腾讯云语音服务返回了未知错误'
  if (value.includes('secretidnotfound') || value.includes('authfailure')) return '语音服务密钥不对，检查一下 SecretId / SecretKey'
  if (value.includes('notopened') || value.includes('serviceerror')) return '语音服务还没在腾讯云控制台开通，去「语音识别 / 语音合成」各开通一次'
  if (value.includes('insufficientbalance') || value.includes('arrear')) return '腾讯云账号欠费或资源包用完了'
  if (value.includes('requestlimitexceeded') || value.includes('limitsexceeded')) return '语音服务调用太频繁，歇一会儿再试'
  if (value.includes('invalidparameter')) return '语音参数不合法（采样率或格式不对）'
  if (value.includes('timeout') || value.includes('internalerror')) return '腾讯云语音服务一时没响应，请再试一次'
  return '腾讯云语音服务出错：' + code
}

async function callTc3(params: {
  credentials: TencentVoiceCredentials
  service: string
  host: string
  action: string
  version: string
  payload: Record<string, unknown>
  fetchImpl?: FetchLike
  timeoutMs?: number
}): Promise<{ requestId: string; data: Record<string, unknown> }> {
  ensureConfigured(params.credentials)
  const fetchImpl: FetchLike = params.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit))
  const payloadText = JSON.stringify(params.payload)
  const tc3: Tc3Params = {
    secretId: params.credentials.secretId,
    secretKey: params.credentials.secretKey,
    service: params.service,
    host: params.host,
    action: params.action,
    version: params.version,
    payload: payloadText
  }
  const headers = tc3Headers(tc3)
  const region = params.action === TTS_ACTION ? TTS_REGION : 'ap-shanghai'
  if (region) headers['X-TC-Region'] = region
  if (!region) delete headers['X-TC-Region']

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  let text = ''
  try {
    const response = await fetchImpl(`https://${params.host}`, {
      method: 'POST',
      headers,
      body: payloadText,
      signal: controller.signal
    })
    text = await response.text()
  } catch (error) {
    if ((error as { name?: string } | null)?.name === 'AbortError') {
      throw new VoiceError('Timeout', '腾讯云语音服务超时，检查一下服务器出网', { retryable: true })
    }
    throw new VoiceError('NetworkError', '服务器连不上腾讯云语音服务，检查出网与白名单', { retryable: true })
  } finally {
    clearTimeout(timer)
  }

  let parsed: Tc3Response
  try {
    parsed = JSON.parse(text) as Tc3Response
  } catch {
    throw new VoiceError('Upstream', '腾讯云返回了无法解析的内容', { retryable: true })
  }
  const body = parsed.Response ?? {}
  if (body.Error?.Code) {
    throw new VoiceError(body.Error.Code, voiceCodeMessage(body.Error.Code), {
      requestId: body.RequestId ?? null,
      retryable: /internalerror|timeout|limit/i.test(body.Error.Code)
    })
  }
  return { requestId: body.RequestId ?? '', data: body as Record<string, unknown> }
}

export interface RecognizeInput {
  credentials: TencentVoiceCredentials
  /** 完整 WAV（16k / 16bit / 单声道） */
  audio: Buffer
  /** 引擎：16k_zh（默认）/ 16k_en / 16k_zh_en_2.0 大模型 */
  engine?: string
  maxSeconds?: number
  /** 临时热词：孩子名、打卡项目名、称号，最多 128 个 */
  hotwords?: string[]
  /** 15–25 之间比较稳；同时传控制台热词表时这里优先 */
  hotwordWeight?: number
  fetchImpl?: FetchLike
  timeoutMs?: number
}

export interface RecognizeResult {
  text: string
  durationMs: number
  requestId: string
}

export async function recognizeSentence(input: RecognizeInput): Promise<RecognizeResult> {
  const info = readWavInfo(input.audio)
  if (!info) throw new VoiceError('BadAudio', '录音不是有效的 WAV')
  if (info.sampleRate !== 16000 || info.channels !== 1 || info.bits !== 16) {
    throw new VoiceError('BadAudio', '录音必须是 16k / 16bit / 单声道，终端上行就是按这个格式采的')
  }
  if (input.audio.length > MAX_ASR_BYTES) {
    throw new VoiceError('BadAudio', '这段录音太大了，一次别超过 3MB')
  }
  const seconds = wavDurationSeconds(input.audio)
  const limit = Math.min(MAX_ASR_SECONDS, input.maxSeconds ?? MAX_ASR_SECONDS)
  if (seconds < 0.3) throw new VoiceError('BadAudio', '录音太短了，按住说一句再松开')
  if (seconds > limit) throw new VoiceError('TooLong', `一次最多 ${limit} 秒，说完就松开`)

  const hotwordList = (input.hotwords ?? [])
    .map((word) => word.trim())
    .filter(Boolean)
    .slice(0, 128)
    .map((word) => `${word}|${input.hotwordWeight ?? 10}`)
    .join(',')

  const payload: Record<string, unknown> = {
    EngSerViceType: input.engine || '16k_zh',
    SourceType: 1,
    VoiceFormat: 'wav',
    // Data 是 base64，不能带换行，否则服务端解析失败
    Data: input.audio.toString('base64'),
    DataLen: input.audio.length,
    ProjectId: 0,
    SubServiceType: 2,
    // 孩子发音含糊、环境有噪声：过滤语气词、脏词打码、数字转阿拉伯数字
    FilterDirty: 1,
    FilterModal: 1,
    ConvertNumMode: 1
  }
  if (hotwordList) payload.HotwordList = hotwordList

  const { requestId, data } = await callTc3({
    credentials: input.credentials,
    service: 'asr',
    host: ASR_HOST,
    action: ASR_ACTION,
    version: ASR_VERSION,
    payload,
    fetchImpl: input.fetchImpl,
    timeoutMs: input.timeoutMs
  })

  const text = typeof data.Result === 'string' ? data.Result.trim() : ''
  const durationMs = Number(data.AudioDuration) || Math.round(seconds * 1000)
  return { text, durationMs, requestId }
}

export interface SynthesizeInput {
  credentials: TencentVoiceCredentials
  text: string
  voiceType?: number
  /** 16000 / 24000；终端语音会话按 16k 对齐 */
  sampleRate?: number
  /** -2..2，儿童场景略慢（-0.2） */
  speed?: number
  /** -10..10 */
  volume?: number
  fetchImpl?: FetchLike
  timeoutMs?: number
}

export interface SynthesizeResult {
  wav: Buffer
  requestId: string
}

/** 长文本按标点切句，逐句合成后拼成一个 WAV（服务端一次性接口最长 150 字） */
export function splitSentences(text: string, limit = MAX_TTS_CHARS): string[] {
  const clean = text.replace(/\s+/g, ' ').trim()
  if (!clean) return []
  const pieces = clean.match(/[^。！？!?\n]+[。！？!?]?/g) ?? [clean]
  const out: string[] = []
  let buffer = ''
  for (const piece of pieces) {
    if ((buffer + piece).length <= limit) {
      buffer += piece
      continue
    }
    if (buffer) out.push(buffer.trim())
    buffer = piece.length > limit ? piece.slice(0, limit) : piece
  }
  if (buffer.trim()) out.push(buffer.trim())
  return out.filter(Boolean)
}

export async function synthesizeSpeech(input: SynthesizeInput): Promise<SynthesizeResult> {
  const text = input.text.replace(/[\u0000-\u001f]/g, ' ').trim()
  if (!text) throw new VoiceError('BadText', '要合成的文字是空的')

  const { requestId, data } = await callTc3({
    credentials: input.credentials,
    service: 'tts',
    host: TTS_HOST,
    action: TTS_ACTION,
    version: TTS_VERSION,
    payload: {
      Text: text.slice(0, MAX_TTS_CHARS),
      SessionId: randomUUID(),
      VoiceType: input.voiceType ?? 502007,
      Volume: input.volume ?? 0,
      Speed: input.speed ?? -0.2,
      ProjectId: 0,
      // 1=默认模型；大模型音色（502007）走同一入口
      ModelType: 1,
      PrimaryLanguage: 1,
      SampleRate: input.sampleRate ?? 16000,
      Codec: 'wav'
    },
    fetchImpl: input.fetchImpl,
    timeoutMs: input.timeoutMs
  })

  const audioBase64 = typeof data.Audio === 'string' ? data.Audio : ''
  if (!audioBase64) throw new VoiceError('Upstream', '腾讯云没有返回音频', { retryable: true })
  const wav = Buffer.from(audioBase64, 'base64')
  if (wav.length <= 44 || wav.toString('ascii', 0, 4) !== 'RIFF') {
    throw new VoiceError('Upstream', '腾讯云返回的音频不是有效 WAV', { retryable: true })
  }
  return { wav, requestId }
}

/** 把多段 WAV 的 PCM 拼成一个 WAV（各段格式一致时才安全） */
export function concatWav(parts: Buffer[]): Buffer {
  const valid = parts.filter((part) => part.length > 44 && part.toString('ascii', 0, 4) === 'RIFF')
  if (valid.length === 0) throw new VoiceError('Upstream', '没有可用的音频片段')
  if (valid.length === 1) return valid[0]
  const first = readWavInfo(valid[0])
  if (!first) throw new VoiceError('Upstream', '音频片段格式无法识别')
  const pcm = valid.map((part) => part.subarray(44))
  const body = Buffer.concat(pcm)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + body.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(first.channels, 22)
  header.writeUInt32LE(first.sampleRate, 24)
  header.writeUInt32LE(first.sampleRate * first.channels * (first.bits / 8), 28)
  header.writeUInt16LE(first.channels * (first.bits / 8), 32)
  header.writeUInt16LE(first.bits, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(body.length, 40)
  return Buffer.concat([header, body])
}

