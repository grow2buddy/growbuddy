import { app, BrowserWindow, ipcMain, shell } from 'electron'
import { spawn, execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { appendFileSync } from 'node:fs'
import { rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppUpdateState } from '../../shared/types'
import { downloadToFile } from '../artifacts/download'
import { getLatestRelease, RELEASES_PAGE } from '../artifacts/gitee'
import log, { getLogsDir } from '../logger'
import { selectDesktopUpdate, type DesktopUpdateSelection } from './policy'

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const STARTUP_DELAY_MS = 5 * 1000
/** 等待主进程及其 Electron 子进程退出的最长时间（毫秒） */
const QUIT_WAIT_MS = 15_000
/** 主进程退出后，留给系统释放安装目录文件句柄的时间（毫秒） */
const HANDLE_RELEASE_MS = 1_500
const logger = log.scope('update')

interface UpdateTask {
  selection: DesktopUpdateSelection
  filePath: string
}

const supported =
  app.isPackaged &&
  !process.env.BKHZD_USER_DATA &&
  (process.platform === 'win32' || process.platform === 'darwin')

let state: AppUpdateState = {
  status: 'idle',
  supported,
  currentVersion: app.getVersion(),
  downloadedBytes: 0,
  totalBytes: null,
  source: 'gitee',
  releaseUrl: RELEASES_PAGE
}
let task: UpdateTask | null = null
let checkTask: Promise<AppUpdateState> | null = null
let downloadTask: Promise<AppUpdateState> | null = null
let installing = false
let startupTimer: NodeJS.Timeout | null = null
let intervalTimer: NodeJS.Timeout | null = null
let registered = false

function snapshot(): AppUpdateState {
  return { ...state }
}

function updateState(patch: Partial<AppUpdateState>): AppUpdateState {
  state = { ...state, ...patch }
  const next = snapshot()
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send('app-update:state', next)
    }
  }
  applyTaskbarProgress(next)
  return next
}

