/**
 * 开机自启（登录项）的跨平台实现。
 *
 * - Windows：写 HKCU 的 Run 键，值带引号，避免安装路径含空格时启动失败；
 * - macOS：走系统登录项（SMAppService），由 Electron 的 setLoginItemSettings 维护；
 * - 其他平台：不支持。
 *
 * 本模块只负责“系统层面”的读写，开关状态与托盘刷新仍由 main/index.ts 负责。
 */
import { app } from 'electron'
import { execFile, execFileSync } from 'node:child_process'
import { normalize, join } from 'node:path'

export const HIDDEN_ARG = '--hidden'
const LOGIN_ITEM_NAME = 'GrowBuddy'
const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const STARTUP_APPROVED_KEY =
  'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run'

export interface AutoLaunchItem {
  exists: boolean
  enabled: boolean
  path: string
  quoted: boolean
}

const EMPTY_ITEM: AutoLaunchItem = { exists: false, enabled: false, path: '', quoted: false }

/** 当前平台是否有可用的登录项实现 */
export function isAutoLaunchSupported(): boolean {
  return process.platform === 'win32' || process.platform === 'darwin'
}

/** 读取当前系统的登录项状态，失败时按“未设置”处理。 */
export function readAutoLaunchItem(): AutoLaunchItem {
  if (process.platform === 'win32') return readWindowsItem()
  if (process.platform === 'darwin') return readDarwinItem()
  return EMPTY_ITEM
}

/** 写入或移除登录项；返回后应再调用 readAutoLaunchItem 确认结果。 */
export function writeAutoLaunchItem(enabled: boolean): void {
  if (process.platform === 'win32') {
    if (enabled) writeWindowsItem()
    else removeWindowsItem()
    return
  }
  if (process.platform === 'darwin') {
    // macOS 13 起 openAsHidden 已失效（Electron 45 直接移除了该字段），改用 --hidden 参数自行决定是否建窗
    app.setLoginItemSettings({
      openAtLogin: enabled,
      args: [HIDDEN_ARG]
    })
  }
}

/**
 * 异步版的读取/写入：启动路径校验用这个，避免 execFileSync 阻塞主线程。
 * macOS 走的是 Electron 自带 API，本身不开子进程，直接复用同步实现。
 */
export async function readAutoLaunchItemAsync(): Promise<AutoLaunchItem> {
  if (process.platform === 'win32') return readWindowsItemAsync()
  if (process.platform === 'darwin') return readDarwinItem()
  return EMPTY_ITEM
}

export async function writeAutoLaunchItemAsync(enabled: boolean): Promise<void> {
  if (process.platform === 'win32') {
    if (enabled) await writeWindowsItemAsync()
    else await removeWindowsItemAsync()
    return
  }
  writeAutoLaunchItem(enabled)
}

/** 注册的启动路径是否就是当前程序（安装位置变化时需要重写）。 */
export function autoLaunchPathMatches(item: AutoLaunchItem): boolean {
  if (!item.exists) return false
  if (process.platform === 'darwin') return true
  return normalize(item.path).toLowerCase() === normalize(process.execPath).toLowerCase()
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
    return pickRegValue(output, name)
  } catch {
    return null
  }
}

/** 从 reg query 的输出里取出某个值名的内容（REG_SZ） */
function pickRegValue(output: string, name: string): string | null {
  const line = output
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item.startsWith(name) && item.includes('REG_SZ'))
  if (!line) return null
  const index = line.indexOf('REG_SZ')
  return line.slice(index + 'REG_SZ'.length).trim()
}

/**
 * 异步跑一次 reg.exe。
 * 启动时校验登录项要连开 2～4 个 reg.exe，同步调用实测要阻塞主线程 2.6 秒
 * （Electron 45 下尤其明显），所以启动路径统一走异步版本。
 */
function regRunAsync(args: string[]): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(regExe(), args, { windowsHide: true, encoding: 'buffer' }, (error, stdout) => {
      const buffer = Buffer.isBuffer(stdout) ? stdout : Buffer.from(String(stdout ?? ''))
      resolve({ ok: !error, output: decodeRegOutput(buffer) })
    })
  })
}

async function regQueryValueAsync(key: string, name: string): Promise<string | null> {
  const { ok, output } = await regRunAsync(['query', key, '/v', name])
  if (!ok) return null
  return pickRegValue(output, name)
}

function startupIsDisabled(): boolean {
  try {
    const output = execFileSync(regExe(), ['query', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME], {
      encoding: 'utf8',
      windowsHide: true
    })
    return parseStartupDisabled(output)
  } catch {
    return false
  }
}

async function startupIsDisabledAsync(): Promise<boolean> {
  const { ok, output } = await regRunAsync(['query', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME])
  if (!ok) return false
  return parseStartupDisabled(output)
}

function parseStartupDisabled(output: string): boolean {
  const match = output.match(/REG_BINARY\s+([0-9A-Fa-f ]+)/)
  if (!match) return false
  const firstByte = Number.parseInt(match[1].trim().split(/\s+/)[0], 16)
  // Windows「启动应用」里禁用后写 03 开头；02 表示启用
  return firstByte === 0x03
}

export function parseLoginCommand(value: string): { path: string; quoted: boolean } {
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

function readWindowsItem(): AutoLaunchItem {
  if (!app.isPackaged) return EMPTY_ITEM
  const value = regQueryValue(RUN_KEY, LOGIN_ITEM_NAME)
  if (!value) return EMPTY_ITEM
  const parsed = parseLoginCommand(value)
  return { exists: true, enabled: !startupIsDisabled(), path: parsed.path, quoted: parsed.quoted }
}

function writeWindowsItem(): void {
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

function removeWindowsItem(): void {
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

async function readWindowsItemAsync(): Promise<AutoLaunchItem> {
  if (!app.isPackaged) return EMPTY_ITEM
  const value = await regQueryValueAsync(RUN_KEY, LOGIN_ITEM_NAME)
  if (!value) return EMPTY_ITEM
  const parsed = parseLoginCommand(value)
  const disabled = await startupIsDisabledAsync()
  return { exists: true, enabled: !disabled, path: parsed.path, quoted: parsed.quoted }
}

async function writeWindowsItemAsync(): Promise<void> {
  // 与同步版一致：手工写注册表，给路径加引号
  const command = `"${process.execPath}" ${HIDDEN_ARG}`
  await regRunAsync(['add', RUN_KEY, '/v', LOGIN_ITEM_NAME, '/t', 'REG_SZ', '/d', command, '/f'])
  await regRunAsync(['delete', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME, '/f'])
}

async function removeWindowsItemAsync(): Promise<void> {
  await regRunAsync(['delete', RUN_KEY, '/v', LOGIN_ITEM_NAME, '/f'])
  await regRunAsync(['delete', STARTUP_APPROVED_KEY, '/v', LOGIN_ITEM_NAME, '/f'])
}

function readDarwinItem(): AutoLaunchItem {
  if (!app.isPackaged) return EMPTY_ITEM
  try {
    const settings = app.getLoginItemSettings({ args: [HIDDEN_ARG] })
    const status = (settings as { status?: string }).status
    // macOS 13+ 会返回 not-registered / enabled / requires-approval / not-found
    const registered = status ? status !== 'not-registered' && status !== 'not-found' : settings.openAtLogin
    if (!registered) return EMPTY_ITEM
    // requires-approval：已注册但用户还没在「登录项」里确认，算作已启用并提示即可
    return {
      exists: true,
      enabled: settings.openAtLogin || status === 'requires-approval',
      path: process.execPath,
      quoted: true
    }
  } catch {
    return EMPTY_ITEM
  }
}
