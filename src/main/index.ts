import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  nativeImage,
  net,
  Notification,
  powerMonitor,
  powerSaveBlocker,
  protocol,
  screen,
  shell,
  Tray,
  type NativeImage,
  type MenuItemConstructorOptions
} from 'electron'
import { dirname, join, normalize, sep } from 'path'
import { randomBytes } from 'crypto'
import { hostname } from 'node:os'
import { copyFileSync, cpSync, createReadStream, existsSync, mkdirSync, promises as fs } from 'fs'
import { Readable } from 'stream'
import type { AppData, RendererErrorReport, RtspSaveInput } from '../shared/types'
import type { TvEpicCard } from '../shared/tv'
import log, {
  getCrashDumpsDir,
  getLogsDir,
  initLogging
} from './logger'
import { initMi, shutdownMi, speakAssistant } from './mi'
import { exportCoachLogs, logCoachEvent, requestCoachNotification } from './assistant/coach'
import { initRemoteClientLogs, listClientLogs } from './clientLogs'
import { runMiScene } from './mi/tv'
import {
  castServerPort,
  ensureCastServer,
  initTvCast,
  localAddresses,
  notifyTvCastDataChanged,
  shutdownTvCast,
  startTvCast
} from './tvcast'
import { ensureTvToken, initTvLink, shutdownTvLink } from './tvlink'
import { buildBeaconBody, currentTicket, startLanBeacon, stopLanBeacon } from './discovery'
import { initCloudSync, getCloudSync, shutdownCloudSync } from './cloudsync'
import { initTvSetup, shutdownTvSetup } from './tvsetup'
import { registerMobileAdbIpc } from './android'
import { registerArtifactsIpc } from './artifacts'
import {
  registerAppUpdateIpc,
  startAppUpdateSchedule,
  stopAppUpdateSchedule
} from './updater'
import { closeDatabase, closeDatabaseAndWait, initDatabase, readData, writeData, appendTokenUsage, listTokenUsage, backupDatabaseTo, saveRescueSnapshot } from './db'
import { applyGpuFallbackFromDisk, registerGpuCrashGuard } from './gpuFallback'
import {
  isSnapshotPath,
  listLegacyDatabases,
  listSnapshots,
  pickRestoreSource
} from './db/restore'
import { initBackup, registerBackupIpc, shutdownBackup } from './backup'
import { dailyLogFileName } from './logFiles'
import { fetchWeather } from './weather'
import { synthesizeWav } from './voice/tts'
import { initRecorder, recordingsDir } from './recorder'
import { initAi, shutdownAi } from './ai'
import { initHomeBridge, shutdownHomeBridge } from './homebridge'
import { initVoiceBridge, shutdownVoiceBridge } from './voicebridge/main'
import { MainDataStore, rendererSnapshot } from './homebridge/store'
import { initAssistant, shutdownAssistant } from './assistant'
import { initPerf, mark, markAt, markToNextFrame } from './perf'
import { exportDiagnosticBundle, registerDiagnosticsIpc } from './diagnostics'
import {
  captureFrame,
  cleanCameraDir,
  deleteDevice,
  hasFfmpeg,
  listDevices,
  listMiCameras,
  saveDevice
} from './camera/rtsp'
import { isGo2rtcAvailable, stopGo2rtc } from './camera/go2rtc'
import { authorizeCameraFirewall, getCameraFirewallStatus } from './camera/firewall'
import {
  HIDDEN_ARG,
  autoLaunchPathMatches,
  isAutoLaunchSupported,
  readAutoLaunchItem,
  readAutoLaunchItemAsync,
  writeAutoLaunchItem,
  writeAutoLaunchItemAsync
} from './autoLaunch'

/** 界面与系统菜单里展示的产品名（macOS 菜单栏也会用到） */
const PRODUCT_LABEL = '宝贝快长大'

const isHiddenLaunch = process.argv.includes('--hidden')
/** macOS 菜单栏与「关于」面板显示的产品名，需在 ready 前设置 */
if (process.platform === 'darwin') app.setName(PRODUCT_LABEL)
/** 测试钩子：e2e 用独立 userData 目录，避免污染真实数据 */
const isTestUserData = Boolean(process.env.BKHZD_USER_DATA)
/** 测试钩子：录制演示素材时不进入全屏，避免高分辨率截图过慢 */
const isDemoCapture = Boolean(process.env.BKHZD_DEMO_CAPTURE)

/** 英文标识统一为 GrowBuddy 后的数据目录名 */
const APP_DATA_FOLDER = 'GrowBuddy'
/** 历史版本使用过的数据目录名（包名 / 旧产品名） */
const LEGACY_DATA_FOLDERS = ['baobei-kuai-zhang-da', '宝贝快长大']

const logger = log.scope('app')
const rendererLogger = log.scope('renderer')
const auditLogger = log.scope('audit')
const rendererErrorSources: ReadonlySet<RendererErrorReport['source']> = new Set([
  'error',
  'unhandledrejection',
  'bootstrap'
])
const AUDIT_LEVELS = new Set(['info', 'warn', 'error'] as const)

/**
 * 固定 userData 到 %APPDATA%\GrowBuddy，并在首次启动时迁移旧目录数据，
 * 避免改名后用户看不到已有的打卡与勋章记录。
 *
 * 实时库缺失时，优先从「最新的」本地快照/旧目录恢复，
 * 不再无条件使用遗留目录，防止用更旧的数据覆盖掉较新的记录。
 */
function prepareUserData(): void {
  const appDataRoot = app.getPath('appData')
  const target = join(appDataRoot, APP_DATA_FOLDER)
  mkdirSync(target, { recursive: true })
  app.setPath('userData', target)
  initLogging(target)
  const targetDb = join(target, 'growup.db')
  if (existsSync(targetDb) || existsSync(join(target, 'data.json'))) return

  const source = pickRestoreSource(
    listSnapshots(target),
    listLegacyDatabases(appDataRoot, LEGACY_DATA_FOLDERS)
  )
  if (!source) return

  try {
    if (isSnapshotPath(source.path)) {
      copyFileSync(source.path, targetDb)
      logger.warn(`本地数据库缺失，已从最近快照恢复：${source.path} -> ${targetDb}`)
      return
    }
    cpSync(dirname(source.path), target, { recursive: true, force: false, errorOnExist: false })
    logger.warn(`本地数据库缺失，已从旧数据目录恢复：${dirname(source.path)} -> ${target}`)
  } catch (error) {
    logger.error('恢复本地数据库失败', error)
  }
}

