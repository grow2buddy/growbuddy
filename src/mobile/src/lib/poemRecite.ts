import type { ReciteMiss, ReciteRecording, SpeechEvaluateResult, SpeechStatus } from '@shared/speech'
import { RECITE_PASS_SCORE } from '@shared/speech'

/**
 * 手机 / 平板调用服务端的古诗评测。
 * 注意：评测必须走云端服务器（密钥在服务端），局域网直连时也要用 serverUrl。
 */

export interface PoemSpeechConfig {
  serverUrl: string
  deviceToken: string
}

const STATUS_TIMEOUT = 8_000
const EVAL_TIMEOUT = 60_000
/** 旧版不分孩子的进度，只迁一次 */
const LEGACY_LOG_KEY = 'growbuddy.poemRecite.v1'
const LOG_KEY_PREFIX = 'growbuddy.poemRecite.v2'
const MAX_LOGS = 200

/** 背诵进度按孩子分开存：一台平板两个孩子轮流用，成绩不会串 */
function logsKey(childId: string | null | undefined): string {
  return `${LOG_KEY_PREFIX}:${childId || 'shared'}`
}

function baseUrl(serverUrl: string): string {
  const text = serverUrl.trim().replace(/\/+$/, '')
  if (!text) return ''
  return /^https?:\/\//i.test(text) ? text : `https://${text}`
}

async function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  timeoutMessage: string
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await run(controller.signal)
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw new Error(timeoutMessage)
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchPoemSpeechStatus(config: PoemSpeechConfig | null): Promise<SpeechStatus> {
  const fallback: SpeechStatus = {
    ok: false,
    enabled: false,
    passScore: RECITE_PASS_SCORE,
    maxSeconds: 55
  }
  const url = config ? baseUrl(config.serverUrl) : ''
  if (!config?.deviceToken || !url) {
    return { ...fallback, error: '还没有和电脑配对，古诗自动测评需要连上服务器' }
  }
  try {
    return await withTimeout(
      async (signal) => {
        const response = await fetch(`${url}/v1/speech/status`, {
          headers: { authorization: `Bearer ${config.deviceToken}` },
          cache: 'no-store',
          signal
        })
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string }
          throw new Error(data.error || `服务器返回 ${response.status}`)
        }
        const data = (await response.json()) as SpeechStatus
        return { ...fallback, ...data, ok: data.ok !== false }
      },
      STATUS_TIMEOUT,
      '询问自动测评状态超时，请检查网络'
    )
  } catch (error) {
    return { ...fallback, error: error instanceof Error ? error.message : '自动测评暂时不可用' }
  }
}

