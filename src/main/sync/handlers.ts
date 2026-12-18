import type { AppData, MobileOp, MobileOpResult } from '../../shared/types'
import { buildManifest, buildPart, hashValue } from '../../shared/sync/snapshot'
import { SYNC_PART_NAMES, type SyncPartName } from '../../shared/sync/types'
import { APP_VERSION } from '../../shared/version'
import { voiceGalleryTotal } from '../../shared/voice'

export interface SyncResult {
  status: number
  headers?: Record<string, string>
  body?: unknown
  code?: string
  message?: string
}

export interface SyncHandlerOptions {
  getData: () => AppData | null
  applyOps: (ops: MobileOp[]) => Promise<MobileOpResult[]>
}

function isPartName(value: unknown): value is SyncPartName {
  return typeof value === 'string' && (SYNC_PART_NAMES as string[]).includes(value)
}

function stripQuotes(value: string | undefined): string {
  return (value ?? '').replace(/^"|"$/g, '')
}

export function createSyncHandlers(options: SyncHandlerOptions) {
  let cachedData: AppData | null = null
  let cachedParts = new Map<SyncPartName, { json: string; etag: string }>()
  let cachedManifest: ReturnType<typeof buildManifest> | null = null

  function ensureCache(data: AppData): void {
    if (cachedData === data && cachedManifest) return
    cachedData = data
    cachedManifest = buildManifest(data)
    cachedParts = new Map()
    for (const name of SYNC_PART_NAMES) {
      const part = buildPart(data, name)
      const json = JSON.stringify(part)
      cachedParts.set(name, { json, etag: cachedManifest.parts[name] || hashValue(part) })
    }
  }

  return {
    manifest(): SyncResult {
      const data = options.getData()
      if (!data) return { status: 503, code: 'desktop_not_ready', message: '电脑端数据未就绪' }
      ensureCache(data)
      return {
        status: 200,
        headers: { etag: `"${cachedManifest!.rev}"` },
        body: {
          ok: true,
          // 手机端用这两项识别「旧手机包连接新电脑」：版本与声音图鉴总数不一致时提示以电脑为准
          manifest: {
            ...cachedManifest!,
            desktopVersion: APP_VERSION,
            voiceTotal: voiceGalleryTotal()
          }
        }
      }
    },

    part(name: unknown, ifNoneMatch?: string): SyncResult {
      if (!isPartName(name)) return { status: 400, code: 'bad_part', message: '未知的数据分区' }
      const data = options.getData()
      if (!data) return { status: 503, code: 'desktop_not_ready', message: '电脑端数据未就绪' }
      ensureCache(data)
      const entry = cachedParts.get(name)
      if (!entry) return { status: 500, code: 'part_missing', message: '分区缓存缺失' }
      if (stripQuotes(ifNoneMatch) === entry.etag) {
        return { status: 304, headers: { etag: `"${entry.etag}"` } }
      }
      return {
        status: 200,
        headers: { etag: `"${entry.etag}"` },
        body: { ok: true, part: JSON.parse(entry.json) as unknown }
      }
    },

    async ops(ops: MobileOp[]): Promise<SyncResult> {
      if (!ops.length) return { status: 400, code: 'no_ops', message: '没有可同步的操作' }
      try {
        const results = await options.applyOps(ops)
        return { status: 200, body: { ok: true, results } }
      } catch (error) {
        const message = error instanceof Error ? error.message : '操作应用失败'
        return { status: 503, code: 'renderer_unavailable', message }
      }
    }
  }
}

export type SyncHandlers = ReturnType<typeof createSyncHandlers>
