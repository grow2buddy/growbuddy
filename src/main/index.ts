import {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  net,
  Notification,
  powerSaveBlocker,
  protocol,
  Tray,
  type MenuItemConstructorOptions
} from 'electron'
import { dirname, join, normalize, sep } from 'path'
import { execFileSync } from 'child_process'
import { randomBytes } from 'crypto'
import { copyFileSync, cpSync, createReadStream, existsSync, mkdirSync, promises as fs } from 'fs'
import { Readable } from 'stream'
import type { AppData, RendererErrorReport, RtspSaveInput } from '../shared/types'
import log, {
  getCrashDumpsDir,
  getLogsDir,
  initLogging
} from './logger'
import { initMi, shutdownMi, speakAssistant } from './mi'
import { initTvCast, notifyTvCastDataChanged, shutdownTvCast } from './tvcast'
import { initTvLink, shutdownTvLink } from './tvlink'
import { initCloudSync, shutdownCloudSync } from './cloudsync'
import { initTvSetup, shutdownTvSetup } from './tvsetup'
import { registerMobileAdbIpc } from './android'
import { registerArtifactsIpc } from './artifacts'
import { closeDatabase, initDatabase, readData, writeData, appendTokenUsage, listTokenUsage, backupDatabaseTo } from './db'
import {
  isSnapshotPath,
  listLegacyDatabases,
  listSnapshots,
  pickRestoreSource
} from './db/restore'
import { initBackup, registerBackupIpc, shutdownBackup } from './backup'
import { dailyLogFileName } from './logFiles'
import { initRecorder, recordingsDir } from './recorder'
import { initAi, shutdownAi } from './ai'
import { initAssistant, shutdownAssistant } from './assistant'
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

const HIDDEN_ARG = '--hidden'
const LOGIN_ITEM_NAME = 'GrowBuddy'
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const STARTUP_APPROVED_KEY =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'

const isHiddenLaunch = process.argv.includes('--hidden')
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

