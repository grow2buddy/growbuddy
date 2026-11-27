import type { MobileOp, MobileOpResult, MobileSnapshot } from '@shared/types'

export interface MobileHost {
  host: string
  port: number
  token?: string
}

export interface PingResult {
  ok: boolean
  name?: string
  version?: string
  error?: string
}

const PING_TIMEOUT = 8_000
const UPLOAD_TIMEOUT = 30_000

function baseUrl(target: MobileHost): string {
  return `http://${target.host}:${target.port}`
}

async function request<T>(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<T> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller
    ? setTimeout(() => controller.abort(), timeoutMs)
    : null
  try {
    const response = await fetch(url, {
      ...init,
      signal: controller?.signal,
      headers: init.headers
    })
    const text = await response.text()
    const payload = text ? (JSON.parse(text) as T & { error?: string }) : ({} as T)
    if (!response.ok) {
      const error = (payload as { error?: string }).error ?? `请求失败（${response.status}）`
      throw new Error(error)
    }
    return payload
  } finally {
    if (timer) clearTimeout(timer)
  }
}

function errorText(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === 'AbortError') return '连接超时，请确认电脑已开机并与手机在同一 Wi-Fi'
    return error.message
  }
  return '网络请求失败'
}

export async function ping(host: string, port: number): Promise<PingResult> {
  try {
    const result = await request<PingResult>(
      `${baseUrl({ host, port })}/mobile/ping`,
      { method: 'GET' },
      PING_TIMEOUT
    )
    return { ...result, ok: true }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

export async function pair(input: {
  host: string
  port: number
  code: string
  deviceId: string
  deviceName: string
}): Promise<{ ok: boolean; token?: string; name?: string; error?: string }> {
  try {
    const result = await request<{ ok: boolean; token: string; name?: string }>(
      `${baseUrl({ host: input.host, port: input.port })}/mobile/pair`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: input.code,
          deviceId: input.deviceId,
          deviceName: input.deviceName
        })
      },
      PING_TIMEOUT
    )
    return { ok: true, token: result.token, name: result.name }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

function authHeaders(target: MobileHost, extra?: Record<string, string>): Record<string, string> {
  return { Authorization: `Bearer ${target.token ?? ''}`, ...(extra ?? {}) }
}

export async function fetchSnapshot(
  target: MobileHost,
  deviceName?: string
): Promise<{ ok: boolean; snapshot?: MobileSnapshot; error?: string }> {
  try {
    const query = deviceName ? `?name=${encodeURIComponent(deviceName)}` : ''
    const result = await request<{ ok: boolean; snapshot: MobileSnapshot }>(
      `${baseUrl(target)}/mobile/snapshot${query}`,
      { method: 'GET', headers: authHeaders(target) },
      PING_TIMEOUT
    )
    return { ok: true, snapshot: result.snapshot }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

export async function uploadWork(
  target: MobileHost,
  base64: string,
  mime: string
): Promise<{ ok: boolean; path?: string; error?: string }> {
  try {
    const bytes = base64ToBytes(base64)
    const result = await request<{ ok: boolean; path: string }>(
      `${baseUrl(target)}/mobile/works`,
      {
        method: 'POST',
        headers: authHeaders(target, {
          'Content-Type': 'application/octet-stream',
          'X-Mime': mime
        }),
        body: bytes
      },
      UPLOAD_TIMEOUT
    )
    return { ok: true, path: result.path }
  } catch (error) {
    return { ok: false, error: errorText(error) }
  }
}

export async function postOps(
  target: MobileHost,
  ops: MobileOp[]
): Promise<{ ok: boolean; results: MobileOpResult[]; error?: string }> {
  try {
    const result = await request<{ ok: boolean; results: MobileOpResult[] }>(
      `${baseUrl(target)}/mobile/ops`,
      {
        method: 'POST',
        headers: authHeaders(target, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ops })
      },
      PING_TIMEOUT * 2
    )
    return { ok: true, results: Array.isArray(result.results) ? result.results : [] }
  } catch (error) {
    return { ok: false, results: [], error: errorText(error) }
  }
}

/** 解析用户手动输入的「192.168.1.8:18770」或纯 IP */
export function parseHostInput(input: string): { host: string; port: number } | null {
  const text = input.trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '')
  if (!text) return null
  const [host, portText] = text.split(':')
  if (!host) return null
  const port = Number(portText)
  return {
    host,
    port: Number.isFinite(port) && port > 0 && port < 65536 ? port : 18770
  }
}