/** 下载更新时在任务栏显示进度：窗口最小化也知道更新在走 */
function applyTaskbarProgress(next: AppUpdateState): void {
  const downloading = next.status === 'downloading' && Boolean(next.totalBytes)
  const ratio = downloading ? Math.min(1, Math.max(0, next.downloadedBytes / (next.totalBytes || 1))) : -1
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue
    try {
      win.setProgressBar(downloading ? Math.max(0.02, ratio) : -1)
    } catch {
      // 任务栏进度只是锦上添花，失败不影响更新
    }
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

function publicError(error: unknown): string {
  return errorMessage(error).split(app.getPath('userData')).join('[用户数据目录]')
}

function unsupportedState(): AppUpdateState {
  return updateState({ status: 'error', error: '当前环境不支持自动更新，请使用正式安装版' })
}

async function fileMatches(filePath: string, expected: { size: number; sha256: string }): Promise<boolean> {
  try {
    const info = await stat(filePath)
    if (!info.isFile() || info.size !== expected.size) return false
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    for await (const chunk of stream) hash.update(chunk as Buffer)
    return hash.digest('hex') === expected.sha256.toLowerCase()
  } catch {
    return false
  }
}

async function runCheck(manual: boolean): Promise<AppUpdateState> {
  if (!supported) return unsupportedState()
  updateState({ status: 'checking', error: undefined })
  try {
    const release = await getLatestRelease({ force: manual })
    const selection = selectDesktopUpdate(release, app.getVersion())
    if (!selection) {
      task = null
      return updateState({
        status: 'idle',
        latestVersion: undefined,
        notes: undefined,
        downloadedBytes: 0,
        totalBytes: null,
        lastCheckedAt: Date.now(),
        error: undefined
      })
    }
    task = {
      selection,
      filePath: join(app.getPath('userData'), 'updates', selection.version, selection.installer.file)
    }
    const next = updateState({
      status: 'available',
      latestVersion: selection.version,
      notes: selection.notes,
      downloadedBytes: 0,
      totalBytes: selection.installer.size,
      lastCheckedAt: Date.now(),
      error: undefined
    })
    void downloadUpdate()
    return next
  } catch (error) {
    logger.warn('检查应用更新失败', error)
    return updateState({
      status: 'error',
      lastCheckedAt: Date.now(),
      error: `检查更新失败：${errorMessage(error)}`
    })
  }
}

/** 手动检查绕过短期缓存；自动与手动检查共享同一个任务。 */
export function checkForUpdates(manual = false): Promise<AppUpdateState> {
  if (!supported) return Promise.resolve(unsupportedState())
  if (installing || downloadTask) return Promise.resolve(snapshot())
  if (!checkTask) {
    checkTask = runCheck(manual).finally(() => {
      checkTask = null
    })
  }
  return checkTask
}

async function runDownload(): Promise<AppUpdateState> {
  const current = task
  if (!current) return updateState({ status: 'error', error: '请先检查更新' })
  const { selection, filePath } = current
  updateState({
    status: 'downloading',
    latestVersion: selection.version,
    notes: selection.notes,
    downloadedBytes: 0,
    totalBytes: selection.installer.size,
    error: undefined
  })
  try {
    if (await fileMatches(filePath, selection.installer)) {
      logger.info(`复用已校验的应用安装包：${selection.version}`)
      return updateState({
        status: 'ready',
        downloadedBytes: selection.installer.size,
        totalBytes: selection.installer.size
      })
    }
    await downloadToFile(selection.url, filePath, {
      expectedSha256: selection.installer.sha256,
      expectedSize: selection.installer.size,
      onProgress: ({ received, total }) => {
        if (task !== current) return
        updateState({ downloadedBytes: received, totalBytes: total ?? selection.installer.size })
      }
    })
    logger.info(`应用安装包下载并校验完成：${selection.version}`)
    return updateState({
      status: 'ready',
      downloadedBytes: selection.installer.size,
      totalBytes: selection.installer.size
    })
  } catch (error) {
    logger.warn('下载应用更新失败', error)
    return updateState({ status: 'error', error: `下载更新失败：${publicError(error)}` })
  }
}

/** 下载与重试共用任务；已有缓存也必须重新校验后才能复用。 */
export function downloadUpdate(): Promise<AppUpdateState> {
  if (!supported) return Promise.resolve(unsupportedState())
  if (installing) return Promise.resolve(snapshot())
  if (!downloadTask) {
    downloadTask = runDownload().finally(() => {
      downloadTask = null
    })
  }
  return downloadTask
}

const WINDOWS_UPDATE_SCRIPT = String.raw`
$ErrorActionPreference = 'Continue'
$targetPid = [int]$env:GROWBUDDY_UPDATE_PID
$installer = $env:GROWBUDDY_UPDATE_INSTALLER
$executable = $env:GROWBUDDY_UPDATE_EXECUTABLE
$logFile = $env:GROWBUDDY_UPDATE_LOG
$productExe = 'GrowBuddy.exe'
function Write-UpdateLog([string]$message) {
  try {
    Add-Content -LiteralPath $logFile -Value ("[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message) -Encoding UTF8
  } catch {}
}
function Stop-RemainingApp() {
  # 主进程退出后，崩溃收集 / GPU / 网络 / 渲染等 Electron 子进程可能残留并占用安装目录句柄，
  # 静默安装器在文件被占用时会写不进去，因此这里按映像名强制结束所有残留实例。
  try {
    Get-Process -Name 'GrowBuddy' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
  } catch {}
}
try {
  Write-UpdateLog "更新脚本启动：PID=$targetPid 安装包=$installer"
  Stop-RemainingApp
  if ($targetPid -gt 0) {
    Wait-Process -Id $targetPid -Timeout 10 -ErrorAction SilentlyContinue
  }
  Stop-RemainingApp
  Start-Sleep -Milliseconds 1500
  Write-UpdateLog "开始执行已校验的 NSIS 安装包（静默）"
  $process = Start-Process -FilePath $installer -ArgumentList '/S' -Wait -PassThru
  $code = if ($null -ne $process) { $process.ExitCode } else { -1 }
  Write-UpdateLog ("安装器退出码：{0}" -f $code)
  if ($code -ne 0) { throw "安装器退出码：$code" }
  Start-Sleep -Milliseconds 500
  Start-Process -FilePath $executable
  Write-UpdateLog "安装完成，已启动新版本"
} catch {
  Write-UpdateLog ("更新失败：" + $_.Exception.Message)
  try {
    Start-Process -FilePath $executable
    Write-UpdateLog "已尝试重新打开旧版本"
  } catch {
    Write-UpdateLog ("重新打开旧版本失败：" + $_.Exception.Message)
  }
}
`

function updateLogPath(): string {
  return join(getLogsDir(), 'update.log')
}

/** 在派生安装脚本前，先落一条启动记录，便于事后确认脚本是否被拉起。 */
function recordUpdateStart(installer: string): void {
  try {
    appendFileSync(
      updateLogPath(),
      `[${new Date().toISOString()}] 准备安装更新：${installer}\r\n`,
      'utf8'
    )
  } catch (error) {
    logger.warn('写入更新启动记录失败', errorMessage(error))
  }
}

/** 安装前主动结束本机所有 GrowBuddy 实例（含 Electron 子进程），释放安装目录句柄。 */
function killAllAppInstances(): void {
  try {
    execFileSync('taskkill', ['/F', '/IM', 'GrowBuddy.exe'], { stdio: 'ignore', windowsHide: true })
  } catch {
    // 没有残留进程时 taskkill 会报错，属正常
  }
}

async function installWindows(filePath: string): Promise<void> {
  recordUpdateStart(filePath)
  await new Promise<void>((resolve, reject) => {
    let spawned = false
    const child = spawn(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', WINDOWS_UPDATE_SCRIPT],
      {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
        env: {
          ...process.env,
          GROWBUDDY_UPDATE_PID: String(process.pid),
          GROWBUDDY_UPDATE_INSTALLER: filePath,
          GROWBUDDY_UPDATE_EXECUTABLE: process.execPath,
          GROWBUDDY_UPDATE_LOG: updateLogPath()
        }
      }
    )
    child.once('error', reject)
    child.once('spawn', () => {
      spawned = true
      child.unref()
      resolve()
    })
    // 派生失败且没走到 spawn 时，避免 Promise 永久挂起
    setTimeout(() => {
      if (!spawned) resolve()
    }, 2000)
  })
}

/** 只安装主进程当前已选择并再次校验通过的任务，不接收渲染进程路径。 */
export async function installUpdate(): Promise<AppUpdateState> {
  if (!supported) return unsupportedState()
  if (installing) return snapshot()
  const current = task
  if (!current) return updateState({ status: 'error', error: '没有可安装的更新，请先检查更新' })
  installing = true
  updateState({ status: 'installing', error: undefined })
  try {
    if (!(await fileMatches(current.filePath, current.selection.installer))) {
      await rm(current.filePath, { force: true })
      installing = false
      return updateState({
        status: 'available',
        downloadedBytes: 0,
        error: '安装包校验失败，请重新下载'
      })
    }
    if (process.platform === 'win32') {
      // 派生静默安装脚本；脚本会在主进程退出后结束残留子进程、跑安装器并回拉新版本。
      await installWindows(current.filePath)
      // 主进程先退出，给安装脚本留出来操作安装目录的窗口。
      // 若静默安装被安全软件拦截，脚本自身会尝试回拉旧版本；用户下次点更新时可走兜底。
      killAllAppInstances()
    } else {
      const result = await shell.openPath(current.filePath)
      if (result) throw new Error(result)
    }
    app.quit()
    return snapshot()
  } catch (error) {
    installing = false
    logger.error('启动应用安装失败', error)
    return updateState({
      status: 'ready',
      error: `无法启动安装：${publicError(error)}。可尝试退出托盘后重新打开，或手动运行已下载的安装包。`
    })
  }
}

/** 兜底：静默安装未能自动完成时，直接打开已校验的安装包，由用户在可见界面确认安装。 */
export async function openInstallerManually(): Promise<AppUpdateState> {
  const current = task
  if (!current) return updateState({ status: 'error', error: '没有可安装的更新' })
  const result = await shell.openPath(current.filePath)
  if (result) {
    return updateState({ status: 'error', error: `打开安装包失败：${result}` })
  }
  return snapshot()
}

export function getAppUpdateState(): AppUpdateState {
  return snapshot()
}

export function startAppUpdateSchedule(): void {
  if (!supported || startupTimer || intervalTimer) return
  startupTimer = setTimeout(() => {
    startupTimer = null
    void checkForUpdates(false)
    intervalTimer = setInterval(() => void checkForUpdates(false), CHECK_INTERVAL_MS)
    intervalTimer.unref?.()
  }, STARTUP_DELAY_MS)
  startupTimer.unref?.()
}

export function stopAppUpdateSchedule(): void {
  if (startupTimer) clearTimeout(startupTimer)
  if (intervalTimer) clearInterval(intervalTimer)
  startupTimer = null
  intervalTimer = null
}

export function registerAppUpdateIpc(): void {
  if (registered) return
  registered = true
  ipcMain.handle('app-update:get-state', () => getAppUpdateState())
  ipcMain.handle('app-update:check', () => checkForUpdates(true))
  ipcMain.handle('app-update:download', () => downloadUpdate())
  ipcMain.handle('app-update:install', () => installUpdate())
  ipcMain.handle('app-update:open-installer', () => openInstallerManually())
  ipcMain.handle('app-update:open-release-page', async () => {
    await shell.openExternal(RELEASES_PAGE)
  })
}