if (isTestUserData) {
  app.setPath('userData', process.env.BKHZD_USER_DATA as string)
  initLogging(app.getPath('userData'))
} else {
  prepareUserData()
}

logger.info('应用启动', {
  version: app.getVersion(),
  electron: process.versions.electron,
  node: process.versions.node,
  platform: process.platform,
  arch: process.arch,
  packaged: app.isPackaged,
  logsDir: getLogsDir(),
  logFile: dailyLogFileName(new Date()),
  crashDumpsDir: getCrashDumpsDir()
})

// 启动耗时埋点：所有 [perf] 标记都以进程创建时刻为原点，升级前后可直接对比
initPerf()

// 作品图片走自定义协议，渲染进程无需文件系统权限
// corsEnabled 必须为 true：three.js 的 GLTFLoader 用 fetch 取 .glb，
// 缺了它跨源请求会被拦成 “Failed to fetch”（GB-004）
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  },
  {
    scheme: 'app-pets',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  },
  {
    scheme: 'app-poetry',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  },
  {
    scheme: 'app-themes',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true
    }
  }
])

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
/** ready-to-show 迟迟不来时的兜底显示定时器 */
let showFallbackTimer: ReturnType<typeof setTimeout> | null = null
/** 启动页窗口：比主界面先亮出来，负责“点开就有反应”的第一眼 */
let splashWindow: BrowserWindow | null = null
/** 启动页最长停留时间，超过就把主窗口放出来，避免一直转圈 */
let splashGuardTimer: ReturnType<typeof setTimeout> | null = null
const SPLASH_WIDTH = 400
const SPLASH_HEIGHT = 360
const MAIN_WINDOW_FALLBACK_MS = 6000
const SPLASH_MAX_MS = 15000
let displayBlockerId: number | null = null
let quitting = false
let hideHintShown = false
let pendingShow = false
let latestData: AppData | null = null
/** 渲染层算好并推送的史诗摘要（投屏看板用，不落库） */
let epicSummary: Record<string, TvEpicCard[]> = {}
const mainDataStore = new MainDataStore({
  getData: () => latestData,
  readData,
  writeData,
  applyData: (data) => applyData(data)
})
let autoLaunchEnabled = false
let trayAlert = false
let trayStatusText = '今天还没有打卡记录'
let menuSignature = ''

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  logger.warn('已有应用实例，当前实例退出')
  app.quit()
} else {
  app.on('before-quit', () => {
    logger.info('应用开始退出')
    quitting = true
    closeSplashWindow()
    stopAppUpdateSchedule()
    shutdownBackup()
    shutdownAssistant()
    shutdownHomeBridge()
    shutdownVoiceBridge()
    shutdownAi()
    shutdownMi()
    shutdownTvSetup()
    shutdownCloudSync()
    shutdownTvLink()
    stopLanBeacon()
    shutdownTvCast()
    stopGo2rtc()
    closeDatabase()
  })

  app.on('second-instance', () => {
    logger.info('收到第二个实例启动请求')
    pendingShow = true
    if (app.isReady()) showMainWindow()
  })

  app.on('window-all-closed', () => {
    // 常驻托盘：窗口全部关闭也不退出，只有托盘「退出程序」才真正退出
  })

  // 显卡进程反复崩溃时自动降级到软件渲染（GB-003）
  const gpuFallbackActive = applyGpuFallbackFromDisk(app.getPath('userData'), logger)
  registerGpuCrashGuard(app.getPath('userData'), logger, gpuFallbackActive)

  app.whenReady()
    .then(async () => {
      logger.info('应用初始化开始')
      app.setAppUserModelId('com.growbuddy.app')
      // 先把启动页亮出来，再跑数据库/备份/AI 等耗时初始化，避免这段时间里用户看不到任何画面
      if (!isHiddenLaunch && !isTestUserData && !isDemoCapture) createSplashWindow()

      await initDatabase()
      mark('database-opened')
      latestData = await readData()
      mark('data-read')
      registerMediaProtocol()
      initRecorder()
      createTray()
      mark('tray-created')
      buildApplicationMenu()
      mark('menu-built')
      applyData(latestData)
      mark('data-applied')
      registerIpc()
      registerBackupIpc()
      mark('ipc-registered')
      await initBackup({
        userDataDir: app.getPath('userData'),
        appVersion: app.getVersion(),
        worksDir: worksDir(),
        childPhotosDir: childPhotosDir(),
        recordingsDir: recordingsDir(),
        snapshotDatabase: backupDatabaseTo,
        closeDatabase: closeDatabaseAndWait,
        relaunch: () => {
          logger.info('[backup] 恢复完成，重启应用')
          app.relaunch()
          app.exit(0)
        },
        notify: (state) => sendToRenderer('backup:state', state)
      })
      mark('init-backup')
      await initMi({
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      mark('init-mi')
      initTvCast({
        getData: () => latestData,
        getEpicSummary: () => epicSummary,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      initTvLink({
        getData: () => latestData,
        getEpicSummary: () => epicSummary,
        worksDir,
        recordingsDir,
        sendToRenderer: (channel, payload) => {
          if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
            return false
          }
          mainWindow.webContents.send(channel, payload)
          return true
        }
      })
      initRemoteClientLogs({
        logsDir: getLogsDir(),
        notify: (list) => sendToRenderer('clientlog:changed', list)
      })
      // 让电视/投屏/手机能随时回传问题日志：开机就把投屏 HTTP 服务拉起来，
      // 不用等到真正投屏或电视装应用时才有端口在听
      void ensureCastServer().then(
        (port) => {
          logger.info(`日志回传端口已就绪：0.0.0.0:${port}`)
          // 通用发现（v2，18771）：任何设备都能收到「电脑在哪、提供什么服务」，
          // 电视端凭票据换令牌，其它设备直接按 services 里的路径接入。
          // v1（18770，带明文令牌）已于 1.16.10 移除，只留这一条通道。
          startLanBeacon(() => {
            const port = castServerPort()
            const urls = localAddresses().map((address) => `http://${address}:${port}`)
            if (urls.length === 0) return null
            return buildBeaconBody({
              name: hostname(),
              urls,
              appVersion: app.getVersion(),
              services: [
                { id: 'tv', path: '/tv-link', ticket: currentTicket('tv') },
                { id: 'cast', path: '/tv' }
              ]
            })
          })
        },
        (error) => logger.warn('日志回传端口启动失败', error)
      )
      initTvSetup({
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      registerMobileAdbIpc()
      registerArtifactsIpc()
      registerAppUpdateIpc()
      await initCloudSync({
        getData: () => latestData,
        worksDir,
        version: app.getVersion(),
        sendToRenderer: (channel, payload) => {
          if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) {
            return false
          }
          mainWindow.webContents.send(channel, payload)
          return true
        }
      })
      mark('init-cloudsync')
      await initAi({
        userDataDir: app.getPath('userData'),
        worksDir,
        getData: () => latestData,
        recordUsage: appendTokenUsage,
        listUsage: listTokenUsage
      })
      mark('init-ai')
      await initHomeBridge({
        store: mainDataStore,
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload),
        capabilities: {
          speak: speakAssistant,
          cast: () => startTvCast(false, undefined, 'timer'),
          capture: async (cameraId) => {
            const selected = cameraId || listDevices(app.getPath('userData')).find((item) => item.enabled)?.id
            if (!selected) return { ok: false, error: '请先选择摄像头' }
            const result = await captureFrame(app.getPath('userData'), selected)
            cleanCameraDir(app.getPath('userData'))
            return result
          },
          runScene: runMiScene
        }
      })
      mark('init-homebridge')
      await initVoiceBridge({
        getData: () => latestData,
        getEndpoint: () => getCloudSync()?.voiceEndpoint() ?? null,
        store: mainDataStore
      })
      mark('init-voicebridge')
      initAssistant({
        getData: () => latestData,
        send: (channel, payload) => sendToRenderer(channel, payload),
        showWindow: showMainWindow,
        speak: speakAssistant,
        balloon: (title, body) => {
          try {
            if (process.platform === 'darwin') {
              new Notification({ title, body }).show()
              return
            }
            tray?.displayBalloon({ icon: windowIcon(), title, content: body })
          } catch (error) {
            logger.warn('小芽助手托盘提示失败', error)
          }
        },
        icon: windowIcon()
      })

      createWindow(!isHiddenLaunch || pendingShow)
      mark('app-init-done')
      startAppUpdateSchedule()
      pendingShow = false
      logger.info('应用初始化完成')

      // 开机自启的注册表校验要连开 2～4 个 reg.exe，Electron 45 下能吃掉 2～3 秒。
      // 异步化后再推到首帧之后（6 秒）：这段时间正好和渲染层解析 4MB 包重叠，
      // 早跑会抢磁盘与 CPU，把 ready-to-show 往后拖。
      setTimeout(() => {
        void syncAutoLaunchFromDataAsync()
      }, 6000)

      // 性能自检：BKHZD_PERF_RESTORE=1 时模拟一次「收起 600ms 后从托盘恢复」，
      // 用来采集恢复耗时基线（托盘点击本身无法自动化）
      if (process.env.BKHZD_PERF_RESTORE === '1') {
        setTimeout(() => {
          if (!mainWindow || mainWindow.isDestroyed()) return
          mainWindow.hide()
          mark('perf-test-hidden')
          setTimeout(() => {
            mark('perf-test-restore')
            showMainWindow()
          }, 600)
        }, 12_000)
      }

      app.on('activate', () => {
        showMainWindow()
      })
    })
    .catch((error) => {
      logger.error('应用初始化失败', error)
      app.exit(1)
    })
}

/** 作品截图存放目录：<userData>/works */
function worksDir(): string {
  return join(app.getPath('userData'), 'works')
}

/** 孩子人脸照片存放目录：<userData>/child-photos */
function childPhotosDir(): string {
  return join(app.getPath('userData'), 'child-photos')
}

/** 习惯提醒定位照目录：<userData>/habit-photos，按保留期自动清理 */
function habitPhotosDir(): string {
  return join(app.getPath('userData'), 'habit-photos')
}

function insideHabitPhotos(target: string): boolean {
  const base = normalize(habitPhotosDir()).toLowerCase()
  const resolved = normalize(target).toLowerCase()
  return resolved.startsWith(base + sep)
}

function insideWorks(target: string): boolean {
  const base = normalize(worksDir()).toLowerCase()
  const resolved = normalize(target).toLowerCase()
  return resolved.startsWith(base + sep)
}

function insideChildPhotos(target: string): boolean {
  const base = normalize(childPhotosDir()).toLowerCase()
  const resolved = normalize(target).toLowerCase()
  return resolved.startsWith(base + sep)
}

function insideRecordings(target: string): boolean {
  const base = normalize(recordingsDir()).toLowerCase()
  const resolved = normalize(target).toLowerCase()
  return resolved.startsWith(base + sep)
}

const MEDIA_CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

function mediaContentType(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot < 0 ? 'application/octet-stream' : MEDIA_CONTENT_TYPES[name.slice(dot).toLowerCase()] ?? 'application/octet-stream'
}

function parseByteRange(header: string, size: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, startRaw, endRaw] = match
  if (!startRaw && !endRaw) return null
  let start: number
  let end: number
  if (!startRaw) {
    const suffix = Number(endRaw)
    if (!Number.isFinite(suffix) || suffix <= 0) return null
    start = Math.max(0, size - suffix)
    end = size - 1
  } else {
    start = Number(startRaw)
    end = endRaw ? Number(endRaw) : size - 1
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return null
  return { start, end: Math.min(end, size - 1) }
}

async function serveMediaFile(
  dir: string,
  isInside: (target: string) => boolean,
  name: string,
  request: Request
): Promise<Response> {
  const target = join(dir, name)
  if (!isInside(target)) return new Response('Forbidden', { status: 403 })
  let size: number
  try {
    const stat = await fs.stat(target)
    if (!stat.isFile()) return new Response('Not found', { status: 404 })
    size = stat.size
  } catch {
    return new Response('Not found', { status: 404 })
  }
  const headers: Record<string, string> = {
    'Content-Type': mediaContentType(name),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache'
  }
  const range = request.headers.get('range')
  if (range) {
    const parsed = parseByteRange(range, size)
    if (!parsed) {
      return new Response('Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${size}` }
      })
    }
    const stream = createReadStream(target, { start: parsed.start, end: parsed.end })
    return new Response(Readable.toWeb(stream) as unknown as ReadableStream, {
      status: 206,
      headers: {
        ...headers,
        'Content-Length': String(parsed.end - parsed.start + 1),
        'Content-Range': `bytes ${parsed.start}-${parsed.end}/${size}`
      }
    })
  }
  return new Response(
    Readable.toWeb(createReadStream(target)) as unknown as ReadableStream,
    { status: 200, headers: { ...headers, 'Content-Length': String(size) } }
  )
}

function registerMediaProtocol(): void {
  protocol.handle('app-media', async (request) => {
    try {
      const url = new URL(request.url)
      const name = decodeURIComponent(url.pathname)
        .replace(/^\/+/, '')
        .replace(/^works[\\/]/i, '')
      if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
        return new Response('Not found', { status: 404 })
      }
      if (url.hostname === 'works') {
        return await serveMediaFile(worksDir(), insideWorks, name, request)
      }
      if (url.hostname === 'child-photos') {
        return await serveMediaFile(childPhotosDir(), insideChildPhotos, name, request)
      }
      if (url.hostname === 'recordings') {
        return await serveMediaFile(recordingsDir(), insideRecordings, name, request)
      }
      if (url.hostname === 'habits') {
        // 手机 / 平板上传的定位照落在 works 目录（走既有媒体上行链路），
        // 电脑端拍的落在 habit-photos；这里先找 habit-photos，再回退 works。
        const inHabit = await serveMediaFile(habitPhotosDir(), insideHabitPhotos, name, request)
        if (inHabit.status !== 404) return inHabit
        return await serveMediaFile(worksDir(), insideWorks, name, request)
      }
      return new Response('Not found', { status: 404 })
    } catch (error) {
      logger.warn('读取媒体文件失败', error)
      return new Response('Not found', { status: 404 })
    }
  })
}

async function saveWorkImageFile(
  dataUrl: string
): Promise<{ path: string; size: number; mime: string } | null> {
  if (typeof dataUrl !== 'string') return null
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const header = dataUrl.slice(0, comma)
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64$/i.exec(header.trim())
  if (!match) return null
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
  let buffer: Buffer
  try {
    buffer = Buffer.from(dataUrl.slice(comma + 1), 'base64')
  } catch {
    return null
  }
  if (buffer.byteLength === 0 || buffer.byteLength > 10 * 1024 * 1024) return null

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
  const dir = worksDir()
  try {
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, name), buffer)
    return { path: name, size: buffer.byteLength, mime }
  } catch (error) {
    logger.error('保存作品图片失败', error)
    return null
  }
}