export async function evaluatePoemRecite(
  config: PoemSpeechConfig | null,
  input: {
    refText: string
    audio: string
    passScore?: number
    title?: string
    poemId?: string
    childId?: string
    childName?: string
  }
): Promise<SpeechEvaluateResult> {
  const url = config ? baseUrl(config.serverUrl) : ''
  if (!config?.deviceToken || !url) {
    return { ok: false, code: 'not_paired', error: '还没有和电脑配对，先连上小花园再背吧' }
  }
  try {
    return await withTimeout(
      async (signal) => {
        const response = await fetch(`${url}/v1/speech/poem-eval`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${config.deviceToken}`,
            'content-type': 'application/json'
          },
          body: JSON.stringify(input),
          signal
        })
        const data = (await response.json().catch(() => ({}))) as SpeechEvaluateResult
        if (!response.ok) {
          return {
            ok: false,
            code: data.code ?? `http_${response.status}`,
            error: data.error || '这次没有评测成功，请再背一次',
            retryable: data.retryable
          }
        }
        return { ...data, ok: data.ok !== false }
      },
      EVAL_TIMEOUT,
      '上传录音超时了，靠近路由器再试一次'
    )
  } catch (error) {
    return {
      ok: false,
      code: 'network',
      error: error instanceof Error ? error.message : '网络不太好，请再试一次',
      retryable: true
    }
  }
}

export interface PoemReciteLog {
  poemId: string
  at: string
  score: number
  accuracy: number
  fluency: number
  completion: number
  pass: boolean
  attempts: number
  misses: string[]
  /** 错字明细：哪句里的哪个字、错在哪、多少分 */
  missDetails?: ReciteMiss[]
  /** 服务端存档的编号，家长重听时用 */
  recordingId?: string | null
}

type LogBook = Record<string, PoemReciteLog>

/** 老版本不分孩子的进度，直接丢掉，别把两个孩子的成绩混进新账里 */
function dropLegacyLogs(): void {
  try {
    localStorage.removeItem(LEGACY_LOG_KEY)
  } catch {
    // 清不掉也不影响，反正不再读它
  }
}

function readBook(key: string): LogBook {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as LogBook
    if (!parsed || typeof parsed !== 'object') return {}
    const keys = Object.keys(parsed)
    // 只保留最近 200 首，避免长期使用把本地存储塞满
    if (keys.length > MAX_LOGS) {
      const trimmed: LogBook = {}
      for (const k of keys.slice(-MAX_LOGS)) trimmed[k] = parsed[k]
      return trimmed
    }
    return parsed
  } catch {
    return {}
  }
}

/** 读这个孩子的背诵进度 */
export function loadReciteLogs(childId?: string | null): LogBook {
  dropLegacyLogs()
  return readBook(logsKey(childId))
}

/** 写这个孩子的一条背诵进度 */
export function saveReciteLog(log: PoemReciteLog, childId?: string | null): LogBook {
  const key = logsKey(childId)
  const book = loadReciteLogs(childId)
  const previous = book[log.poemId]
  book[log.poemId] = { ...log, attempts: Math.max(log.attempts, previous?.attempts ?? 0) }
  try {
    localStorage.setItem(key, JSON.stringify(book))
  } catch {
    // 存储满了也不影响这次背诵
  }
  return book
}

/** 服务端存着哪些录音（给 childId 就只取这个孩子的） */
export async function listPoemRecordings(
  config: PoemSpeechConfig | null,
  query: { limit?: number; poemId?: string; childId?: string } = {}
): Promise<{ archive: boolean; items: ReciteRecording[]; error?: string }> {
  const url = config ? baseUrl(config.serverUrl) : ''
  if (!config?.deviceToken || !url) {
    return { archive: false, items: [], error: '还没有和电脑配对，听不了存档的录音' }
  }
  const params = new URLSearchParams()
  if (query.limit) params.set('limit', String(query.limit))
  if (query.poemId) params.set('poemId', query.poemId)
  if (query.childId) params.set('childId', query.childId)
  const suffix = params.toString() ? `?${params}` : ''
  try {
    return await withTimeout(
      async (signal) => {
        const response = await fetch(`${url}/v1/speech/recordings${suffix}`, {
          headers: { authorization: `Bearer ${config.deviceToken}` },
          cache: 'no-store',
          signal
        })
        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean
          archive?: boolean
          items?: ReciteRecording[]
          error?: string
        }
        if (!response.ok) {
          return { archive: false, items: [], error: data.error || `服务器返回 ${response.status}` }
        }
        return { archive: data.archive !== false, items: data.items ?? [] }
      },
      STATUS_TIMEOUT,
      '取录音列表超时，检查一下网络'
    )
  } catch (error) {
    return {
      archive: false,
      items: [],
      error: error instanceof Error ? error.message : '取不到录音列表'
    }
  }
}

/**
 * 取回一条录音，给 <audio> 用。
 * 带 Authorization 的请求不能直接塞 src，所以先取 blob 再转本地地址。
 */
export async function fetchPoemRecordingUrl(
  config: PoemSpeechConfig | null,
  recordingId: string
): Promise<string> {
  const url = config ? baseUrl(config.serverUrl) : ''
  if (!config?.deviceToken || !url) throw new Error('还没有和电脑配对，听不了存档的录音')
  const response = await fetch(`${url}/v1/speech/recordings/${encodeURIComponent(recordingId)}/audio`, {
    headers: { authorization: `Bearer ${config.deviceToken}` }
  })
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as { error?: string }
    throw new Error(data.error || '这条录音暂时听不了')
  }
  const blob = await response.blob()
  return URL.createObjectURL(blob)
}

/** 家长清掉某条录音（孩子乱录的） */
export async function deletePoemRecording(
  config: PoemSpeechConfig | null,
  recordingId: string
): Promise<boolean> {
  const url = config ? baseUrl(config.serverUrl) : ''
  if (!config?.deviceToken || !url) return false
  const response = await fetch(`${url}/v1/speech/recordings/${encodeURIComponent(recordingId)}`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${config.deviceToken}` }
  })
  return response.ok
}