// 作品图片走自定义协议，渲染进程无需文件系统权限
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app-media',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  },
  {
    scheme: 'app-pets',
    privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true }
  }
])

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null
let displayBlockerId: number | null = null
let quitting = false
let hideHintShown = false
let pendingShow = false
let latestData: AppData | null = null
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
    shutdownBackup()
    shutdownAssistant()
    shutdownAi()
    shutdownMi()
    shutdownTvSetup()
    shutdownCloudSync()
    shutdownTvLink()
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

  app.whenReady()
    .then(async () => {
      logger.info('应用初始化开始')
      app.setAppUserModelId('com.growbuddy.app')

      await initDatabase()
      latestData = await readData()
      registerMediaProtocol()
      initRecorder()
      createTray()
      applyData(latestData)
      syncAutoLaunchFromData()
      registerIpc()
      registerBackupIpc()
      await initBackup({
        userDataDir: app.getPath('userData'),
        appVersion: app.getVersion(),
        worksDir: worksDir(),
        childPhotosDir: childPhotosDir(),
        recordingsDir: recordingsDir(),
        snapshotDatabase: backupDatabaseTo,
        notify: (state) => sendToRenderer('backup:state', state)
      })
      await initMi({
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      initTvCast({
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      initTvLink({
        getData: () => latestData,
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
      initTvSetup({
        getData: () => latestData,
        notify: (channel, payload) => sendToRenderer(channel, payload)
      })
      registerMobileAdbIpc()
      registerArtifactsIpc()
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
      await initAi({
        userDataDir: app.getPath('userData'),
        worksDir,
        getData: () => latestData,
        recordUsage: appendTokenUsage,
        listUsage: listTokenUsage
      })
      initAssistant({
        getData: () => latestData,
        send: (channel, payload) => sendToRenderer(channel, payload),
        showWindow: showMainWindow,
        speak: speakAssistant,
        balloon: (title, body) => {
          try {
            tray?.displayBalloon({ icon: windowIcon(), title, content: body })
          } catch (error) {
            logger.warn('小芽助手托盘提示失败', error)
          }
        },
        icon: windowIcon()
      })

      createWindow(!isHiddenLaunch || pendingShow)
      pendingShow = false
      logger.info('应用初始化完成')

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
      const name = decodeURIComponent(url.pathname).replace(/^\/+/, '')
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

function trayIcon(alert: boolean): string {
  // macOS 的 nativeImage 不支持 PNG 压缩条目的 ICO，改用 PNG 图标
  if (process.platform === 'darwin') {
    return assetPath(join('icons', alert ? 'icon-alert-32.png' : 'icon-32.png'))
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
  tray.on('click', () => toggleMainWindow())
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

function regExe(): string {
  return join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe')
}

function decodeRegOutput(buffer: Buffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer)
  } catch {
    try {
      // 中文 Windows 下 reg.exe 管道输出是 GBK
      return new TextDecoder('gbk').decode(buffer)
    } catch {
      return buffer.toString('utf8')
    }
  }
}

function regQueryValue(key: string, name: string): string | null {
  try {
    const output = decodeRegOutput(
      execFileSync(regExe(), ['query', key, '/v', name], {
        encoding: 'buffer',
        windowsHide: true
      })
    )
    const line = output
      .split(/\r?\n/)
      .map((item) => item.trim())
      .find((item) => item.startsWith(name) && item.includes('REG_SZ'))
    if (!line) return null
    const index = line.indexOf('REG_SZ')
    return line.slice(index + 'REG_SZ'.length).trim()
  } catch {
    return null
  }
}

function startupIsDisabled(): boolean {
  try {
    const output = execFileSync(regExe(), ['query', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME], {
      encoding: 'utf8',
      windowsHide: true
    })
    const match = output.match(/REG_BINARY\s+([0-9A-Fa-f ]+)/)
    if (!match) return false
    const firstByte = Number.parseInt(match[1].trim().split(/\s+/)[0], 16)
    // Windows「启动应用」里禁用后写 03 开头；02 表示启用
    return firstByte === 0x03
  } catch {
    return false
  }
}

function parseLoginCommand(value: string): { path: string; quoted: boolean } {
  const trimmed = value.trim()
  if (trimmed.startsWith('"')) {
    const end = trimmed.indexOf('"', 1)
    if (end > 0) return { path: trimmed.slice(1, end), quoted: true }
  }
  const exeMatch = trimmed.match(/^(.*?\.exe)(?:\s|$)/i)
  if (exeMatch) return { path: exeMatch[1], quoted: false }
  const space = trimmed.indexOf(' ')
  return { path: space === -1 ? trimmed : trimmed.slice(0, space), quoted: false }
}

function readLoginItem(): { exists: boolean; enabled: boolean; path: string; quoted: boolean } {
  if (!app.isPackaged) return { exists: false, enabled: false, path: '', quoted: false }
  const value = regQueryValue(RUN_KEY, LOGIN_ITEM_NAME)
  if (!value) return { exists: false, enabled: false, path: '', quoted: false }
  const parsed = parseLoginCommand(value)
  return { exists: true, enabled: !startupIsDisabled(), path: parsed.path, quoted: parsed.quoted }
}

function writeLoginItem(): void {
  // 手工写注册表是为了给路径加引号：Electron 自带 API 在路径含空格时不会加引号
  const command = `"${process.execPath}" ${HIDDEN_ARG}`
  execFileSync(
    regExe(),
    ['add', RUN_KEY, '/v', LOGIN_ITEM_NAME, '/t', 'REG_SZ', '/d', command, '/f'],
    { windowsHide: true }
  )
  try {
    execFileSync(regExe(), ['delete', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME, '/f'], {
      windowsHide: true
    })
  } catch {
    // 没有禁用记录时删除会失败，属于正常情况
  }
}

function removeLoginItem(): void {
  try {
    execFileSync(regExe(), ['delete', RUN_KEY, '/v', LOGIN_ITEM_NAME, '/f'], { windowsHide: true })
  } catch {
    // 本来就不存在
  }
  try {
    execFileSync(regExe(), ['delete', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME, '/f'], {
      windowsHide: true
    })
  } catch {
    // 本来就不存在
  }
}

function applyAutoLaunch(enabled: boolean): boolean {
  if (!app.isPackaged || isTestUserData) return false
  try {
    if (enabled) writeLoginItem()
    else removeLoginItem()
    const item = readLoginItem()
    const samePath =
      item.exists &&
      normalize(item.path).toLowerCase() === normalize(process.execPath).toLowerCase()
    const ok = enabled ? samePath && item.enabled : !item.exists
    autoLaunchEnabled = ok ? enabled : !enabled
    refreshTrayMenu(true)
    return autoLaunchEnabled
  } catch (error) {
    logger.error('更新开机自启失败', error)
    return autoLaunchEnabled
  }
}

function syncAutoLaunchFromData(): void {
  if (!app.isPackaged || isTestUserData) {
    autoLaunchEnabled = false
    refreshTrayMenu(true)
    return
  }
  const desired = latestData?.settings.autoLaunch ?? false
  const item = readLoginItem()
  const samePath =
    item.exists &&
    normalize(item.path).toLowerCase() === normalize(process.execPath).toLowerCase()

  // 路径缺失、安装位置变化、被系统禁用、或旧版写入的含空格路径没有引号，都重新写入
  const needsQuoteFix = item.exists && !item.quoted && item.path.includes(' ')
  if (desired && (!samePath || !item.enabled || needsQuoteFix)) {
    applyAutoLaunch(true)
    return
  }
  if (!desired && item.exists) {
    applyAutoLaunch(false)
    return
  }
  autoLaunchEnabled = desired
  refreshTrayMenu(true)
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

function createWindow(showOnReady: boolean): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (showOnReady) showMainWindow()
    return
  }

  mainWindow = new BrowserWindow({
    width: 1360,
    height: 900,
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

  mainWindow.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    mainWindow?.hide()
    if (!hideHintShown) {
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
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    if (showOnReady) mainWindow?.show()
  })
}

function registerIpc(): void {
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
    return data
  })

  ipcMain.handle('data:save', async (_event, data: AppData) => {
    try {
      const saved = await writeData(data)
      applyData(data)
      return saved
    } catch (error) {
      logger.error('保存数据失败', error)
      return false
    }
  })

  ipcMain.handle('work:save-image', (_event, dataUrl: string) => saveWorkImageFile(dataUrl))
  ipcMain.handle('child:save-photo', (_event, dataUrl: string) => saveChildPhotoFile(dataUrl))
  ipcMain.handle('work:delete-image', (_event, relativePath: string) =>
    deleteWorkImageFile(relativePath)
  )
  ipcMain.handle('work:clear-images', async () => {
    try {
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

  ipcMain.on('app:quit', () => quitApp())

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

  ipcMain.on('display:enter', () => {
    if (!mainWindow) return
    if (displayBlockerId === null) {
      displayBlockerId = powerSaveBlocker.start('prevent-display-sleep')
    }
    if (mainWindow.isMinimized()) mainWindow.restore()
    if (!mainWindow.isVisible()) mainWindow.show()
    if (!isDemoCapture) {
      mainWindow.setFullScreen(true)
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
    mainWindow.setFullScreen(false)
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

  ipcMain.handle('weather:fetch', async (_event, city: string) => {
    try {
      const res = await net.fetch(
        `https://wttr.in/${encodeURIComponent(city)}?format=j1`
      )
      if (!res.ok) {
        logger.warn('天气服务请求失败', `HTTP ${res.status}`)
        return { ok: false, error: `天气服务返回 ${res.status}` }
      }
      const json = (await res.json()) as {
        current_condition: Array<{
          temp_C: string
          weatherDesc: Array<{ value: string }>
          windspeedKmph: string
          humidity: string
          weatherIconUrl: Array<{ value: string }>
        }>
        weather: Array<{ maxtempC: string; mintempC: string }>
      }
      const cur = json.current_condition?.[0]
      if (!cur) {
        logger.warn('天气数据解析失败')
        return { ok: false, error: '天气数据解析失败' }
      }
      return {
        ok: true,
        city,
        tempC: Number(cur.temp_C),
        condition: cur.weatherDesc?.[0]?.value ?? '',
        iconUrl: cur.weatherIconUrl?.[0]?.value ?? '',
        windKph: Number(cur.windspeedKmph),
        humidity: Number(cur.humidity),
        forecastC: json.weather?.slice(0, 3).map((d) => Number(d.maxtempC))
      }
    } catch (error) {
      logger.warn('天气查询失败', error)
      return {
        ok: false,
        error: error instanceof Error ? error.message : '天气查询失败'
      }
    }
  })
}
