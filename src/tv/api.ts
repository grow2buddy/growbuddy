import type {
  TvBoardPayload,
  TvEpicPendingPayload,
  TvGalleryPayload,
  TvGrowthPayload,
  TvStudyPayload
} from '@shared/tv'
import { reportClientLog } from './reportLog'

const TOKEN_KEY = 'growbuddy.tv.token'

export class ApiError extends Error {
  status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

let storedToken = ''

function readInitialToken(): void {
  try {
    const params = new URLSearchParams(window.location.search)
    const queryToken = params.get('token')
    if (queryToken) {
      storedToken = queryToken
      window.localStorage.setItem(TOKEN_KEY, queryToken)
      // 令牌不留在地址栏，避免截图或投屏时泄露
      window.history.replaceState(null, '', window.location.pathname + window.location.hash)
      return
    }
    storedToken = window.localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    storedToken = ''
  }
}

readInitialToken()

export function getToken(): string {
  return storedToken
}

export function hasToken(): boolean {
  return Boolean(storedToken)
}

function messageOf(error: unknown): string {
  return error instanceof Error && error.message ? error.message : '请求失败'
}

/**
 * 电脑端连不上时，同一会话内每 5 分钟只回传一次日志。
 * 电视端断线会持续重试，若每次都上报，电脑端日志会被同一现象刷满（GB-010）。
 */
const OFFLINE_REPORT_INTERVAL_MS = 5 * 60_000
let lastOfflineReportAt = 0

function reportOffline(action: '请求' | '提交', path: string, error: unknown): void {
  const now = Date.now()
  if (now - lastOfflineReportAt < OFFLINE_REPORT_INTERVAL_MS) return
  lastOfflineReportAt = now
  reportClientLog('api', `${action}电脑端失败`, {
    path,
    reason: error instanceof Error ? error.message : 'network'
  })
}

/** 电脑端连不上：既可能是电脑没开机，也可能是电视和电脑不在同一个 Wi-Fi */
const OFFLINE_MESSAGE = '电脑端未就绪，请确认电脑上的宝贝快长大正在运行，并与电视连接同一个 Wi-Fi'

export async function apiGet<T>(
  path: string,
  params?: Record<string, string | undefined>
): Promise<T> {
  const search = new URLSearchParams()
  if (storedToken) search.set('token', storedToken)
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value) search.set(key, value)
  }
  let response: Response
  try {
    response = await fetch(`/tv-link${path}?${search.toString()}`, { cache: 'no-store' })
  } catch (error) {
    reportOffline('请求', path, error)
    throw new ApiError(OFFLINE_MESSAGE, 0)
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
    // 4xx 多为业务提示（比如还没建档），只有 5xx 说明电脑端真出问题了
    if (response.status >= 500) {
      reportClientLog('api', `电脑端返回 ${response.status}`, {
        path,
        error: body?.error ?? ''
      })
    }
    throw new ApiError(body?.error ?? `请求失败 (${response.status})`, response.status)
  }
  return (await response.json()) as T
}

export async function apiPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/tv-link${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, token: storedToken })
    })
  } catch (error) {
    reportOffline('提交', path, error)
    throw new ApiError(OFFLINE_MESSAGE, 0)
  }
  const payload = (await response.json().catch(() => null)) as
    | { error?: string }
    | null
  if (!response.ok) {
    if (response.status >= 500) {
      reportClientLog('api', `电脑端返回 ${response.status}`, { path, error: payload?.error ?? '' })
    }
    throw new ApiError(payload?.error ?? `请求失败 (${response.status})`, response.status)
  }
  return payload as T
}

export function fetchBoard(): Promise<TvBoardPayload> {
  return apiGet<TvBoardPayload>('/board')
}

export function fetchGrowth(childId: string | null): Promise<TvGrowthPayload> {
  return apiGet<TvGrowthPayload>('/growth', { childId: childId ?? undefined })
}

export function fetchStudy(childId: string | null): Promise<TvStudyPayload> {
  return apiGet<TvStudyPayload>('/study', { childId: childId ?? undefined })
}

export function fetchGallery(childId: string | null): Promise<TvGalleryPayload> {
  return apiGet<TvGalleryPayload>('/gallery', { childId: childId ?? undefined })
}

export function fetchEpicPending(childId?: string | null): Promise<TvEpicPendingPayload> {
  return apiGet<TvEpicPendingPayload>('/epic/pending', {
    childId: childId ?? undefined
  })
}

export interface ConfirmResult {
  ok: boolean
  message?: string
  error?: string
}

export function confirmEpic(recordId: string, pin: string): Promise<ConfirmResult> {
  return apiPost<ConfirmResult>('/epic/confirm', { recordId, pin })
}

export interface PingResult {
  ok: boolean
  ready: boolean
  requirePin: boolean
  serverTime: string
}

export function ping(): Promise<PingResult> {
  return apiGet<PingResult>('/ping')
}

export interface HelloResult {
  ok: boolean
  requirePin: boolean
  serverTime: string
}

/** 从 WebView UA 里取机型与系统版本，供电脑端「连接电视」向导确认是哪台电视 */
function deviceInfo(): { deviceName: string; model: string; androidVersion: string } {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
  const model = /Android [^;)]+;\s*([^;)]+?)(?:\s+Build\/|\))/.exec(ua)?.[1]?.trim() ?? ''
  const androidVersion = /Android\s+([\d.]+)/.exec(ua)?.[1] ?? ''
  return { deviceName: model, model, androidVersion }
}

/** 上报一次「我连上了」，向导靠它判断电视是否真的接上电脑 */
export function sayHello(): Promise<HelloResult> {
  return apiPost<HelloResult>('/hello', { ...deviceInfo(), appVersion: 'tv-web' })
}

export { messageOf }
