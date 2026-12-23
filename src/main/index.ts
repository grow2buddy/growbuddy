import {
  app,
  BrowserWindow,
  dialog,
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
import {
  copyFileSync,
  cpSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  promises as fs
} from 'fs'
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
import { trayIcon as buildTrayIcon, createTraySafely } from './tray'
import { registerArtifactProtocols, registerArtifactsIpc } from './artifacts'
import {
  registerAppUpdateIpc,
  startAppUpdateSchedule,
  stopAppUpdateSchedule
} from './updater'
import { closeDatabase, closeDatabaseAndWait, initDatabase, readData, writeData, appendTokenUsage, listTokenUsage, backupDatabaseTo, saveRescueSnapshot } from './db'
import { initTxLog, recoverUnfinishedIntents } from './txlog/service'
import { registerTxLogIpc } from './txlog/ipc'
import { registerWalletIpc } from './wallets/ipc'
import { applyGpuFallbackFromDisk, clearGpuFallbackFlag, readGpuFallbackFlag, registerGpuCrashGuard, writeGpuFallbackFlag } from './gpuFallback'
import {
  enterDisplayWindow,
  exitDisplayWindow,
  normalizeDisplayEntrySource
} from './displayWindow'
import { shouldTripSlowFirstFrame } from './gpuGuard'
import {
  isSnapshotPath,
  listLegacyDatabases,
  listSnapshots,
  pickRestoreSource
} from './db/restore'
import { initBackup, registerBackupIpc, shutdownBackup } from './backup'
import { dailyLogFileName } from './logFiles'
import { fetchWeather } from './weather'
import { createSpeechService, type SpeechService } from './speech'
import { previewVoice } from './speech/preview'
import { initRecorder, recordingsDir } from './recorder'
import { initAi, shutdownAi } from './ai'
import { initHomeBridge, shutdownHomeBridge } from './homebridge'
import { currentVoiceBridge, initVoiceBridge, shutdownVoiceBridge } from './voicebridge/main'
import { createSproutTurn } from './sprout/turn'
import { MainDataStore, rendererSnapshot } from './homebridge/store'
import { initAssistant, shutdownAssistant } from './assistant'
import { initPerf, elapsedBetween, mark, markAt, markToNextFrame } from './perf'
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
import {
  MAX_ZOOM,
  MIN_ZOOM,
  defaultWindowGeometry,
  ensureVisible,
  minSizeFor,
  normalizeGpuPreference,
  normalizeWindowGeometry,
  normalizeZoom,
  readDesktopState,
  writeDesktopState,
  type DesktopState,
  type GpuPreference,
  type Rect
} from './windowState'

/** 界面与系统菜单里展示的产品名（macOS 菜单栏也会用到） */
const PRODUCT_LABEL = '宝贝快长大'
/** 任务栏分组标识：必须与安装包 appId 一致，快捷方式才认得出是同一个应用 */
const APP_USER_MODEL_ID = 'com.growbuddy.app'
// Windows 上要在建窗口之前设置，任务栏才会按这个 ID 归组并使用我们的图标
if (process.platform === 'win32') app.setAppUserModelId(APP_USER_MODEL_ID)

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

// 作品图片走自定义协议，渲染进程无需文件系统权限。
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
/**
 * 统一语音合成入口：第一次用到时才创建，启动阶段不加载任何 TTS 模型。
 * 云端地址是动态的（登录后才配对），所以这里只传 getter。
 */
let speechService: SpeechService | null = null
function speech(): SpeechService {
  if (!speechService) {
    speechService = createSpeechService({
      getData: () => latestData,
      getEndpoint: () => getCloudSync()?.voiceEndpoint() ?? null,
      modelsDir: join(app.getPath('userData'), 'models', 'tts'),
      log: (event, data) => logger.info(event, data)
    })
    // 启动后 idle 预热：只加载盘上已有的离线语音包，失败退避，不顶首帧
    speechService.warmup()
  }
  return speechService
}
let autoLaunchEnabled = false
let trayAlert = false
let trayStatusText = '今天还没有打卡记录'
let menuSignature = ''

/** 桌面壳层的持久化状态：窗口位置、缩放、是否提示过「收起到托盘」 */
const desktopStateFile = join(app.getPath('userData'), 'desktop-state.json')
let desktopState: DesktopState = readDesktopState(desktopStateFile)
let desktopStateTimer: ReturnType<typeof setTimeout> | null = null
/** 渲染进程崩溃后的自动恢复节流：同一时间窗内只自动 reload 一次 */
let lastRendererRecoveryAt = 0
/** 托盘单击延时：用来吞掉双击的第二下，避免双击托盘把窗口开了又收起 */
let trayClickTimer: ReturnType<typeof setTimeout> | null = null
const TRAY_CLICK_DELAY_MS = 240
const RENDERER_RECOVERY_WINDOW_MS = 120_000

const gotLock = app.requestSingleInstanceLock()

if (!gotLock) {
  logger.warn('已有应用实例，当前实例退出')
  app.quit()
} else {
  app.on('before-quit', () => {
    logger.info('应用开始退出')
    quitting = true
    captureWindowState()
    persistDesktopState()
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

  // 渲染/GPU/网络等子进程被杀或崩溃时留痕，便于对上崩溃转储定位
  app.on('child-process-gone', (_event, details) => {
    logger.warn('子进程退出', details)
  })

  // 显卡进程反复崩溃、或首帧慢到离谱时自动降级到软件渲染（GB-003）
  const gpuFallbackActive = applyGpuFallbackFromDisk(app.getPath('userData'), logger, {
    forceOn: normalizeGpuPreference(desktopState.gpu) === 'on',
    forceOff: normalizeGpuPreference(desktopState.gpu) === 'off'
  })
  registerGpuCrashGuard(app.getPath('userData'), logger, gpuFallbackActive)

  app.whenReady()
    .then(async () => {
      logger.info('应用初始化开始')
      // 模块加载期设置过一次，但 Electron 初始化应用身份时会把它冲掉（实测任务栏仍按默认身份认人），
      // 这里在建任何窗口之前再压一次，保证窗口归属我们自己的 AUMID
      if (process.platform === 'win32') app.setAppUserModelId(APP_USER_MODEL_ID)

      // 显示器拔插 / 分辨率变化：把窗口拉回可见区域，孩子不会开出一个"看不见的窗口"
      screen.on('display-removed', keepWindowOnScreen)
      screen.on('display-metrics-changed', keepWindowOnScreen)

      // Windows 靠开始菜单里的快捷方式认人：有带 AUMID 的快捷方式，任务栏才稳定显示我们的名字和图标，
      // 而不是被机器上别的 Electron 快捷方式抢走身份（曾出现过任务栏变成 Electron 原子图标）
      ensureStartMenuShortcut()

      // 睡眠唤醒后旧 TCP 往往已经失效：主动重建云端中继，不用等心跳超时
      powerMonitor.on('suspend', () => logger.info('系统进入睡眠'))
      powerMonitor.on('resume', () => {
        logger.info('系统从睡眠恢复，检查云端中继')
        getCloudSync()?.reconnect('system-resume')
      })

      try {
        await initTxLog({
          userDataDir: app.getPath('userData'),
          getParentPin: () => latestData?.settings.parentPin ?? '',
          getPinConfigured: () => {
            const settings = latestData?.settings
            if (typeof settings?.pinConfigured === 'boolean') return settings.pinConfigured
            return Boolean(settings?.parentPin && settings.parentPin !== '1234')
          },
          onError: (message, error) => logger.warn(message, error)
        })
      } catch (error) {
        // 日志目录不可用不能挡住应用启动；后续写入自动跳过日志
        logger.warn('[txlog] 初始化失败，本次运行不记录事务日志', error)
      }
      await initDatabase()
      mark('database-opened')
      latestData = await readData()
      await recoverUnfinishedIntents()
      mark('data-read')
      registerMediaProtocol()
      // 主题封面 / 古诗词素材也走自定义协议：必须赶在 createWindow 之前注册，
      // 否则窗口的网络进程先起来，protocol.handle 挂不上，图片会整片 404。
      registerArtifactProtocols()
      initRecorder()
      createTray()
      mark('tray-created')
      buildApplicationMenu()
      mark('menu-built')
      applyData(latestData)
      mark('data-applied')
      registerIpc()
      registerTxLogIpc()
      registerWalletIpc(mainDataStore)
      registerBackupIpc()
      mark('ipc-registered')
      // 数据与核心 IPC 就绪后立刻创建窗口：备份、米家、云端、AI、语音桥这些服务
      // 加起来要几百毫秒，没必要挡在用户看界面之前，让它们和渲染层加载并行跑
      createWindow(!isHiddenLaunch || pendingShow)
      // 启动页放在主窗口之后创建：Windows 的任务栏按钮是按「进程里第一个窗口」的身份建的，
      // 启动页先建会让按钮顶着 Electron 的默认图标和标题，之后再改也不刷新。
      // 代价只是启动页晚 0.3 秒左右出现，主界面照样在数据读完后立刻开载。
      if (!isHiddenLaunch && !isTestUserData && !isDemoCapture) createSplashWindow()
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
      // 孩子端小芽：主进程只做「听」和「说」；打卡/兑换/计时由渲染层执行，走界面同一份规则
  const sproutTurn = createSproutTurn({
    getData: () => latestData,
    tts: (input) => speech().speak(input.text, { sampleRate: input.sampleRate }),
    getBridge: currentVoiceBridge,
    log: (event, data) => logger.info(`[sprout] ${event}`, data ?? {})
  })
  ipcMain.handle(
    'sprout:listen',
    async (_event, input: { wavBase64?: string; childId?: string | null }) => {
      try {
        return await sproutTurn.listen({
          wavBase64: typeof input?.wavBase64 === 'string' ? input.wavBase64 : '',
          childId: typeof input?.childId === 'string' ? input.childId : null
        })
      } catch (error) {
        logger.warn('[sprout] 识别失败', error instanceof Error ? error.message : String(error))
        return { ok: false, kind: 'error', code: 'AsrFailed' }
      }
    }
  )
  ipcMain.handle(
    'sprout:speak',
    async (_event, input: { text?: string; childId?: string | null }) => {
      try {
        return await sproutTurn.speak({
          text: typeof input?.text === 'string' ? input.text : '',
          childId: typeof input?.childId === 'string' ? input.childId : null
        })
      } catch (error) {
        logger.warn('[sprout] 合成失败', error instanceof Error ? error.message : String(error))
        return { ok: false, code: 'SynthFailed' }
      }
    }
  )
  ipcMain.handle('sprout:status', async () => sproutTurn.status())
  // 学习录入的语音转写：只识别，不判意图、不进模型
  ipcMain.handle('sprout:transcribe', async (_event, input: { wavBase64?: string }) => {
    try {
      return await sproutTurn.transcribe({
        wavBase64: typeof input?.wavBase64 === 'string' ? input.wavBase64 : ''
      })
    } catch (error) {
      logger.warn('[sprout] 转写失败', error instanceof Error ? error.message : String(error))
      return { ok: false, code: 'AsrFailed' }
    }
  })

      registerMobileAdbIpc()
      registerArtifactsIpc()
      registerAppUpdateIpc()
      await initCloudSync({
        getData: () => latestData,
        worksDir,
        version: app.getVersion(),
        // 手机端小芽经由中转问电脑要「听」和「说」的能力
        sprout: {
          listen: (input) => sproutTurn.listen(input),
          speak: (input) => sproutTurn.speak(input),
          chat: (input) => sproutTurn.chat(input),
          transcribe: (input) => sproutTurn.transcribe(input),
          status: () => sproutTurn.status()
        },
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
        speech: speech(),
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
        store: mainDataStore,
        speech: speech()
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
  // Windows 的任务栏、Alt-Tab、悬停预览更认多尺寸 ICO：
  // 只给一张 512px PNG 时，系统要自己缩，小尺寸下容易糊，个别环境还会退回 Electron 默认图标。
  if (process.platform === 'win32') {
    const ico = assetPath('icon.ico')
    if (existsSync(ico)) return ico
  }
  return assetPath('icon.png')
}

function trayIcon(alert: boolean): NativeImage | string {
  return buildTrayIcon(alert, {
    platform: process.platform,
    assetPath,
    createImage: (path) => nativeImage.createFromPath(path)
  })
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

/** 当前所有显示器的工作区，主屏排第一：窗口校正都以它为准 */
function workAreas(): Rect[] {
  const primary = screen.getPrimaryDisplay()
  const others = screen.getAllDisplays().filter((display) => display.id !== primary.id)
  return [primary, ...others].map((display) => display.workArea)
}

function persistDesktopState(): void {
  if (desktopStateTimer) {
    clearTimeout(desktopStateTimer)
    desktopStateTimer = null
  }
  writeDesktopState(desktopStateFile, desktopState)
}

/** 拖动/缩放会连续触发，落盘节流到 400ms，退出前再强制写一次 */
function persistDesktopStateSoon(): void {
  if (desktopStateTimer) clearTimeout(desktopStateTimer)
  desktopStateTimer = setTimeout(() => {
    desktopStateTimer = null
    writeDesktopState(desktopStateFile, desktopState)
  }, 400)
  desktopStateTimer.unref?.()
}

/** 把当前窗口几何写进内存状态（最大化时仍记住还原后的尺寸） */
function captureWindowState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const maximized = mainWindow.isMaximized()
  let zoom = desktopState.window?.zoom ?? 1
  if (!mainWindow.webContents.isDestroyed()) {
    zoom = normalizeZoom(mainWindow.webContents.getZoomFactor())
  }
  let bounds = desktopState.window?.bounds
  try {
    bounds = mainWindow.getNormalBounds()
  } catch {
    // 窗口正在销毁时取不到，沿用上一次的
  }
  if (!bounds) return
  desktopState = { ...desktopState, window: { bounds, maximized, zoom } }
}

function setZoomFactor(factor: number): void {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.webContents.isDestroyed()) return
  const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(factor * 10) / 10))
  mainWindow.webContents.setZoomFactor(zoom)
  if (desktopState.window) {
    desktopState = { ...desktopState, window: { ...desktopState.window, zoom } }
    persistDesktopStateSoon()
  }
}

/** 显示器拔插/分辨率变化后把窗口拉回可见区，避免整块界面留在不存在的屏幕上 */
function keepWindowOnScreen(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (mainWindow.isMaximized() || mainWindow.isFullScreen()) return
  const next = ensureVisible(mainWindow.getBounds(), workAreas())
  if (!next) return
  logger.warn('显示器变化，窗口已移回可见区域', next)
  mainWindow.setBounds(next)
  persistDesktopStateSoon()
}

function createTray(): void {
  // 托盘只是锦上添花：图标解不出来 / 桌面没有托盘宿主（Linux 无 StatusNotifier 等）时
  // new Tray() 会抛错，绝不能让它中断初始化把主窗口一起带走，这里降级为无托盘运行
  const created = createTraySafely(
    () => new Tray(trayIcon(false)),
    (error) => logger.warn('托盘创建失败，已降级为无托盘运行（主窗口不受影响）', error)
  )
  if (!created) {
    tray = null
    return
  }
  tray = created
  created.setToolTip('宝贝快长大')
  // macOS 上点击托盘图标即弹出菜单（菜单里有「显示主界面」），不再额外绑定点击切换，避免菜单与窗口同时响应
  if (process.platform !== 'darwin') {
    // Windows 双击托盘时 click 会连发两次，直接 toggle 等于"开了又收"。
    // 这里把单击延后 240ms：第二下到达就取消，交给 double-click 处理。
    created.on('click', () => {
      if (trayClickTimer) {
        clearTimeout(trayClickTimer)
        trayClickTimer = null
        return
      }
      trayClickTimer = setTimeout(() => {
        trayClickTimer = null
        toggleMainWindow()
      }, TRAY_CLICK_DELAY_MS)
    })
    created.on('double-click', () => {
      if (trayClickTimer) {
        clearTimeout(trayClickTimer)
        trayClickTimer = null
      }
      showMainWindow()
    })
  }
  refreshTrayMenu(true)
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow(true)
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  keepWindowOnScreen()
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
  if (process.platform !== 'darwin') {
    // 打包版去掉 Electron 默认的英文菜单：autoHideMenuBar 只是"藏起来"，
    // 按一下 Alt 仍会弹出 File / Edit / View 和 Toggle Developer Tools，很出戏。
    // 开发版保留，方便开 DevTools。
    if (app.isPackaged) Menu.setApplicationMenu(null)
    return
  }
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
    {
      label: '打开日志目录',
      click: () => {
        const dir = getLogsDir()
        if (!dir) return
        void shell.openPath(dir).then((error) => {
          if (error) logger.warn('打开日志目录失败', error)
        })
      }
    },
    {
      label: '重启应用',
      click: () => {
        logger.info('托盘请求重启应用')
        quitting = true
        captureWindowState()
        persistDesktopState()
        app.relaunch()
        app.exit(0)
      }
    },
    { label: '导出诊断包（已脱敏）', click: () => exportDiagnosticsFromMenu() },
    { label: `版本 v${app.getVersion()}`, enabled: false },
    { type: 'separator' },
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
<title>宝贝快长大</title>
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
    // 启动页也在任务栏/悬停预览里露脸，必须带自己的图标，
    // 否则那几秒里看到的是 Electron 默认的原子图标
    icon: windowIcon(),
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false
    }
  })
  splashWindow = win
  win.setMenuBarVisibility(false)
  // skipTaskbar 在个别 Windows 版本 + 透明窗口组合下会失效，建完再压一次
  win.setSkipTaskbar(true)
  win.once('ready-to-show', () => {
    if (!win.isDestroyed() && !win.isVisible()) win.show()
    if (!win.isDestroyed()) win.setSkipTaskbar(true)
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

function attachWindowStateTracking(win: BrowserWindow): void {
  const save = (): void => {
    captureWindowState()
    persistDesktopStateSoon()
  }
  win.on('resize', save)
  win.on('move', save)
  win.on('maximize', save)
  win.on('unmaximize', save)
}

/**
 * 外链一律交给系统浏览器。
 * 渲染层里任何 <a target="_blank"> 或 window.open 都不该把应用本身导航走——
 * 真发生了就只能看着白屏，孩子也回不来。
 */
function attachNavigationGuards(win: BrowserWindow): void {
  const contents = win.webContents
  contents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  contents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    const sameApp = devUrl ? url.startsWith(devUrl) : url.startsWith('file://')
    if (sameApp) return
    event.preventDefault()
    logger.info('拦截应用内导航', { url })
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url)
  })
}

/** 渲染进程卡死/崩溃时的自救：先自动 reload，短时间反复崩溃才让用户决定 */
function attachRendererRecovery(win: BrowserWindow): void {
  const contents = win.webContents
  let unresponsiveTimer: ReturnType<typeof setTimeout> | null = null

  contents.on('unresponsive', () => {
    logger.warn('界面暂无响应，等待 10 秒后再提示')
    if (unresponsiveTimer) clearTimeout(unresponsiveTimer)
    unresponsiveTimer = setTimeout(() => {
      unresponsiveTimer = null
      if (win.isDestroyed() || quitting) return
      // 窗口已收起到托盘时不要弹出来：用户可能正在别的软件里工作，
      // 后台渲染卡顿只记日志，等用户主动唤醒窗口后再处理
      if (!win.isVisible()) {
        logger.warn('界面暂无响应，但窗口在后台，保持静默不抢焦点')
        return
      }
      showMainWindow()
      void dialog
        .showMessageBox(win, {
          type: 'warning',
          title: PRODUCT_LABEL,
          message: '界面暂时没有响应',
          detail: '可能是正在处理的图片或视频太久。可以再等一会儿，或者重新加载界面（数据已保存）。',
          buttons: ['继续等待', '重新加载界面'],
          defaultId: 0,
          cancelId: 0,
          noLink: true
        })
        .then((result) => {
          if (result.response === 1 && !win.isDestroyed()) win.webContents.reload()
        })
    }, 10_000)
    unresponsiveTimer.unref?.()
  })

  contents.on('responsive', () => {
    if (unresponsiveTimer) clearTimeout(unresponsiveTimer)
    unresponsiveTimer = null
  })

  contents.on('render-process-gone', (_event, details) => {
    logger.error('渲染进程异常退出', details)
    if (quitting || win.isDestroyed()) return
    const now = Date.now()
    if (now - lastRendererRecoveryAt > RENDERER_RECOVERY_WINDOW_MS) {
      lastRendererRecoveryAt = now
      logger.warn('界面崩溃，2 分钟内首次自动恢复')
      setTimeout(() => {
        if (!win.isDestroyed()) win.webContents.reload()
      }, 500)
      return
    }
    // 连续崩溃且窗口在后台：静默再 reload 一次，不把窗口弹出来打断别的软件
    if (!win.isVisible()) {
      logger.warn('界面连续崩溃，但窗口在后台，保持静默并再次尝试自动恢复')
      setTimeout(() => {
        if (!win.isDestroyed()) win.webContents.reload()
      }, 500)
      return
    }
    showMainWindow()
    void dialog
      .showMessageBox(win, {
        type: 'error',
        title: PRODUCT_LABEL,
        message: '界面进程连续异常退出',
        detail: '自动恢复没有成功。可以再试一次，或退出程序后重新打开；打卡与勋章记录都存在本地，不会丢失。',
        buttons: ['重新加载界面', '退出程序'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })
      .then((result) => {
        if (result.response === 1) {
          quitApp()
          return
        }
        if (!win.isDestroyed()) win.webContents.reload()
      })
  })
}

/** 桌面端常用缩放/全屏快捷键：没有菜单栏也得能用 */
function attachWindowShortcuts(win: BrowserWindow): void {
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return
    if (input.key === 'F11') {
      event.preventDefault()
      win.setFullScreen(!win.isFullScreen())
      return
    }
    if (input.key === 'Escape' && win.isFullScreen()) {
      win.setFullScreen(false)
      return
    }
    const mod = process.platform === 'darwin' ? input.meta : input.control
    if (!mod || input.alt) return
    const current = win.webContents.getZoomFactor()
    if (input.key === '0' || input.key === ')') {
      event.preventDefault()
      setZoomFactor(1)
      return
    }
    if (input.key === '=' || input.key === '+') {
      event.preventDefault()
      setZoomFactor(current + 0.1)
      return
    }
    if (input.key === '-' || input.key === '_') {
      event.preventDefault()
      setZoomFactor(current - 0.1)
    }
  })
}

