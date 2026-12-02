import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { useSyncExternalStore } from 'react'
import type { AppUpdateStatus } from '@shared/types'
import { onAppResume } from './native'
import { mobileVersion } from './version'

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const RELEASE_URL = 'https://gitee.com/xl_wenqiang/growbuddy/releases'

interface NativeCheckResult {
  currentVersionName: string
  currentVersionCode: number
  updateAvailable: boolean
  latestVersionName?: string
  latestVersionCode?: number
  notes?: string
  size?: number
  downloadedBytes?: number
}

interface NativeDownloadResult {
  status: 'ready'
  latestVersionName: string
  notes?: string
  downloadedBytes: number
  size: number
}

interface AppUpdatePlugin {
  check(): Promise<NativeCheckResult>
  download(): Promise<NativeDownloadResult>
  install(): Promise<{ status: 'started' | 'permission-required' }>
  openInstallPermission(): Promise<void>
  addListener(
    event: 'progress',
    listener: (progress: { received: number; total: number }) => void
  ): Promise<PluginListenerHandle>
}

export interface MobileAppUpdateState {
  status: AppUpdateStatus
  supported: boolean
  currentVersion: string
  currentVersionCode: number | null
  latestVersion?: string
  notes?: string
  downloadedBytes: number
  totalBytes: number | null
  releaseUrl: string
  lastCheckedAt?: number
  error?: string
  permissionRequired: boolean
  installLaunched: boolean
}

const plugin = registerPlugin<AppUpdatePlugin>('AppUpdate')
const supported = Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
const listeners = new Set<(state: MobileAppUpdateState) => void>()
let state: MobileAppUpdateState = {
  status: 'idle',
  supported,
  currentVersion: mobileVersion(),
  currentVersionCode: null,
  downloadedBytes: 0,
  totalBytes: null,
  releaseUrl: RELEASE_URL,
  permissionRequired: false,
  installLaunched: false
}
let checkPromise: Promise<MobileAppUpdateState> | null = null
let downloadPromise: Promise<MobileAppUpdateState> | null = null
let installPromise: Promise<MobileAppUpdateState> | null = null
let lastCheckAttempt = 0
let startupTimer: number | null = null
let intervalTimer: number | null = null
let stopResume: (() => void) | null = null
let progressHandle: PluginListenerHandle | null = null

function getSnapshot(): MobileAppUpdateState {
  return state
}

function setState(patch: Partial<MobileAppUpdateState>): MobileAppUpdateState {
  state = { ...state, ...patch }
  for (const listener of listeners) listener(state)
  return state
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function hasCheckedTask(): boolean {
  return Boolean(state.latestVersion)
}

export function checkAppUpdate(manual = false): Promise<MobileAppUpdateState> {
  if (!supported) {
    if (manual) setState({ status: 'error', error: '当前环境不支持应用内更新' })
    return Promise.resolve(state)
  }
  if (checkPromise || downloadPromise) return Promise.resolve(state)
  lastCheckAttempt = Date.now()
  setState({ status: 'checking', error: undefined, installLaunched: false })
  checkPromise = plugin.check()
    .then((result) => {
      const next = setState({
        currentVersion: result.currentVersionName,
        currentVersionCode: result.currentVersionCode,
        lastCheckedAt: Date.now(),
        latestVersion: result.updateAvailable ? result.latestVersionName : undefined,
        notes: result.updateAvailable ? result.notes : undefined,
        downloadedBytes: result.updateAvailable ? result.downloadedBytes ?? 0 : 0,
        totalBytes: result.updateAvailable ? result.size ?? null : null,
        status: result.updateAvailable ? 'available' : 'idle',
        error: undefined,
        permissionRequired: false
      })
      if (result.updateAvailable) void downloadAppUpdate()
      return next
    })
    .catch((error) => {
      console.warn('检查应用更新失败', error)
      return setState({
        status: 'error',
        lastCheckedAt: Date.now(),
        error: `检查更新失败：${errorMessage(error)}`
      })
    })
    .finally(() => {
      checkPromise = null
    })
  return checkPromise
}

export function downloadAppUpdate(): Promise<MobileAppUpdateState> {
  if (!supported) return Promise.resolve(state)
  if (downloadPromise) return downloadPromise
  if (!hasCheckedTask()) {
    setState({ status: 'error', error: '请先检查更新' })
    return Promise.resolve(state)
  }
  setState({
    status: 'downloading',
    downloadedBytes: 0,
    error: undefined,
    installLaunched: false
  })
  downloadPromise = plugin.download()
    .then((result) => setState({
      status: 'ready',
      latestVersion: result.latestVersionName,
      notes: result.notes,
      downloadedBytes: result.downloadedBytes,
      totalBytes: result.size,
      error: undefined,
      permissionRequired: false
    }))
    .catch((error) => {
      console.warn('下载应用更新失败', error)
      return setState({ status: 'error', error: `下载更新失败：${errorMessage(error)}` })
    })
    .finally(() => {
      downloadPromise = null
    })
  return downloadPromise
}

export function installAppUpdate(): Promise<MobileAppUpdateState> {
  if (!supported || !hasCheckedTask()) return Promise.resolve(state)
  if (installPromise) return installPromise
  setState({ status: 'installing', error: undefined, installLaunched: false })
  installPromise = plugin.install()
    .then((result) => setState({
      status: 'ready',
      permissionRequired: result.status === 'permission-required',
      installLaunched: result.status === 'started',
      error: result.status === 'started' ? '已调起系统安装界面，请在系统中确认安装' : undefined
    }))
    .catch((error) => setState({
      status: 'ready',
      error: `无法启动安装：${errorMessage(error)}`
    }))
    .finally(() => {
      installPromise = null
    })
  return installPromise
}

export async function openAppInstallPermission(): Promise<void> {
  if (!supported) return
  await plugin.openInstallPermission()
  setState({ permissionRequired: false, error: undefined })
}

export function subscribeAppUpdate(listener: (state: MobileAppUpdateState) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAppUpdate(): MobileAppUpdateState {
  return useSyncExternalStore(subscribeAppUpdate, getSnapshot, getSnapshot)
}

function maybeCheckAutomatically(): void {
  if (Date.now() - lastCheckAttempt >= CHECK_INTERVAL_MS) void checkAppUpdate(false)
}

/** 应用级启动一次；未配对、加载中和正常页面共用同一任务。 */
export function startAppUpdateSchedule(): () => void {
  if (!supported || startupTimer !== null || intervalTimer !== null) return () => undefined
  void CapApp.getInfo().then((info) => {
    if (info.version) setState({ currentVersion: info.version })
  }).catch(() => undefined)
  void plugin.addListener('progress', ({ received, total }) => {
    if (state.status === 'downloading') setState({ downloadedBytes: received, totalBytes: total })
  }).then((handle) => {
    progressHandle = handle
  }).catch(() => undefined)
  startupTimer = window.setTimeout(() => {
    startupTimer = null
    maybeCheckAutomatically()
  }, 2000)
  intervalTimer = window.setInterval(maybeCheckAutomatically, CHECK_INTERVAL_MS)
  stopResume = onAppResume(maybeCheckAutomatically)
  return () => {
    if (startupTimer !== null) window.clearTimeout(startupTimer)
    if (intervalTimer !== null) window.clearInterval(intervalTimer)
    startupTimer = null
    intervalTimer = null
    stopResume?.()
    stopResume = null
    if (progressHandle) void progressHandle.remove()
    progressHandle = null
  }
}
