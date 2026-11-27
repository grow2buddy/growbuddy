import { Directory, Filesystem } from '@capacitor/filesystem'
import type { AppData, Checkin, MobileOp, WorkImage } from '@shared/types'
import { syncAwards } from '../badges'
import { isAndroid } from '../native'
import { fetchSnapshot, pair as pairRequest, ping, postOps, uploadWork } from './client'
import {
  isPaired,
  loadConfig,
  mobileHostLabel,
  saveConfig,
  type MobileLinkConfig
} from './config'
import { scanHosts, type DiscoveredHost } from './discovery'
import { mergeSnapshot } from './merge'
import { clearOps, countOps, enqueueOp, listOps, updatePayloads, removeOps } from './queue'

export type MobileSyncStatus = 'unpaired' | 'idle' | 'syncing' | 'offline'

export interface MobileSyncState {
  status: MobileSyncStatus
  phase: string
  paired: boolean
  host: string
  port: number
  pending: number
  lastSyncAt: string | null
  lastError: string | null
  autoSync: boolean
  autoCleanPhotos: boolean
  deviceName: string
  scanning: boolean
  hosts: DiscoveredHost[]
}

interface SyncBindings {
  getData: () => AppData
  applyData: (next: AppData) => void
}

let bindings: SyncBindings | null = null
let config: MobileLinkConfig | null = null
let state: MobileSyncState = {
  status: 'unpaired',
  phase: '',
  paired: false,
  host: '',
  port: 18770,
  pending: 0,
  lastSyncAt: null,
  lastError: null,
  autoSync: true,
  autoCleanPhotos: true,
  deviceName: '宝贝的手机',
  scanning: false,
  hosts: []
}

const listeners = new Set<() => void>()
let syncing = false
let started = false
let debounceTimer: ReturnType<typeof setTimeout> | null = null
let intervalTimer: ReturnType<typeof setInterval> | null = null

function emit(patch: Partial<MobileSyncState>): void {
  state = { ...state, ...patch }
  listeners.forEach((listener) => listener())
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error ?? '同步失败')
}

export function bindMobileSync(next: SyncBindings): void {
  bindings = next
}

export function subscribeMobileSync(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getMobileSyncState(): MobileSyncState {
  return state
}

async function refresh(): Promise<void> {
  config = await loadConfig()
  const pending = await countOps()
  emit({
    paired: isPaired(config),
    host: config.host,
    port: config.port,
    pending,
    lastSyncAt: config.lastSyncAt,
    autoSync: config.autoSync,
    autoCleanPhotos: config.autoCleanPhotos,
    deviceName: config.deviceName,
    status: isPaired(config)
      ? state.status === 'syncing'
        ? 'syncing'
        : state.status === 'offline'
          ? 'offline'
          : 'idle'
      : 'unpaired'
  })
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const result = String(reader.result ?? '')
      resolve(result.includes(',') ? result.slice(result.indexOf(',') + 1) : result)
    }
    reader.readAsDataURL(blob)
  })
}

async function readWorkBase64(name: string): Promise<string | null> {
  try {
    const { data } = await Filesystem.readFile({
      path: `works/${name}`,
      directory: Directory.Data
    })
    return typeof data === 'string' ? data : await blobToBase64(data)
  } catch {
    return null
  }
}

async function statWork(name: string): Promise<number | null> {
  try {
    const stat = await Filesystem.stat({ path: `works/${name}`, directory: Directory.Data })
    return typeof stat.size === 'number' ? stat.size : 0
  } catch {
    return null
  }
}

function checkinImages(record: Checkin | undefined): WorkImage[] {
  return record?.images?.filter(Boolean) ?? []
}

async function deleteLocalPhoto(name: string): Promise<boolean> {
  try {
    const api = window.babyAPI
    if (api?.deleteWorkImage) return await api.deleteWorkImage(name)
    await Filesystem.deleteFile({ path: `works/${name}`, directory: Directory.Data })
    return true
  } catch {
    return false
  }
}

async function uploadQueuedPhotos(target: {
  host: string
  port: number
  token: string
}): Promise<{ payloads: Map<string, unknown>; uploaded: number }> {
  const queue = await listOps()
  const payloads = new Map<string, unknown>()
  let uploaded = 0
  for (const op of queue) {
    if (op.kind !== 'checkin.create') continue
    const record = op.payload as Checkin
    if (!record?.images?.length) continue
    const images: WorkImage[] = []
    let changed = false
    for (const image of record.images) {
      if (!image?.path || image.syncedAt) {
        images.push(image)
        continue
      }
      const base64 = await readWorkBase64(image.path)
      if (!base64) {
        images.push(image)
        continue
      }
      const result = await uploadWork(target, base64, image.mime || 'image/jpeg')
      if (!result.ok || !result.path) {
        throw new Error(result.error ?? '作品上传失败')
      }
      images.push({ ...image, path: result.path })
      uploaded += 1
      changed = true
    }
    if (changed) payloads.set(op.id, { ...record, images })
  }
  if (payloads.size > 0) await updatePayloads(payloads)
  return { payloads, uploaded }
}

