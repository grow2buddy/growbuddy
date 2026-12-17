import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { StatusBar } from '@capacitor/status-bar'
import type { BabyAPI, MiState, TvSetupState } from '@shared/types'
import { androidLoadData, androidSaveData, initAndroidDatabase } from './db'

/** Android 应用私有数据目录（files）的 URI，启动时解析一次 */
let dataDirUri = ''

export function isAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

function emptyUnsubscribe(): () => void {
  return () => undefined
}

function randomName(ext: string): string {
  const bytes = new Uint8Array(6)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256)
  }
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${Date.now()}-${hex}.${ext}`
}

function base64Bytes(base64: string): number {
  const clean = base64.replace(/=+$/, '')
  return Math.floor((clean.length * 3) / 4)
}

function isSafeFileName(name: string): boolean {
  return Boolean(name) && !name.includes('..') && !name.includes('/') && !name.includes('\\')
}

async function saveWorkImage(
  dataUrl: string
): Promise<{ path: string; size: number; mime: string } | null> {
  if (typeof dataUrl !== 'string') return null
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64$/i.exec(dataUrl.slice(0, comma).trim())
  if (!match) return null

  const rawMime = match[1].toLowerCase()
  const mime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const base64 = dataUrl.slice(comma + 1)
  const size = base64Bytes(base64)
  if (size <= 0 || size > 10 * 1024 * 1024) return null

  const name = randomName(ext)
  try {
    await Filesystem.mkdir({ path: 'works', directory: Directory.Data, recursive: true })
    await Filesystem.writeFile({
      path: `works/${name}`,
      data: base64,
      directory: Directory.Data
    })
    return { path: name, size, mime }
  } catch {
    return null
  }
}

async function deleteWorkImage(name: string): Promise<boolean> {
  if (!isSafeFileName(name)) return false
  try {
    await Filesystem.deleteFile({ path: `works/${name}`, directory: Directory.Data })
    return true
  } catch {
    return false
  }
}

async function clearWorkImages(): Promise<boolean> {
  try {
    const { files } = await Filesystem.readdir({ path: 'works', directory: Directory.Data })
    for (const file of files) {
      if (!isSafeFileName(file.name)) continue
      try {
        await Filesystem.deleteFile({ path: `works/${file.name}`, directory: Directory.Data })
      } catch {
        // 单个文件删除失败不影响其余清理
      }
    }
  } catch {
    // works 目录可能还不存在
  }
  return true
}

async function enterDisplayMode(): Promise<void> {
  try {
    await StatusBar.hide()
  } catch {
    // 忽略状态栏不可用的异常
  }
  try {
    await KeepAwake.keepAwake()
  } catch {
    // 忽略防息屏不可用的异常
  }
}

async function exitDisplayMode(): Promise<void> {
  try {
    await StatusBar.show()
  } catch {
    // 忽略状态栏不可用的异常
  }
  try {
    await KeepAwake.allowSleep()
  } catch {
    // 忽略防息屏不可用的异常
  }
}

const miState: MiState = {
  loggedIn: false,
  loginPending: false,
  deviceId: '',
  deviceName: '',
  lastError: null,
  lastSpokenAt: null
}

const idleTvSetupState: TvSetupState = {
  phase: 'idle',
  host: '',
  port: 5555,
  deviceId: '',
  deviceName: '',
  model: '',
  androidVersion: '',
  installedVersion: '',
  apkVersion: '',
  token: '',
  error: '',
  hint: '',
  logs: [],
  updatedAt: ''
}

function createBridge(): BabyAPI {
  return {
    loadData: androidLoadData,
    saveData: androidSaveData,
    setAutoLaunch: async (enabled: boolean) => enabled,
    getAutoLaunch: async () => false,
    // 手机端不涉及桌面显卡加速，固定按「自动 + 硬件渲染」回报
    getGpuPreference: async () => ({ mode: 'auto', effective: 'on', reason: '自动：当前使用显卡渲染' }),
    setGpuPreference: async (mode) => ({ mode, effective: 'on', reason: '手机端不支持切换' }),
    saveWorkImage,
    deleteWorkImage,
    clearWorkImages,
    recorderListSources: async () => [],
    recorderSelectSource: async () => false,
    saveRecording: async () => null,
    deleteRecording: async () => false,
    clearRecordings: async () => false,
    isPackaged: async () => true,
    isHiddenLaunch: async () => false,
    onAutoLaunchChanged: emptyUnsubscribe,
    onOpenBoard: emptyUnsubscribe,
    enterDisplayMode,
    exitDisplayMode,
    quit: () => {
      void CapApp.exitApp()
    },
    miGetState: async () => miState,
    miLogin: async () => ({ ok: false, error: 'Android 平板端暂不支持米家播报' }),
    miLogout: async () => undefined,
    miListDevices: async () => [],
    miListAllDevices: async () => [],
    miListScenes: async () => [],
    miRunScene: async () => ({ ok: false, error: 'Android 平板端暂不支持米家场景' }),
    miTestSpeak: async () => ({ ok: false, error: 'Android 平板端暂不支持米家播报' }),
    miAnnounce: () => undefined,
    onMiStateChanged: emptyUnsubscribe,
    onTimer: emptyUnsubscribe,
    tvCastGetState: async () => ({
      phase: 'idle' as const,
      mode: null,
      auto: false,
      deviceName: '',
      startedAt: null,
      endsAt: null,
      lastPushAt: null,
      lastError: null,
      frameCount: 0
    }),
    tvCastScan: async () => [],
    tvCastStart: async (_device?: unknown) => ({
      ok: false,
      error: 'Android 平板端暂不支持电视投屏，请在桌面端使用'
    }),
    tvCastStop: async () => undefined,
    tvCastTest: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持电视投屏，请在桌面端使用'
    }),
    tvCastPreview: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持电视投屏，请在桌面端使用'
    }),
    tvCastFirewallStatus: async () => 'unsupported' as const,
    tvCastAuthorizeFirewall: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持电视投屏'
    }),
    onTvCastState: emptyUnsubscribe,
    tvSetupScan: async () => [],
    tvSetupStart: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持电视安装向导，请在桌面端使用',
      state: idleTvSetupState
    }),
    tvSetupCancel: async () => undefined,
    tvSetupGetState: async () => idleTvSetupState,
    tvSetupApkInfo: async () => ({
      available: false,
      error: 'Android 平板端暂不支持电视安装向导，请在桌面端使用'
    }),
    tvSetupDiagnose: async () => ({ items: [] }),
    onTvSetupState: emptyUnsubscribe,
    onTvSetupCandidates: emptyUnsubscribe,
    onTvEpicConfirm: emptyUnsubscribe,
    replyTvEpicConfirm: () => undefined,
    aiListProviders: async () => [],
    aiSaveProvider: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持模型网关，请在桌面端配置'
    }),
    aiDeleteProvider: async () => false,
    aiTestProvider: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持模型网关，请在桌面端配置'
    }),
    aiChat: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持 AI 调用，已使用本地统计'
    }),
    assistantNotify: () => undefined,
    onAssistantReminder: emptyUnsubscribe,
    onAssistantDigest: emptyUnsubscribe,
    onAssistantOpen: emptyUnsubscribe,
    onAssistantSchool: emptyUnsubscribe,
    cameraListDevices: async () => [],
    cameraListMiDevices: async () => ({ ok: true, devices: [], go2rtc: false }),
    cameraSaveDevice: async (input) => ({
      id: input.id ?? 'mock',
      label: input.label,
      url: input.url,
      username: input.username,
      passwordSet: Boolean(input.password),
      enabled: input.enabled ?? true
    }),
    cameraDeleteDevice: async () => false,
    cameraCapture: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持摄像头 RTSP 抓帧',
      hasFfmpeg: false
    }),
    cameraHasFfmpeg: async () => false,
    cameraFirewallStatus: async () => 'unsupported' as const,
    cameraAuthorizeFirewall: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持摄像头防火墙授权'
    }),
    weatherFetch: async () => ({
      ok: false,
      error: 'Android 平板端暂不支持天气查询'
    })
  }
}

/**
 * 在首屏渲染前安装 Android 版 babyAPI，并解析数据目录 URI。
 * Web / Electron 下直接返回，不改变原有行为。
 */
export async function initNativeBridge(): Promise<void> {
  if (!isAndroid()) return

  try {
    await initAndroidDatabase()
  } catch (error) {
    console.error('[db] Android 数据库初始化失败，本次会话不会保存数据', error)
  }

  if (!window.babyAPI) window.babyAPI = createBridge()

  const resolveDir = async (path: string): Promise<string> => {
    const { uri } = await Filesystem.getUri({ path, directory: Directory.Data })
    return uri.replace(/\/+$/, '')
  }
  try {
    dataDirUri = await resolveDir('')
  } catch {
    try {
      dataDirUri = await resolveDir('.')
    } catch {
      dataDirUri = ''
    }
  }
}

/** 作品图片在 Android WebView 中可访问的地址 */
export function androidMediaUrl(relativePath: string): string | undefined {
  if (!isAndroid() || !dataDirUri) return undefined
  return Capacitor.convertFileSrc(`${dataDirUri}/${relativePath}`)
}

/**
 * Android 返回键监听。
 * handler 返回 true 表示已处理，返回 false 时最小化应用。
 */
export function onAndroidBack(handler: () => boolean): () => void {
  if (!isAndroid()) return emptyUnsubscribe()
  let removed = false
  const pending = CapApp.addListener('backButton', () => {
    if (!handler()) void CapApp.minimizeApp()
  })
  return () => {
    if (removed) return
    removed = true
    void pending.then((listener) => listener.remove()).catch(() => undefined)
  }
}