async function saveChildPhotoFile(
  dataUrl: string
): Promise<{ path: string; size: number } | null> {
  if (typeof dataUrl !== 'string') return null
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const header = dataUrl.slice(0, comma)
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64$/i.exec(header.trim())
  if (!match) return null
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
  let buffer: Buffer
  try {
    buffer = Buffer.from(dataUrl.slice(comma + 1), 'base64')
  } catch {
    return null
  }
  if (buffer.byteLength === 0 || buffer.byteLength > 8 * 1024 * 1024) return null

  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
  const dir = childPhotosDir()
  try {
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, name), buffer)
    return { path: name, size: buffer.byteLength }
  } catch (error) {
    logger.error('保存孩子照片失败', error)
    return null
  }
}

/** 习惯定位照：压缩后由渲染层传入，仅存本地，随记录保留期清理 */
async function saveHabitPhotoFile(
  dataUrl: string
): Promise<{ path: string; size: number } | null> {
  if (typeof dataUrl !== 'string') return null
  const comma = dataUrl.indexOf(',')
  if (comma < 0) return null
  const header = dataUrl.slice(0, comma)
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64$/i.exec(header.trim())
  if (!match) return null
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase()
  let buffer: Buffer
  try {
    buffer = Buffer.from(dataUrl.slice(comma + 1), 'base64')
  } catch {
    return null
  }
  if (buffer.byteLength === 0 || buffer.byteLength > 6 * 1024 * 1024) return null
  const ext = mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg'
  const name = `${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`
  const dir = habitPhotosDir()
  try {
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(join(dir, name), buffer)
    return { path: name, size: buffer.byteLength }
  } catch (error) {
    logger.error('保存习惯定位照失败', error)
    return null
  }
}

