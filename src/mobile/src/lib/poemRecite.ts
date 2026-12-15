import type { ReciteMiss, SpeechEvaluateResult, SpeechStatus } from '@shared/speech'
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
const LOG_KEY = 'growbuddy.poemRecite.v1'
const MAX_LOGS = 200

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
  input: { refText: string; audio: string; passScore?: number }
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
}

type LogBook = Record<string, PoemReciteLog>

export function loadReciteLogs(): LogBook {
  try {
    const raw = localStorage.getItem(LOG_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as LogBook
    if (!parsed || typeof parsed !== 'object') return {}
    const keys = Object.keys(parsed)
    // 只保留最近 200 首，避免长期使用把本地存储塞满
    if (keys.length > MAX_LOGS) {
      const trimmed: LogBook = {}
      for (const key of keys.slice(-MAX_LOGS)) trimmed[key] = parsed[key]
      return trimmed
    }
    return parsed
  } catch {
    return {}
  }
}

export function saveReciteLog(log: PoemReciteLog): LogBook {
  const book = loadReciteLogs()
  const previous = book[log.poemId]
  book[log.poemId] = { ...log, attempts: Math.max(log.attempts, previous?.attempts ?? 0) }
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(book))
  } catch {
    // 存储满了也不影响这次背诵
  }
  return book
}
