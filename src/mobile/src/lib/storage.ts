import { Capacitor } from '@capacitor/core'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { SyncOp, SyncPartName, SyncParts } from '@shared/sync/types'
import { emptyParts } from '@shared/sync/merge'

const ROOT = 'growbuddy-mobile'
const KV_DIR = `${ROOT}/kv`
const FILE_DIR = `${ROOT}/files`
const WEB_PREFIX = 'growbuddy-mobile:'
const native = Capacitor.isNativePlatform()

export interface MobileConfig {
  serverUrl: string
  familyId: string
  familyName: string
  deviceId: string
  deviceName: string
  deviceToken: string
  lanEnabled: boolean
  lanHost: string | null
  lanPort: number | null
  lastSyncAt: string | null
  activeChildId: string | null
  /** 本机参与屏幕时间提醒的设置；旧配置缺省时按设备形态补默认值 */
  screenTime?: {
    enabled: boolean
    /** 本机对应的屏幕时间设备名，如 平板 / 电视 / 屏幕 */
    device: string
  }
}

export interface PartCache {
  parts: SyncParts | null
  etags: Partial<Record<SyncPartName, string>>
  savedAt: string | null
}

const CONFIG_KEY = 'config'
const CACHE_KEY = 'parts-cache'
const QUEUE_KEY = 'ops-queue'

/* ---------------------------- Web IndexedDB 兜底 ---------------------------- */

const DB_NAME = 'growbuddy-mobile'
const STORE = 'files'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('打开本地存储失败'))
  })
}

async function idbGet(key: string): Promise<string | null> {
  if (typeof indexedDB === 'undefined') return null
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(key)
    request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null)
    request.onerror = () => reject(request.error ?? new Error('读取本地文件失败'))
  })
}

async function idbSet(key: string, value: string | null): Promise<void> {
  if (typeof indexedDB === 'undefined') return
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
    const request = value === null ? store.delete(key) : store.put(value, key)
    request.onsuccess = () => resolve()
    request.onerror = () => reject(request.error ?? new Error('写入本地文件失败'))
  })
}

/* ------------------------------- JSON 读写 -------------------------------- */

async function ensureDir(path: string): Promise<void> {
  if (!native) return
  try {
    await Filesystem.mkdir({ path, directory: Directory.Data, recursive: true })
  } catch {
    // 目录已存在
  }
}

export async function readJson<T>(key: string): Promise<T | null> {
  try {
    if (!native) {
      const text = localStorage.getItem(WEB_PREFIX + key)
      return text ? (JSON.parse(text) as T) : null
    }
    await ensureDir(KV_DIR)
    const file = await Filesystem.readFile({
      path: `${KV_DIR}/${key}.json`,
      directory: Directory.Data,
      encoding: Encoding.UTF8
    })
    return JSON.parse(String(file.data)) as T
  } catch {
    return null
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  const text = JSON.stringify(value)
  if (!native) {
    localStorage.setItem(WEB_PREFIX + key, text)
    return
  }
  await ensureDir(KV_DIR)
  await Filesystem.writeFile({
    path: `${KV_DIR}/${key}.json`,
    data: text,
    directory: Directory.Data,
    encoding: Encoding.UTF8,
    recursive: true
  })
}

export async function removeJson(key: string): Promise<void> {
  if (!native) {
    localStorage.removeItem(WEB_PREFIX + key)
    return
  }
  try {
    await Filesystem.deleteFile({ path: `${KV_DIR}/${key}.json`, directory: Directory.Data })
  } catch {
    // 文件不存在
  }
}

/* ------------------------------ 二进制文件 ------------------------------- */

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
}

export async function writeBase64(name: string, base64: string): Promise<void> {
  const fileName = safeFileName(name)
  if (!native) {
    await idbSet(fileName, base64)
    return
  }
  await ensureDir(FILE_DIR)
  await Filesystem.writeFile({
    path: `${FILE_DIR}/${fileName}`,
    data: base64,
    directory: Directory.Data,
    recursive: true
  })
}

export async function readBase64(name: string): Promise<string | null> {
  const fileName = safeFileName(name)
  if (!native) return idbGet(fileName)
  try {
    const file = await Filesystem.readFile({
      path: `${FILE_DIR}/${fileName}`,
      directory: Directory.Data
    })
    return typeof file.data === 'string' ? file.data : null
  } catch {
    return null
  }
}

export async function deleteFile(name: string): Promise<void> {
  const fileName = safeFileName(name)
  if (!native) {
    await idbSet(fileName, null)
    return
  }
  try {
    await Filesystem.deleteFile({ path: `${FILE_DIR}/${fileName}`, directory: Directory.Data })
  } catch {
    // 文件不存在
  }
}

export async function fileUri(name: string): Promise<string | null> {
  if (!native) return null
  try {
    const result = await Filesystem.getUri({
      path: `${FILE_DIR}/${safeFileName(name)}`,
      directory: Directory.Data
    })
    return Capacitor.convertFileSrc(result.uri)
  } catch {
    return null
  }
}

/* ------------------------------ 业务快捷方法 ----------------------------- */

export function loadConfig(): Promise<MobileConfig | null> {
  return readJson<MobileConfig>(CONFIG_KEY)
}

export function saveConfig(config: MobileConfig): Promise<void> {
  return writeJson(CONFIG_KEY, config)
}

export function clearConfig(): Promise<void> {
  return removeJson(CONFIG_KEY)
}

export async function loadPartCache(): Promise<PartCache> {
  const cache = await readJson<PartCache>(CACHE_KEY)
  const base = cache?.parts ?? null
  // 旧版本缓存可能缺少后续新增的分区（如 habits / study / medalAdjustments），
  // 以空数据为底合并，避免页面直接解引用 undefined 导致整页崩溃。
  const parts = base
    ? { ...emptyParts(), ...base, timers: base.timers ?? [] }
    : null
  return {
    parts,
    etags: cache?.etags ?? {},
    savedAt: cache?.savedAt ?? null
  }
}

export function savePartCache(cache: PartCache): Promise<void> {
  return writeJson(CACHE_KEY, cache)
}

export async function loadQueue(): Promise<SyncOp[]> {
  const queue = await readJson<SyncOp[]>(QUEUE_KEY)
  return Array.isArray(queue) ? queue : []
}

export function saveQueue(queue: SyncOp[]): Promise<void> {
  return writeJson(QUEUE_KEY, queue)
}