async function deleteHabitPhotoFile(name: string): Promise<boolean> {
  if (typeof name !== 'string' || !name) return false
  if (name.includes('..') || name.includes('/') || name.includes('\\')) return false
  const target = join(habitPhotosDir(), name)
  if (insideHabitPhotos(target)) {
    try {
      await fs.unlink(target)
      return true
    } catch {
      // 不在 habit-photos 时继续找 works：手机上传的照片落在那
    }
  }
  const mobileTarget = join(worksDir(), name)
  if (!insideWorks(mobileTarget)) return false
  try {
    await fs.unlink(mobileTarget)
    return true
  } catch {
    return false
  }
}

/** 按保留期清理，keepNames 是仍被记录引用的文件名；dropNames 是过期该删的（含手机上传到 works 的） */
async function pruneHabitPhotos(days: number, keepNames: string[], dropNames: string[] = []): Promise<number> {
  const keep = new Set(keepNames.filter((name) => typeof name === 'string' && name))
  const drop = new Set(
    dropNames.filter((name) => typeof name === 'string' && name && !name.includes('..') && !name.includes('/') && !name.includes('\\'))
  )
  if (!Number.isFinite(days) || days <= 0) days = 0
  const deadline = Date.now() - days * 24 * 60 * 60 * 1000
  let removed = 0
  for (const name of drop) {
    if (await deleteHabitPhotoFile(name)) removed += 1
  }
  try {
    const files = await fs.readdir(habitPhotosDir())
    for (const name of files) {
      if (keep.has(name)) continue
      const target = join(habitPhotosDir(), name)
      try {
        const stat = await fs.stat(target)
        // 保留期 0 表示"跟着记录走"：只删没有引用且超过 1 天的
        const limit = days > 0 ? deadline : Date.now() - 24 * 60 * 60 * 1000
        if (stat.mtimeMs > limit) continue
        await fs.unlink(target)
        removed += 1
      } catch {
        // 单个文件失败不耽误其它文件
      }
    }
  } catch {
    return removed
  }
  return removed
}

async function deleteWorkImageFile(relativePath: string): Promise<boolean> {
  if (typeof relativePath !== 'string' || !relativePath) return false
  if (relativePath.includes('..') || relativePath.includes('/') || relativePath.includes('\\')) {
    return false
  }
  const target = join(worksDir(), relativePath)
  if (!insideWorks(target)) return false
  try {
    await fs.unlink(target)
    return true
  } catch (error) {
    logger.warn('删除作品图片失败', error)
    return false
  }
}

function assetPath(name: string): string {
  const devPath = join(__dirname, '../../build', name)
  if (!app.isPackaged) return devPath
  const packagedPath = join(process.resourcesPath, name)
  // 未打包启动（如端到端测试）时 isPackaged 可能为 true，但资源目录里没有图标
  return existsSync(packagedPath) ? packagedPath : devPath
}

function windowIcon(): string {
  return assetPath('icon.png')
}