function toOps(queue: Awaited<ReturnType<typeof listOps>>, payloads: Map<string, unknown>): MobileOp[] {
  return queue.map((op) => ({
    id: op.id,
    kind: op.kind,
    payload: payloads.get(op.id) ?? op.payload
  }))
}

async function performSync(reason: 'auto' | 'manual'): Promise<void> {
  if (!isAndroid() || syncing) return
  const current = await loadConfig(true)
  config = current
  if (!isPaired(current)) {
    emit({ status: 'unpaired', phase: '' })
    return
  }
  if (reason === 'auto' && !current.autoSync) return
  if (!bindings) return

  syncing = true
  emit({ status: 'syncing', phase: '连接电脑', lastError: null })
  const target = { host: current.host, port: current.port, token: current.token }

  try {
    const health = await ping(current.host, current.port)
    if (!health.ok) {
      emit({ status: 'offline', phase: '', lastError: health.error ?? '电脑端未就绪' })
      return
    }

    emit({ phase: '上传作品照片' })
    const { payloads } = await uploadQueuedPhotos(target)

    const queue = await listOps()
    if (queue.length > 0) {
      emit({ phase: '提交打卡与账目' })
      const results = await postOps(target, toOps(queue, payloads))
      if (!results.ok) {
        if ((results.error ?? '').includes('配对')) {
          await saveConfig({ host: '', token: '', pairedAt: null })
          emit({ status: 'unpaired', phase: '', lastError: '配对已失效，请重新配对' })
          await refresh()
          return
        }
        emit({ status: 'offline', phase: '', lastError: results.error ?? '提交失败' })
        return
      }

      const resultMap = new Map(results.results.map((item) => [item.id, item]))
      const okOps = queue.filter((op) => resultMap.get(op.id)?.ok)
      const failedOps = queue.filter((op) => !resultMap.get(op.id)?.ok)
      const failures = failedOps
        .map((op) => resultMap.get(op.id)?.error)
        .filter((message): message is string => Boolean(message))

      await removeOps(okOps.map((op) => op.id))

      const syncedCheckinIds = new Set(
        okOps
          .filter((op) => op.kind === 'checkin.create')
          .map((op) => (op.payload as Checkin).id)
          .filter(Boolean)
      )

      const localData = bindings.getData()
      if (current.autoCleanPhotos) {
        const localNames = new Set<string>()
        syncedCheckinIds.forEach((id) => {
          checkinImages(localData.checkins.find((item) => item.id === id)).forEach((image) => {
            if (image.path && !image.syncedAt) localNames.add(image.path)
          })
        })
        for (const name of localNames) await deleteLocalPhoto(name)
      }

      emit({ phase: '更新电脑数据' })
      const snapshotResult = await fetchSnapshot(target, current.deviceName)
      if (!snapshotResult.ok || !snapshotResult.snapshot) {
        emit({
          status: 'offline',
          phase: '',
          lastError: snapshotResult.error ?? '拉取电脑数据失败'
        })
        return
      }

      const remaining = await listOps()
      const mergedBase = mergeSnapshot(localData, snapshotResult.snapshot, toOps(remaining, payloads))
      const now = new Date().toISOString()
      const localById = new Map(localData.checkins.map((item) => [item.id, item]))
      const withSyncMark = {
        ...mergedBase,
        checkins: mergedBase.checkins.map((record) => {
          if (!syncedCheckinIds.has(record.id)) return record
          const localImages = localById.get(record.id)?.images ?? []
          return {
            ...record,
            images: record.images?.map((image, index) => {
              // 关闭自动删除时保留本地文件名，之后仍能按需清理原图
              const localPath = current.autoCleanPhotos ? '' : localImages[index]?.path
              return {
                ...image,
                path: localPath || image.path,
                syncedAt: image.syncedAt ?? now
              }
            })
          }
        })
      }
      bindings.applyData(syncAwards(withSyncMark).data)

      const updated = await saveConfig({ lastSyncAt: now })
      config = updated
      emit({
        status: failures.length > 0 ? 'offline' : 'idle',
        phase: '',
        lastSyncAt: now,
        pending: remaining.length,
        lastError: failures.length > 0 ? failures[0] : null
      })
    } else {
      emit({ phase: '更新电脑数据' })
      const snapshotResult = await fetchSnapshot(target, current.deviceName)
      if (!snapshotResult.ok || !snapshotResult.snapshot) {
        emit({
          status: 'offline',
          phase: '',
          lastError: snapshotResult.error ?? '拉取电脑数据失败'
        })
        return
      }
      const merged = mergeSnapshot(bindings.getData(), snapshotResult.snapshot, [])
      bindings.applyData(syncAwards(merged).data)
      const now = new Date().toISOString()
      await saveConfig({ lastSyncAt: now })
      emit({ status: 'idle', phase: '', lastSyncAt: now, pending: 0, lastError: null })
    }
  } catch (error) {
    emit({ status: 'offline', phase: '', lastError: describe(error) })
  } finally {
    syncing = false
  }
}

