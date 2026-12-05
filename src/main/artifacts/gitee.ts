import { app, net } from 'electron'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import log from '../logger'
import { parseManifest, pickAsset, type ArtifactManifest } from './manifest'

export const GITEE_OWNER = 'xl_wenqiang'
export const GITEE_REPO = 'growbuddy'
export const RELEASES_PAGE = `https://gitee.com/${GITEE_OWNER}/${GITEE_REPO}/releases`

/**
 * 公共资源（adb / go2rtc / ffmpeg / 养成物模型 / 诗词素材）独立存放的资源发行版代际号。
 * 版本发行版只挂安装包与 APK；公共资源不变更时不随版本重复上传。
 * 资源内容出现不兼容的大改版时，递增代际号并同步更新此处。
 */
export const RESOURCE_TAG = 'resources-1'

const API_BASE = `https://gitee.com/api/v5/repos/${GITEE_OWNER}/${GITEE_REPO}`
const MANIFEST_ASSET = 'artifacts.json'
const TIMEOUT_MS = 10_000
const CACHE_TTL_MS = 10 * 60 * 1000

export interface ReleaseAsset {
  name: string
  url: string
  size: number | null
}

export interface LatestRelease {
  tag: string
  name: string
  notes: string
  assets: ReleaseAsset[]
  manifest: ArtifactManifest | null
  fetchedAt: number
}

let memoryCache: LatestRelease | null = null
let resourceCache: LatestRelease | null = null

function releaseCachePath(): string {
  return join(app.getPath('userData'), 'artifacts', 'release.json')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readDiskCache(): LatestRelease | null {
  try {
    const file = releaseCachePath()
    if (!existsSync(file)) return null
    const raw = JSON.parse(readFileSync(file, 'utf8')) as unknown
    if (!isRecord(raw) || typeof raw.tag !== 'string' || !Array.isArray(raw.assets)) return null
    const assets: ReleaseAsset[] = []
    for (const item of raw.assets) {
      if (!isRecord(item)) continue
      if (typeof item.name !== 'string' || typeof item.url !== 'string') continue
      assets.push({
        name: item.name,
        url: item.url,
        size: typeof item.size === 'number' ? item.size : null
      })
    }
    return {
      tag: raw.tag,
      name: typeof raw.name === 'string' ? raw.name : raw.tag,
      notes: typeof raw.notes === 'string' ? raw.notes : '',
      assets,
      manifest: parseManifest(raw.manifest),
      fetchedAt: typeof raw.fetchedAt === 'number' ? raw.fetchedAt : 0
    }
  } catch (error) {
    log.warn('读取发行版缓存失败', error)
    return null
  }
}

function writeDiskCache(release: LatestRelease): void {
  try {
    const file = releaseCachePath()
    mkdirSync(dirname(file), { recursive: true })
    const slim = {
      tag: release.tag,
      name: release.name,
      notes: release.notes,
      assets: release.assets,
      manifest: release.manifest,
      fetchedAt: release.fetchedAt
    }
    writeFileSync(file, JSON.stringify(slim, null, 2), 'utf8')
  } catch (error) {
    log.warn('写入发行版缓存失败', error)
  }
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await net.fetch(url, {
    headers: {
      Accept: 'application/json',
      'User-Agent': `GrowBuddy/${app.getVersion()}`
    },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  })
  if (!response.ok) throw new Error(`请求失败：HTTP ${response.status}`)
  return (await response.json()) as unknown
}

function normalizeRelease(raw: unknown): LatestRelease {
  const source = Array.isArray(raw) ? raw[0] : raw
  if (!isRecord(source)) throw new Error('发行版数据格式不正确')
  const tag = typeof source.tag_name === 'string' ? source.tag_name : ''
  if (!tag) throw new Error('发行版缺少 tag 名称')
  const assets: ReleaseAsset[] = []
  for (const item of Array.isArray(source.assets) ? source.assets : []) {
    if (!isRecord(item)) continue
    const name = typeof item.name === 'string' ? item.name : ''
    const url =
      (typeof item.browser_download_url === 'string' ? item.browser_download_url : '') ||
      (typeof item.download_url === 'string' ? item.download_url : '')
    if (!name || !url) continue
    assets.push({
      name,
      url,
      size: typeof item.size === 'number' ? item.size : null
    })
  }
  return {
    tag,
    name: typeof source.name === 'string' ? source.name : tag,
    notes: typeof source.body === 'string' ? source.body : '',
    assets,
    manifest: null,
    fetchedAt: Date.now()
  }
}

/** 读取 Gitee 最新发行版及 artifacts.json 清单；10 分钟内存缓存，网络失败时回退磁盘缓存。 */
export async function getLatestRelease(options?: { force?: boolean }): Promise<LatestRelease> {
  if (!options?.force && memoryCache && Date.now() - memoryCache.fetchedAt < CACHE_TTL_MS) {
    return memoryCache
  }
  try {
    const release = normalizeRelease(await fetchJson(`${API_BASE}/releases/latest`))
    const manifestAsset = pickAsset(release.assets, MANIFEST_ASSET)
    if (manifestAsset) {
      try {
        release.manifest = parseManifest(await fetchJson(manifestAsset.url))
      } catch (error) {
        log.warn('读取 artifacts.json 失败，将跳过哈希校验', error)
      }
    }
    memoryCache = release
    writeDiskCache(release)
    return release
  } catch (error) {
    const cached = memoryCache ?? readDiskCache()
    if (cached) {
      log.warn('Gitee 最新发行版获取失败，使用缓存', error)
      memoryCache = cached
      return cached
    }
    throw error
  }
}

/** 拉取固定代际号的公共资源发行版；失败时返回 null，由调用方降级到最新版本版附件。 */
export async function getResourceRelease(): Promise<LatestRelease | null> {
  if (resourceCache && Date.now() - resourceCache.fetchedAt < CACHE_TTL_MS) {
    return resourceCache
  }
  try {
    const release = normalizeRelease(
      await fetchJson(`${API_BASE}/releases/tags/${encodeURIComponent(RESOURCE_TAG)}`)
    )
    resourceCache = release
    return release
  } catch (error) {
    log.warn('获取公共资源发行版失败，将仅使用最新版本版附件', error)
    resourceCache = null
    return null
  }
}

/** 仅测试与排障使用：清空内存缓存。 */
export function resetReleaseCache(): void {
  memoryCache = null
  resourceCache = null
}