function trayIcon(alert: boolean): NativeImage | string {
  if (process.platform === 'darwin') {
    // macOS 的 nativeImage 不支持 PNG 压缩条目的 ICO，且菜单栏只留 18pt 高度
    const image = nativeImage.createFromPath(assetPath('icon.png'))
    if (!image.isEmpty()) {
      const resized = image.resize({ width: 18, height: 18 })
      // 提醒态用彩色图标，普通态保持原样，都与浅色/深色菜单栏兼容
      if (alert) resized.setTemplateImage(false)
      return resized
    }
    return assetPath('icon.png')
  }
  return assetPath(alert ? 'icon-alert.ico' : 'icon.ico')
}

function localToday(): string {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function computeTrayState(data: AppData | null): { alert: boolean; text: string } {
  const child = data?.children.find((item) => item.id === data.activeChildId)
  if (!data || !child) return { alert: false, text: '还没有孩子档案' }

  const today = localToday()
  const checked = data.checkins.some((item) => item.childId === child.id && item.date === today)
  const pendingScreen = data.redemptions.filter(
    (item) => item.childId === child.id && item.type === 'screen' && item.used === false
  )
  const pendingGame = data.redemptions.filter(
    (item) => item.childId === child.id && item.type === 'game' && item.used === false
  )

  const parts: string[] = []
  if (!checked) parts.push('今天还没打卡')
  if (pendingScreen.length > 0) parts.push(`${pendingScreen.length} 张屏幕时间券待使用`)
  if (pendingGame.length > 0) parts.push(`${pendingGame.length} 张游戏券待玩`)

  return {
    alert: parts.length > 0,
    text: parts.length > 0 ? parts.join(' · ') : '今天已完成打卡'
  }
}

function applyData(data: AppData | null): void {
  latestData = data
  notifyTvCastDataChanged(data)
  const state = computeTrayState(data)
  trayAlert = state.alert
  trayStatusText = state.text
  if (!tray) return
  tray.setImage(trayIcon(trayAlert))
  tray.setToolTip(trayAlert ? `宝贝快长大 · ${trayStatusText}` : '宝贝快长大')
  refreshTrayMenu()
}

function createTray(): void {
  tray = new Tray(trayIcon(false))
  tray.setToolTip('宝贝快长大')
  // macOS 上点击托盘图标即弹出菜单（菜单里有「显示主界面」），不再额外绑定点击切换，避免菜单与窗口同时响应
  if (process.platform !== 'darwin') tray.on('click', () => toggleMainWindow())
  refreshTrayMenu(true)
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true)
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
  // 托盘恢复 / 再次唤起：量到画面真正刷新为止
  markToNextFrame(mainWindow, 'main-window-shown')
}

function toggleMainWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible() && mainWindow.isFocused()) {
    mainWindow.hide()
    return
  }
  showMainWindow()
}

function sendToRenderer(channel: string, ...args: unknown[]): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return
  mainWindow.webContents.send(channel, ...args)
}

function quitApp(): void {
  quitting = true
  app.quit()
}

/** 托盘 / 菜单共用：导出脱敏诊断包，完成后在文件管理器里定位 */
function exportDiagnosticsFromMenu(): void {
  void exportDiagnosticBundle(mainWindow).then((result) => {
    if (result.ok && result.path) shell.showItemInFolder(result.path)
  })
}

/**
 * macOS 必须有应用菜单：否则 Cmd+Q / Cmd+C / Cmd+V 等系统快捷键全部失效，
 * 菜单栏还会显示 Electron 默认菜单。Windows 保持原有“无菜单”行为。
 */
function buildApplicationMenu(): void {
  if (process.platform !== 'darwin') return
  const template: MenuItemConstructorOptions[] = [
    {
      label: PRODUCT_LABEL,
      submenu: [
        { role: 'about', label: `关于 ${PRODUCT_LABEL}` },
        {
          label: '导出诊断包（已脱敏）',
          click: () => exportDiagnosticsFromMenu()
        },
        { type: 'separator' },
        {
          label: `显示 ${PRODUCT_LABEL}`,
          click: () => showMainWindow()
        },
        { role: 'hide', label: `隐藏 ${PRODUCT_LABEL}` },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: `退出 ${PRODUCT_LABEL}` }
      ]
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' }
      ]
    },
    {
      label: '显示',
      submenu: [
        { role: 'togglefullscreen', label: '切换全屏' },
        ...(app.isPackaged
          ? []
          : ([
              { type: 'separator' },
              { role: 'reload', label: '重新载入' },
              { role: 'toggleDevTools', label: '开发者工具' }
            ] as MenuItemConstructorOptions[]))
      ]
    },
    { role: 'windowMenu', label: '窗口' }
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

function buildTrayMenu(): void {
  if (!tray) return
  const items: MenuItemConstructorOptions[] = [
    { label: '显示主界面', click: () => showMainWindow() },
    {
      label: '打开成长看板',
      click: () => {
        showMainWindow()
        sendToRenderer('tray:open-board')
      }
    },
    { type: 'separator' },
    {
      label: app.isPackaged ? '开机自启（静默进入托盘）' : '开机自启（仅安装版可用）',
      type: 'checkbox',
      checked: app.isPackaged && autoLaunchEnabled,
      enabled: app.isPackaged,
      click: () => toggleAutoLaunchFromTray()
    },
    { label: trayStatusText, enabled: false },
    { type: 'separator' },
    { label: '导出诊断包（已脱敏）', click: () => exportDiagnosticsFromMenu() },
    { label: '退出程序', click: () => quitApp() }
  ]
  tray.setContextMenu(Menu.buildFromTemplate(items))
}

function refreshTrayMenu(force = false): void {
  const signature = `${autoLaunchEnabled}|${trayStatusText}|${app.isPackaged}`
  if (!force && signature === menuSignature) return
  menuSignature = signature
  buildTrayMenu()
}

function applyAutoLaunch(enabled: boolean): boolean {
  if (!app.isPackaged || isTestUserData || !isAutoLaunchSupported()) return false
  try {
    writeAutoLaunchItem(enabled)
    const item = readAutoLaunchItem()
    const ok = enabled ? autoLaunchPathMatches(item) && item.enabled : !item.exists
    autoLaunchEnabled = ok ? enabled : !enabled
    refreshTrayMenu(true)
    return autoLaunchEnabled
  } catch (error) {
    logger.error('更新开机自启失败', error)
    return autoLaunchEnabled
  }
}

