import type { SyncManifest, SyncOp, SyncOpResult, SyncPartName } from '@shared/sync/types'
import { platformLabel } from './native'
import { mobileVersion } from './version'

export type ChannelKind = 'lan' | 'cloud'

export class TransportError extends Error {
  readonly status: number
  readonly code?: string
  readonly offline: boolean

  constructor(message: string, options: { status?: number; code?: string; offline?: boolean } = {}) {
    super(message)
    this.name = 'TransportError'
    this.status = options.status ?? 0
    this.code = options.code
    this.offline = Boolean(options.offline)
  }
}

export interface MediaUpload {
  name: string
  mime: string
  blob: Blob
}

export interface PartResult {
  notModified: boolean
  part: unknown | null
  etag?: string
}

export interface Transport {
  readonly kind: ChannelKind
  readonly label: string
  manifest(): Promise<SyncManifest>
  part(name: SyncPartName, etag?: string): Promise<PartResult>
  ops(ops: SyncOp[]): Promise<SyncOpResult[]>
  upload(file: MediaUpload): Promise<{ name: string; size: number }>
  fetchMedia(name: string, variant: 'thumb' | 'full'): Promise<Blob>
}

interface Paths {
  manifest: string
  part: (name: string) => string
  ops: string
  upload: string
  media: (name: string, variant: 'thumb' | 'full') => string
}

interface RestOptions {
  kind: ChannelKind
  label: string
  baseUrl: string
  token: string
  paths: Paths
}

function offlineError(status: number, code?: string): boolean {
  return status === 503 && (!code || code === 'desktop_offline' || code === 'desktop_not_ready')
}

async function readError(response: Response): Promise<{ message: string; code?: string }> {
  try {
    const data = (await response.json()) as { error?: string; code?: string }
    return { message: data.error || `请求失败（HTTP ${response.status}）`, code: data.code }
  } catch {
    return { message: `请求失败（HTTP ${response.status}）` }
  }
}

async function request(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    if (!response.ok && response.status !== 304) {
      const { message, code } = await readError(response)
      throw new TransportError(message, {
        status: response.status,
        code,
        offline: offlineError(response.status, code)
      })
    }
    return response
  } catch (error) {
    if (error instanceof TransportError) throw error
    if ((error as Error)?.name === 'AbortError') {
      throw new TransportError('请求超时，请检查网络', { offline: true })
    }
    throw new TransportError('连接不上电脑，请检查网络', { offline: true })
  } finally {
    clearTimeout(timer)
  }
}

function createRestTransport(options: RestOptions): Transport {
  const base = options.baseUrl.replace(/\/+$/, '')
  const authHeaders: Record<string, string> = {
    authorization: `Bearer ${options.token}`,
    'x-client-version': mobileVersion(),
    'x-client-platform': platformLabel()
  }

  return {
    kind: options.kind,
    label: options.label,

    async manifest() {
      const response = await request(
        `${base}${options.paths.manifest}`,
        // 计时等分区随时可能变化，禁用系统/WebView 的 HTTP 缓存，保证每次都拿到最新 manifest
        { headers: authHeaders, cache: 'no-store' },
        10_000
      )
      const data = (await response.json()) as { manifest?: SyncManifest }
      if (!data.manifest) throw new TransportError('电脑端返回的数据不完整')
      return data.manifest
    },

    async part(name, etag) {
      const headers: Record<string, string> = { ...authHeaders }
      if (etag) headers['if-none-match'] = etag
      const response = await request(
        `${base}${options.paths.part(encodeURIComponent(name))}`,
        { headers, cache: 'no-store' },
        12_000
      )
      if (response.status === 304) {
        return { notModified: true, part: null, etag }
      }
      const nextEtag = response.headers.get('etag') ?? undefined
      const data = (await response.json()) as { part?: unknown }
      return { notModified: false, part: data.part ?? null, etag: nextEtag }
    },

    async ops(ops) {
      const response = await request(
        `${base}${options.paths.ops}`,
        {
          method: 'POST',
          headers: { ...authHeaders, 'content-type': 'application/json' },
          body: JSON.stringify({ ops })
        },
        30_000
      )
      const data = (await response.json()) as { results?: SyncOpResult[] }
      return Array.isArray(data.results) ? data.results : []
    },

    async upload(file) {
      const response = await request(
        `${base}${options.paths.upload}`,
        {
          method: 'POST',
          headers: {
            ...authHeaders,
            'content-type': file.mime,
            'x-file-name': file.name
          },
          body: file.blob
        },
        120_000
      )
      const data = (await response.json()) as { name?: string; size?: number }
      return { name: data.name ?? file.name, size: Number(data.size) || file.blob.size }
    },

    async fetchMedia(name, variant) {
      const response = await request(
        `${base}${options.paths.media(name, variant)}`,
        { headers: authHeaders },
        60_000
      )
      return response.blob()
    }
  }
}

export function createCloudTransport(serverUrl: string, token: string): Transport {
  return createRestTransport({
    kind: 'cloud',
    label: '云端同步',
    baseUrl: serverUrl,
    token,
    paths: {
      manifest: '/v1/sync/manifest',
      part: (name) => `/v1/sync/part/${name}`,
      ops: '/v1/sync/ops',
      upload: '/v1/media',
      media: (name, variant) => `/v1/media/${name}?size=${variant}`
    }
  })
}

export function createLanTransport(host: string, port: number, token: string): Transport {
  return createRestTransport({
    kind: 'lan',
    label: '局域网直连',
    baseUrl: `http://${host}:${port}`,
    token,
    paths: {
      manifest: '/lan/manifest',
      part: (name) => `/lan/part/${name}`,
      ops: '/lan/ops',
      upload: '/lan/media',
      media: (name, variant) => `/lan/media/${name}?size=${variant}`
    }
  })
}

export interface LanProbe {
  ok: boolean
  name?: string
  port?: number
  version?: string
}

export async function pingLan(host: string, port: number): Promise<LanProbe> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 800)
  try {
    const response = await fetch(`http://${host}:${port}/lan/ping`, {
      signal: controller.signal,
      cache: 'no-store'
    })
    if (!response.ok) return { ok: false }
    const data = (await response.json()) as LanProbe
    return { ...data, ok: true }
  } catch {
    return { ok: false }
  } finally {
    clearTimeout(timer)
  }
}