/**
 * 在开始菜单里放一个带 AppUserModelID 的快捷方式，并清掉冒用这个身份的旧快捷方式。
 *
 * Windows 的任务栏按钮身份（名字 + 图标）不完全看窗口标题：它按 AUMID 去开始菜单里
 * 找对应的 .lnk，找到谁就用谁的「文件名 + 图标」。我们开发时用 `npm start` 跑 Electron，
 * Electron 会替我们建 `Electron.lnk`（指向 node_modules 里的 electron.exe，图标是原子），
 * 但它带的是我们正式版的 AUMID。于是打包版一启动，任务栏就被这个开发用快捷方式冒名，
 * 显示成 "Electron" + 原子图标 —— 实测改窗口标题、改窗口图标都无效。
 *
 * 这里做两件事：
 * 1. 把「AUMID 是我们的、但目标不是当前 exe」的快捷方式改名（.stale 后缀，可还原）；
 * 2. 每次启动都重写自己的快捷方式（覆盖写，保证 appUserModelId 一定在）。
 * 顺带让开始菜单搜索也能直接找到应用。
 */
function ensureStartMenuShortcut(): void {
  if (process.platform !== 'win32' || !app.isPackaged) return
  try {
    const programsDir = join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs')
    const shortcutPath = join(programsDir, `${PRODUCT_LABEL}.lnk`)
    const exePath = app.getPath('exe')
    mkdirSync(programsDir, { recursive: true })

    // 1. 清理冒名的旧快捷方式（只动那些声明自己是我们 AUMID 的）
    let entries: string[] = []
    try {
      entries = readdirSync(programsDir)
    } catch (error) {
      logger.warn('读取开始菜单目录失败', error)
    }
    for (const name of entries) {
      if (!name.toLowerCase().endsWith('.lnk')) continue
      const candidate = join(programsDir, name)
      if (normalize(candidate) === normalize(shortcutPath)) continue
      try {
        const bytes = readFileSync(candidate)
        // .lnk 里的字符串是 UTF-16LE，直接按字节找 AUMID 即可，无需解析结构
        if (!bytes.includes(Buffer.from(APP_USER_MODEL_ID, 'utf16le'))) continue
        renameSync(candidate, `${candidate}.stale`)
        logger.warn('已停用冒用本应用身份的快捷方式', { candidate })
      } catch (error) {
        logger.warn('检查快捷方式失败', { candidate, error })
      }
    }

    // 2. 重写自己的快捷方式
    const created = shell.writeShortcutLink(shortcutPath, 'create', {
      target: exePath,
      cwd: dirname(exePath),
      description: PRODUCT_LABEL,
      icon: exePath,
      iconIndex: 0,
      appUserModelId: APP_USER_MODEL_ID
    })
    if (created) logger.info('开始菜单快捷方式已就绪', { shortcutPath })
    else logger.warn('写开始菜单快捷方式失败', { shortcutPath })
  } catch (error) {
    // 快捷方式只是身份与入口的补强，失败不影响启动
    logger.warn('处理开始菜单快捷方式异常', error)
  }
}