/** 启动时用的异步版：reg.exe 全部走 execFile，不阻塞主线程 */
async function syncAutoLaunchFromDataAsync(): Promise<void> {
  if (!app.isPackaged || isTestUserData || !isAutoLaunchSupported()) {
    autoLaunchEnabled = false
    refreshTrayMenu(true)
    return
  }
  try {
    const desired = latestData?.settings.autoLaunch ?? false
    const item = await readAutoLaunchItemAsync()
    const needsQuoteFix =
      process.platform === 'win32' && item.exists && !item.quoted && item.path.includes(' ')
    if (desired && (!autoLaunchPathMatches(item) || !item.enabled || needsQuoteFix)) {
      await applyAutoLaunchAsync(true)
    } else if (!desired && item.exists) {
      await applyAutoLaunchAsync(false)
    } else {
      autoLaunchEnabled = desired
      refreshTrayMenu(true)
    }
  } catch (error) {
    logger.warn('开机自启状态同步失败', error)
  }
  mark('autolaunch-synced')
}

async function applyAutoLaunchAsync(enabled: boolean): Promise<boolean> {
  if (!app.isPackaged || isTestUserData || !isAutoLaunchSupported()) return false
  try {
    await writeAutoLaunchItemAsync(enabled)
    const item = await readAutoLaunchItemAsync()
    const ok = enabled ? autoLaunchPathMatches(item) && item.enabled : !item.exists
    autoLaunchEnabled = ok ? enabled : !enabled
    refreshTrayMenu(true)
    return autoLaunchEnabled
  } catch (error) {
    logger.error('更新开机自启失败', error)
    return autoLaunchEnabled
  }
}

function toggleAutoLaunchFromTray(): void {
  if (!app.isPackaged) {
    autoLaunchEnabled = false
    refreshTrayMenu(true)
    return
  }
  const next = !autoLaunchEnabled
  applyAutoLaunch(next)
  sendToRenderer('auto-launch:changed', autoLaunchEnabled)
}

