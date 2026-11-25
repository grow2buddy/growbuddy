import type {
  TvBoardPayload,
  TvEpicPendingPayload,
  TvGalleryPayload,
  TvGrowthPayload
} from '@shared/tv'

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
  } catch {
    throw new ApiError('电脑端未就绪，请确认电脑上的宝贝快长大正在运行', 0)
  }
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null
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
  } catch {
    throw new ApiError('电脑端未就绪，请确认电脑上的宝贝快长大正在运行', 0)
  }
  const payload = (await response.json().catch(() => null)) as
    | { error?: string }
    | null
  if (!response.ok) {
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

export { messageOf }