function createWindow(showOnReady: boolean): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (showOnReady) showMainWindow()
    return
  }

  // 窗口尺寸按上次的来；换过显示器就按当前工作区校正，笔记本小屏也不会超出屏幕
  const areas = workAreas()
  const geometry = normalizeWindowGeometry(desktopState.window, areas) ?? defaultWindowGeometry(areas[0])
  const min = minSizeFor(areas[0])
  desktopState = { ...desktopState, window: geometry }

  mainWindow = new BrowserWindow({
    x: geometry.bounds.x,
    y: geometry.bounds.y,
    width: geometry.bounds.width,
    height: geometry.bounds.height,
    minWidth: min.width,
    minHeight: min.height,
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
  if (geometry.maximized) mainWindow.maximize()
  logger.info('主窗口已创建', { bounds: geometry.bounds, maximized: geometry.maximized, zoom: geometry.zoom })
  mark('main-window-created')

  attachWindowStateTracking(mainWindow)
  attachNavigationGuards(mainWindow)
  attachRendererRecovery(mainWindow)
  attachWindowShortcuts(mainWindow)

  mainWindow.on('close', (event) => {
    if (quitting) return
    captureWindowState()
    persistDesktopState()
    event.preventDefault()
    mainWindow?.hide()
    // macOS 关闭窗口即收起，符合系统习惯，不再弹托盘气泡（displayBalloon 也只在 Windows 有效）
    if (!desktopState.closeHintShown && process.platform === 'win32') {
      desktopState = { ...desktopState, closeHintShown: true }
      persistDesktopState()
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
  // 文档一就绪就把窗口亮出来：HTML 里自带一层启动页（🌱 + 呼吸光晕），
  // 比"等 React 首帧再显示"早 3～4 秒，用户点完图标马上有反馈。
  contents.once('dom-ready', () => {
    mark('window-dom-ready')
    if (!showOnReady) return
    if (showFallbackTimer) clearTimeout(showFallbackTimer)
    showFallbackTimer = null
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show()
    closeSplashWindow()
  })
  contents.once('did-finish-load', () => {
    mark('window-did-finish-load')
    // 缩放要在文档加载完成后设置，否则会被导航重置回 1
    if (!contents.isDestroyed()) contents.setZoomFactor(desktopState.window?.zoom ?? 1)
  })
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

/** 首帧判定只做一次，避免热重载/多窗口重复触发 */
let firstFrameChecked = false

/**
 * 「数据就绪 → 首帧」这段如果长到离谱，说明这台机器的显卡合成很慢：
 *
 * 实测同一份产物，软件渲染约 350ms，硬件合成约 4000ms（虚拟显卡 / 老驱动的典型表现）。
 * 记一条降级标记，下次启动自动改用软件渲染；用户手动选过「用显卡渲染」时不插手。
 */
function noteSlowFirstFrame(): void {
  if (firstFrameChecked) return
  firstFrameChecked = true
  if (!app.isPackaged) return
  const preference = normalizeGpuPreference(desktopState.gpu)
  if (preference !== 'auto') return
  const elapsed = elapsedBetween('renderer-data-loaded', 'renderer-first-frame')
  if (!shouldTripSlowFirstFrame(elapsed)) return
  const userDataDir = app.getPath('userData')
  if (readGpuFallbackFlag(userDataDir)) return
  writeGpuFallbackFlag(userDataDir, logger, 'slow-first-frame', `数据就绪到首帧 ${elapsed}ms`)
  if (desktopState.slowFrameNoticeShown) return
  desktopState = { ...desktopState, slowFrameNoticeShown: true }
  persistDesktopStateSoon()
  try {
    if (Notification.isSupported()) {
      new Notification({
        title: '启动有点慢，已准备改用软件渲染',
        body: '这台机器的显卡合成较慢，下次启动会自动改用软件渲染。想坚持用显卡可以在「设置 → 图形加速」里改回来。',
        icon: windowIcon()
      }).show()
    }
  } catch (error) {
    logger.warn('首帧过慢提示发送失败', error)
  }
}

function gpuPreferenceSnapshot(): { mode: GpuPreference; effective: 'on' | 'off'; reason: string } {
  const mode = normalizeGpuPreference(desktopState.gpu)
  if (mode === 'on') return { mode, effective: 'on', reason: '设置里指定用显卡渲染' }
  if (mode === 'off') return { mode, effective: 'off', reason: '设置里指定用软件渲染' }
  const flag = readGpuFallbackFlag(app.getPath('userData'))
  if (flag) {
    return {
      mode,
      effective: 'off',
      reason: flag.reason === 'slow-first-frame' ? '检测到启动过慢，已自动改用软件渲染' : '显卡进程反复崩溃，已自动改用软件渲染'
    }
  }
  return { mode, effective: 'on', reason: '自动：当前使用显卡渲染' }
}

function registerIpc(): void {
  // 渲染层上报的启动耗时标记（例如今日清单首帧），换算成相对进程创建的耗时
  ipcMain.on('app:perf-mark', (_event, name: unknown, at: unknown) => {
    if (typeof name !== 'string' || !/^[a-z0-9-]{1,40}$/.test(name)) return
    if (typeof at !== 'number' || !Number.isFinite(at)) return
    markAt(name, at)
    // 首帧画完才有完整的两段耗时：慢到离谱就把「下次用软件渲染」记下来
    if (name === 'renderer-first-frame') noteSlowFirstFrame()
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

  // 图形加速偏好：设置页读当前状态、改偏好。真正生效要等下一次启动。
  ipcMain.handle('app:get-gpu-preference', () => gpuPreferenceSnapshot())
  ipcMain.handle('app:set-gpu-preference', (_event, mode: unknown) => {
    const next = normalizeGpuPreference(mode)
    desktopState = { ...desktopState, gpu: next }
    persistDesktopState()
    if (next === 'off') {
      writeGpuFallbackFlag(app.getPath('userData'), logger, 'user-choice', '设置里手动选用软件渲染')
    } else {
      clearGpuFallbackFlag(app.getPath('userData'), logger)
    }
    logger.info('[gpu] 图形加速偏好已更新', { mode: next })
    return gpuPreferenceSnapshot()
  })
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

  ipcMain.on('display:enter', (_event, source: unknown) => {
    if (!mainWindow) return
    const origin = normalizeDisplayEntrySource(source)
    const decision = enterDisplayWindow(mainWindow, origin, {
      platform: process.platform,
      demoCapture: isDemoCapture
    })
    if (decision.startsWith('skipped')) {
      // 用户正在其他软件里操作时，到点/空闲的看板请求只记日志，不动窗口：
      // 这是「看板自己弹出来打断工作」的根因修复点之一
      logger.info('已忽略看板进入请求，避免抢焦点', { source: origin, decision })
      return
    }
    if (displayBlockerId === null) {
      displayBlockerId = powerSaveBlocker.start('prevent-display-sleep')
    }
    logger.info('成长看板已进入展示', { source: origin, decision })
  })

  ipcMain.on('display:exit', () => {
    if (displayBlockerId !== null) {
      powerSaveBlocker.stop(displayBlockerId)
      displayBlockerId = null
    }
    if (!mainWindow) return
    exitDisplayWindow(mainWindow, { platform: process.platform, demoCapture: isDemoCapture })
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

  // 书桌终端语音试听：合成后只在本机播放，不经过语音路由，也不写设备队列
  ipcMain.handle('voice:preview', async (_event, text: unknown) => {
    // 试听与设备播报同一口径：24kHz，链路仍是 cache → cloud → sherpa → system-sapi
    const result = await previewVoice(
      (input, options) => speech().speak(input, options),
      text
    )
    if (!result.ok) logger.warn('书桌终端语音试听失败', result.error)
    return result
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