/** 原生启动页的 HTML（内联样式，几毫秒即可绘制，不依赖渲染层打包产物） */
function splashHtml(): string {
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<style>
  html,body{margin:0;height:100%;background:transparent;overflow:hidden;-webkit-user-select:none;user-select:none;
    font-family:-apple-system,'Segoe UI','Microsoft YaHei','PingFang SC','Hiragino Sans GB',sans-serif}
  .card{position:relative;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
    gap:8px;border-radius:24px;
    background:radial-gradient(120% 90% at 18% 8%, rgba(255,226,178,.55), transparent 60%),
      radial-gradient(110% 90% at 86% 92%, rgba(206,236,214,.6), transparent 62%), #FFF7EC;
    box-shadow:0 18px 46px rgba(120,90,50,.26)}
  .glow{position:absolute;top:50%;left:50%;width:250px;height:250px;margin:-125px 0 0 -125px;border-radius:50%;
    background:radial-gradient(circle, rgba(255,205,138,.42), rgba(255,205,138,0));animation:breathe 3.4s ease-in-out infinite}
  .mark{position:relative;width:92px;height:92px;border-radius:50%;background:#fff;display:flex;align-items:center;
    justify-content:center;font-size:52px;box-shadow:0 12px 28px rgba(198,148,92,.22);animation:float 2.6s ease-in-out infinite}
  h1{position:relative;margin:8px 0 0;font-size:24px;font-weight:800;letter-spacing:2px;color:#4a3d2f}
  p{position:relative;margin:0;font-size:12.5px;letter-spacing:1px;color:#a08c76}
  .dots{position:relative;display:flex;gap:8px;margin-top:16px}
  .dots i{width:9px;height:9px;border-radius:50%;background:#f2b25c;animation:bounce 1.1s ease-in-out infinite}
  .dots i:nth-child(2){background:#8ccf9c;animation-delay:.16s}
  .dots i:nth-child(3){background:#f2b25c;animation-delay:.32s}
  @keyframes float{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-9px) rotate(3deg)}}
  @keyframes breathe{0%,100%{transform:scale(.92);opacity:.75}50%{transform:scale(1.06);opacity:1}}
  @keyframes bounce{0%,100%{transform:translateY(0);opacity:.55}50%{transform:translateY(-7px);opacity:1}}
</style>
</head>
<body>
  <div class="card">
    <div class="glow"></div>
    <div class="mark">&#127793;</div>
    <h1>宝贝快长大</h1>
    <p>每天一点点，长大一大步</p>
    <div class="dots"><i></i><i></i><i></i></div>
  </div>
</body>
</html>`
}

/**
 * 启动页：独立的无边框小窗口，在主界面首帧画出来之前先把用户接住。
 * 它是纯内联 HTML，不等待渲染层打包产物，所以点开图标几乎立刻就有画面。
 */
function createSplashWindow(): void {
  if (splashWindow && !splashWindow.isDestroyed()) return
  const area = screen.getPrimaryDisplay().workArea
  const win = new BrowserWindow({
    width: SPLASH_WIDTH,
    height: SPLASH_HEIGHT,
    x: Math.round(area.x + (area.width - SPLASH_WIDTH) / 2),
    y: Math.round(area.y + (area.height - SPLASH_HEIGHT) / 2),
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: true,
    backgroundColor: '#00000000',
    title: PRODUCT_LABEL,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  splashWindow = win
  win.setMenuBarVisibility(false)
  win.once('ready-to-show', () => {
    if (!win.isDestroyed() && !win.isVisible()) win.show()
  })
  win.on('closed', () => {
    if (splashWindow === win) splashWindow = null
  })
  void win
    .loadURL(`data:text/html;charset=UTF-8,${encodeURIComponent(splashHtml())}`)
    .catch((error) => logger.warn('启动页加载失败', error))
  // 极端情况下 ready-to-show 也不来，300ms 后直接亮出来
  setTimeout(() => {
    if (win.isDestroyed() || win.isVisible()) return
    win.show()
  }, 300)
  logger.info('启动页已创建')
  mark('splash-created')
}

function closeSplashWindow(): void {
  if (splashGuardTimer) {
    clearTimeout(splashGuardTimer)
    splashGuardTimer = null
  }
  const win = splashWindow
  splashWindow = null
  if (win && !win.isDestroyed()) win.destroy()
}

function createWindow(showOnReady: boolean): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (showOnReady) showMainWindow()
    return
  }

  // 笔记本（尤其 13 寸 MacBook）可用高度可能不足 900，按工作区收敛，避免窗口超出屏幕
  const workArea = screen.getPrimaryDisplay().workAreaSize
  const width = Math.max(1024, Math.min(1360, workArea.width))
  const height = Math.max(700, Math.min(900, workArea.height))

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    backgroundColor: '#FFF7EC',
    autoHideMenuBar: true,
    title: '宝贝快长大',
    icon: windowIcon(),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      contextIsolation: true
    }
  })
  logger.info('主窗口已创建')
  mark('main-window-created')

  mainWindow.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    mainWindow?.hide()
    // macOS 关闭窗口即收起，符合系统习惯，不再弹托盘气泡（displayBalloon 也只在 Windows 有效）
    if (!hideHintShown && process.platform === 'win32') {
      hideHintShown = true
      try {
        tray?.displayBalloon({
          icon: windowIcon(),
          title: '宝贝快长大还在运行',
          content: '窗口已经收起到托盘的狐狸图标里。点一下托盘图标可以回来，要彻底退出请右键选择「退出程序」。'
        })
      } catch (error) {
        logger.error('托盘提示显示失败', error)
      }
    }
  })

  mainWindow.on('closed', () => {
    if (showFallbackTimer) clearTimeout(showFallbackTimer)
    showFallbackTimer = null
    if (splashGuardTimer) clearTimeout(splashGuardTimer)
    splashGuardTimer = null
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
  mark('window-load-start')
  // 渲染层加载分三段看：文档就绪（可执行 JS）→ 打包产物执行完 → 首帧画出。
  // 三段之间若有一段特别长，就能直接定位是磁盘读取、脚本解析还是数据/渲染。
  const contents = mainWindow.webContents
  contents.once('dom-ready', () => mark('window-dom-ready'))
  contents.once('did-finish-load', () => mark('window-did-finish-load'))
  contents.once('did-fail-load', (_event, errorCode, errorDescription) => {
    logger.warn(`主窗口加载失败：${errorCode} ${errorDescription}`)
  })

  mainWindow.once('ready-to-show', () => {
    mark('main-window-ready-to-show')
    if (showFallbackTimer) clearTimeout(showFallbackTimer)
    showFallbackTimer = null
    if (showOnReady) mainWindow?.show()
    // 主界面已经画出来了，启动页可以退场（渲染层内部还有一层启动页负责最后 0.5 秒的交接）
    closeSplashWindow()
  })

  // 兜底：首帧迟迟没画出来时也把窗口亮出来（里面是带兜底动画的启动页），
  // 否则用户点了图标却什么都看不到，会被当成假死
  showFallbackTimer = setTimeout(() => {
    showFallbackTimer = null
    if (!showOnReady || !mainWindow || mainWindow.isDestroyed() || mainWindow.isVisible()) return
    logger.warn('ready-to-show 超时，提前显示主窗口')
    mainWindow.show()
  }, MAIN_WINDOW_FALLBACK_MS)

  // 最后一道保险：首帧始终画不出来时，最迟 SPLASH_MAX_MS 后收起启动页并放出主窗口，避免无限转圈
  if (showOnReady && splashWindow) {
    splashGuardTimer = setTimeout(() => {
      splashGuardTimer = null
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show()
      closeSplashWindow()
      logger.warn('启动页停留超时，已强制显示主窗口')
    }, SPLASH_MAX_MS)
  }
}

function registerIpc(): void {
  // 渲染层上报的启动耗时标记（例如今日清单首帧），换算成相对进程创建的耗时
  ipcMain.on('app:perf-mark', (_event, name: unknown, at: unknown) => {
    if (typeof name !== 'string' || !/^[a-z0-9-]{1,40}$/.test(name)) return
    if (typeof at !== 'number' || !Number.isFinite(at)) return
    markAt(name, at)
  })

  ipcMain.on('app:report-error', (_event, report: unknown) => {
    if (!report || typeof report !== 'object') return
    const candidate = report as Partial<Record<keyof RendererErrorReport, unknown>>
    if (
      typeof candidate.source !== 'string' ||
      !rendererErrorSources.has(candidate.source as RendererErrorReport['source']) ||
      typeof candidate.message !== 'string'
    ) {
      return
    }
    const message = candidate.message.trim().slice(0, 2000)
    if (!message) return
    const stack = typeof candidate.stack === 'string' ? candidate.stack.slice(0, 10_000) : ''
    const text = `[${candidate.source}] ${message}`
    if (stack) rendererLogger.error(text, stack)
    else rendererLogger.error(text)
  })

  ipcMain.on('app:log-event', (_event, level: unknown, message: unknown) => {
    if (typeof message !== 'string') return
    const text = message.trim().slice(0, 500)
    if (!text) return
    const safeLevel: 'info' | 'warn' | 'error' =
      typeof level === 'string' && AUDIT_LEVELS.has(level as 'info' | 'warn' | 'error')
        ? (level as 'info' | 'warn' | 'error')
        : 'info'
    auditLogger[safeLevel](text)
  })

  ipcMain.handle('data:load', async () => {
    const data = await readData()
    applyData(data)
    return rendererSnapshot(data)
  })

  ipcMain.handle('clientlog:list', () => listClientLogs())
  ipcMain.handle('clientlog:open', async () => {
    const dir = getLogsDir()
    if (!dir) return { ok: false, error: '日志目录还没准备好' }
    const error = await shell.openPath(dir)
    return error ? { ok: false, error } : { ok: true }
  })
  registerDiagnosticsIpc()

  ipcMain.handle('data:save', async (_event, data: AppData) => {
    try {
      return await mainDataStore.saveRenderer(data)
    } catch (error) {
      // 写库失败时先把这次的数据整体留一份，避免用户的操作全部丢失
      const rescue = await saveRescueSnapshot(data)
      logger.error(
        '保存数据失败',
        error,
        rescue ? `本次数据已写入保底快照 ${rescue}` : '保底快照写入失败'
      )
      return false
    }
  })

  ipcMain.handle('work:save-image', (_event, dataUrl: string) => saveWorkImageFile(dataUrl))
  ipcMain.handle('child:save-photo', (_event, dataUrl: string) => saveChildPhotoFile(dataUrl))
  ipcMain.handle('work:delete-image', (_event, relativePath: string) =>
    deleteWorkImageFile(relativePath)
  )
  ipcMain.handle('habit:save-photo', (_event, dataUrl: string) => saveHabitPhotoFile(dataUrl))
  ipcMain.handle('habit:delete-photo', (_event, name: string) => deleteHabitPhotoFile(name))
  ipcMain.handle('habit:prune-photos', (_event, days: number, keep: string[], drop?: string[]) =>
    pruneHabitPhotos(days, Array.isArray(keep) ? keep : [], Array.isArray(drop) ? drop : [])
  )

  ipcMain.handle('work:clear-images', async () => {    try {
      await fs.rm(worksDir(), { recursive: true, force: true })
      return true
    } catch (error) {
      logger.error('清理作品图片失败', error)
      return false
    }
  })

  ipcMain.handle('app:set-auto-launch', (_event, enabled: boolean) => {
    if (!app.isPackaged) return false
    applyAutoLaunch(Boolean(enabled))
    sendToRenderer('auto-launch:changed', autoLaunchEnabled)
    return autoLaunchEnabled
  })

  ipcMain.handle('app:get-auto-launch', () => (app.isPackaged ? autoLaunchEnabled : false))
  ipcMain.handle('app:is-packaged', () => app.isPackaged)
  ipcMain.handle('app:is-hidden-launch', () => isHiddenLaunch)

  // 系统全局键鼠空闲状态：用于区分“本应用内无操作”和“整机无操作”，避免在其他应用忙碌时误弹看板
  ipcMain.handle('system:idle-state', (_event, thresholdSeconds: unknown) => {
    const threshold = Math.max(1, Math.round(Number(thresholdSeconds) || 0))
    return {
      state: powerMonitor.getSystemIdleState(threshold),
      idleSeconds: powerMonitor.getSystemIdleTime()
    }
  })

  ipcMain.on('app:quit', () => quitApp())

  // 投屏看板上的史诗摘要由渲染层计算（史诗包定义与进度逻辑都在渲染层），这里只缓存
  ipcMain.on('tvcast:epic-summary', (_event, summary: unknown) => {
    if (!summary || typeof summary !== 'object') return
    epicSummary = summary as Record<string, TvEpicCard[]>
    notifyTvCastDataChanged(latestData)
  })

  ipcMain.on('assistant:notify', (_event, input: { title?: string; body?: string }) => {
    const title = input?.title || '小芽助手'
    const body = input?.body || ''
    try {
      if (Notification.isSupported()) {
        new Notification({ title, body, icon: windowIcon() }).show()
        return
      }
      tray?.displayBalloon({ icon: windowIcon(), title, content: body })
    } catch (error) {
      logger.error('主动提醒通知失败', error)
    }
  })

  // 成长教练：渲染层生成卡片后请求通知，主进程只做节流、安静时段与开关校验
  ipcMain.handle('coach:notify', (_event, input) => requestCoachNotification(input))
  ipcMain.on('coach:log', (_event, event, data) => logCoachEvent(event, data))
  ipcMain.handle('coach:export-logs', () => exportCoachLogs())

  ipcMain.on('display:enter', () => {
    if (!mainWindow) return
    if (displayBlockerId === null) {
      displayBlockerId = powerSaveBlocker.start('prevent-display-sleep')
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    if (!mainWindow.isVisible()) mainWindow.show()
    if (!isDemoCapture) {
      // macOS 的原生全屏会切到独立 Space，配合置顶会失效；用 simpleFullScreen 才能稳稳盖住桌面
      if (process.platform === 'darwin') mainWindow.setSimpleFullScreen(true)
      else mainWindow.setFullScreen(true)
      mainWindow.setAlwaysOnTop(true, 'screen-saver')
    }
    mainWindow.focus()
  })

  ipcMain.on('display:exit', () => {
    if (displayBlockerId !== null) {
      powerSaveBlocker.stop(displayBlockerId)
      displayBlockerId = null
    }
    if (!mainWindow) return
    mainWindow.setAlwaysOnTop(false)
    if (process.platform === 'darwin') mainWindow.setSimpleFullScreen(false)
    else mainWindow.setFullScreen(false)
  })

  ipcMain.handle('camera:list', () => listDevices(app.getPath('userData')))
  ipcMain.handle('camera:list-mi', async () => {
    try {
      const devices = await listMiCameras(app.getPath('userData'))
      return { ok: true, devices, go2rtc: isGo2rtcAvailable() }
    } catch (error) {
      const message = error instanceof Error ? error.message : '获取米家摄像头失败'
      return { ok: false, devices: [], go2rtc: isGo2rtcAvailable(), error: message }
    }
  })
  ipcMain.handle('camera:save', (_event, input: RtspSaveInput) =>
    saveDevice(app.getPath('userData'), input)
  )
  ipcMain.handle('camera:delete', (_event, id: string) => {
    deleteDevice(app.getPath('userData'), id)
    return true
  })
  ipcMain.handle('camera:capture', async (_event, deviceId: string) => {
    try {
      const result = await captureFrame(app.getPath('userData'), deviceId)
      if (!result.ok) logger.warn('摄像头抓帧失败', result.error ?? '未知错误')
      cleanCameraDir(app.getPath('userData'))
      return result
    } catch (error) {
      logger.error('摄像头抓帧异常', error)
      throw error
    }
  })
  ipcMain.handle('camera:has-ffmpeg', () => hasFfmpeg())
  ipcMain.handle('camera:firewall-status', () => getCameraFirewallStatus())
  ipcMain.handle('camera:firewall-authorize', async () => {
    const result = await authorizeCameraFirewall()
    if (!result.ok) {
      logger.warn('摄像头防火墙授权未完成', result.canceled ? '用户取消' : result.error ?? '未知原因')
    }
    return result
  })

  // 书桌终端语音试听：只在本机合成并播放，不经过语音路由，也不写设备队列
  ipcMain.handle('voice:preview', async (_event, text: unknown) => {
    const clean = typeof text === 'string' ? text.replace(/[\u0000-\u001f]/g, ' ').trim() : ''
    if (!clean) return { ok: false, error: '先写一句要试听的话' }
    try {
      const wav = await synthesizeWav(clean)
      // 24kHz / 16bit / 单声道：每秒 48000 字节，去掉 44 字节 WAV 头
      const seconds = Math.max(0.1, Math.round(((wav.length - 44) / 48000) * 10) / 10)
      return { ok: true, dataUrl: `data:audio/wav;base64,${wav.toString('base64')}`, seconds }
    } catch (error) {
      const message = error instanceof Error ? error.message : '语音合成失败'
      logger.warn('书桌终端语音试听失败', message)
      return { ok: false, error: message }
    }
  })

  ipcMain.handle('weather:fetch', async (_event, city: string) => {
    const result = await fetchWeather(city)
    if (!result.ok) {
      logger.warn('天气查询失败', result.error)
      return { ok: false, error: result.error }
    }
    return {
      ok: true,
      city: result.city,
      tempC: result.tempC,
      condition: result.text,
      text: result.text,
      iconUrl: result.iconUrl,
      windKph: result.windKph,
      humidity: result.humidity,
      forecastC: result.forecastC
    }
  })
}