export async function syncNow(): Promise<void> {
  await performSync('manual')
}

export function scheduleSync(delayMs = 3000): void {
  if (!isAndroid()) return
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    debounceTimer = null
    void performSync('auto')
  }, delayMs)
}

export async function enqueueMobileOp(kind: MobileOp['kind'], payload: unknown): Promise<void> {
  if (!isAndroid()) return
  const current = config ?? (await loadConfig())
  if (!isPaired(current)) return
  await enqueueOp(kind, payload)
  await refresh()
  scheduleSync()
}

export async function pairDevice(input: {
  host: string
  port: number
  code: string
}): Promise<{ ok: boolean; error?: string }> {
  const base = await loadConfig()
  const health = await ping(input.host, input.port)
  if (!health.ok) return { ok: false, error: health.error ?? '找不到这台电脑' }
  const result = await pairRequest({
    host: input.host,
    port: input.port,
    code: input.code,
    deviceId: base.deviceId,
    deviceName: base.deviceName
  })
  if (!result.ok || !result.token) return { ok: false, error: result.error ?? '配对失败' }
  config = await saveConfig({
    host: input.host,
    port: input.port,
    token: result.token,
    pairedAt: new Date().toISOString()
  })
  await refresh()
  await performSync('manual')
  return { ok: true }
}

export async function unpairDevice(): Promise<void> {
  await clearOps()
  config = await saveConfig({ host: '', token: '', pairedAt: null, lastSyncAt: null })
  await refresh()
  emit({ status: 'unpaired', phase: '', pending: 0, lastError: null })
}

export async function scan(): Promise<DiscoveredHost[]> {
  emit({ scanning: true })
  const hosts = await scanHosts()
  emit({ scanning: false, hosts })
  return hosts
}

export async function updateAutoSync(value: boolean): Promise<void> {
  config = await saveConfig({ autoSync: value })
  emit({ autoSync: value })
  if (value) scheduleSync(500)
}

export async function updateAutoCleanPhotos(value: boolean): Promise<void> {
  config = await saveConfig({ autoCleanPhotos: value })
  emit({ autoCleanPhotos: value })
}

function allSyncedImages(data: AppData): WorkImage[] {
  const images: WorkImage[] = []
  data.checkins.forEach((record) => {
    checkinImages(record).forEach((image) => {
      if (image.syncedAt && image.path) images.push(image)
    })
  })
  return images
}

export async function getSyncedPhotoStats(): Promise<{ count: number; bytes: number }> {
  if (!bindings || !isAndroid()) return { count: 0, bytes: 0 }
  let count = 0
  let bytes = 0
  for (const image of allSyncedImages(bindings.getData())) {
    const size = await statWork(image.path)
    if (size === null) continue
    count += 1
    bytes += size || image.size || 0
  }
  return { count, bytes }
}

export async function cleanSyncedPhotos(): Promise<{ count: number; bytes: number }> {
  if (!bindings) return { count: 0, bytes: 0 }
  let count = 0
  let bytes = 0
  for (const image of allSyncedImages(bindings.getData())) {
    const size = await statWork(image.path)
    if (size === null) continue
    if (await deleteLocalPhoto(image.path)) {
      count += 1
      bytes += size || image.size || 0
    }
  }
  return { count, bytes }
}

export function hostLabel(): string {
  return mobileHostLabel(config)
}

export function startMobileSync(): void {
  if (!isAndroid() || started) return
  started = true
  void refresh()
  window.addEventListener('online', () => scheduleSync(800))
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(600)
  })
  intervalTimer = setInterval(() => {
    if (document.visibilityState === 'visible') void performSync('auto')
  }, 60_000)
  scheduleSync(1200)
}

export function stopMobileSync(): void {
  started = false
  if (debounceTimer) clearTimeout(debounceTimer)
  if (intervalTimer) clearInterval(intervalTimer)
  debounceTimer = null
  intervalTimer = null
}
