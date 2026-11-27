import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { ipcMain } from 'electron'
import {
  connect,
  deviceProps,
  ensureAdbServer,
  installedVersion,
  installApk,
  listDevices,
  resolveAdbPath
} from '../tvsetup/adb'

const MOBILE_PACKAGE = 'com.growbuddy.app'
const ADB_PORT = 5555

interface AdbMobileDevice {
  serial: string
  host: string | null
  state: string
  model: string
  androidVersion: string
  isUsb: boolean
  installedVersion: string | null
  hasApp: boolean
}

function isUsbSerial(serial: string): boolean {
  return !serial.includes(':')
}

function hostOfSerial(serial: string): string | null {
  const match = /^(\d+\.\d+\.\d+\.\d+)(?::(\d+))?$/.exec(serial.trim())
  return match ? match[1] : null
}

function runShell(
  adbPath: string,
  args: string[],
  timeoutMs = 8_000
): Promise<{ stdout: string; stderr: string; code: number }> {
  return new Promise((resolve) => {
    const proc = spawn(adbPath, args, { windowsHide: true })
    let stdout = ''
    let stderr = ''
    let settled = false
    const finish = (code: number) => {
      if (settled) return
      settled = true
      resolve({ stdout, stderr, code })
    }
    proc.stdout?.on('data', (chunk) => (stdout += chunk.toString()))
    proc.stderr?.on('data', (chunk) => (stderr += chunk.toString()))
    proc.once('close', (code) => finish(code ?? 0))
    proc.once('error', () => finish(1))
    const timer = setTimeout(() => {
      proc.kill()
      finish(1)
    }, timeoutMs)
    proc.once('close', () => clearTimeout(timer))
  })
}

async function list(): Promise<{ adb: boolean; devices: AdbMobileDevice[] }> {
  await ensureAdbServer()
  const adb = resolveAdbPath()
  if (!adb) return { adb: false, devices: [] }
  const rawDevices = await listDevices().catch(() => [])
  const enriched: AdbMobileDevice[] = []
  for (const device of rawDevices) {
    if (device.state !== 'device') continue
    let model = device.model
    let androidVersion = ''
    try {
      const props = await deviceProps(device.serial)
      model = props.model || model
      androidVersion = props.androidVersion
    } catch {
      // 忽略读属性失败，adb 已经知道设备在线就够了
    }
    const installed = await installedVersion(device.serial, MOBILE_PACKAGE).catch(() => '')
    enriched.push({
      serial: device.serial,
      host: hostOfSerial(device.serial),
      state: device.state,
      model,
      androidVersion,
      isUsb: isUsbSerial(device.serial),
      installedVersion: installed || null,
      hasApp: Boolean(installed)
    })
  }
  return { adb: true, devices: enriched }
}

async function connectWireless(
  usbSerial: string
): Promise<{ ok: boolean; serial?: string; error?: string }> {
  await ensureAdbServer()
  const adb = resolveAdbPath()
  if (!adb) return { ok: false, error: '没有找到 adb，请运行 npm run fetch:adb 或安装 Android SDK' }

  await runShell(adb, ['-s', usbSerial, 'tcpip', String(ADB_PORT)], 10_000)

  // 读 Wi-Fi IP：先试 wlan0，再 fallback 到所有接口
  let ip = null
  const wlan = await runShell(adb, ['-s', usbSerial, 'shell', 'ip', '-4', 'addr', 'show', 'wlan0'])
  const wlanMatch = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(wlan.stdout || '')
  if (wlanMatch) ip = wlanMatch[1]
  if (!ip) {
    const all = await runShell(adb, ['-s', usbSerial, 'shell', 'ip', '-4', 'addr'])
    const allMatch = /inet\s+(\d+\.\d+\.\d+\.\d+)/.exec(all.stdout || '')
    ip = allMatch?.[1] ?? null
  }
  if (!ip) {
    return { ok: false, error: '读不到手机 IP，请确认手机已连 Wi-Fi，然后手动用 USB 开启无线调试' }
  }

  await new Promise((resolve) => setTimeout(resolve, 600))
  const connectResult = await connect(ip, ADB_PORT)
  if (!connectResult.ok) {
    return {
      ok: false,
      error: connectResult.error || `无法连接 ${ip}:${ADB_PORT}，请在手机上点「允许 USB 调试」`
    }
  }
  return { ok: true, serial: `${ip}:${ADB_PORT}` }
}

/** 手动输入「IP:端口」连接无线调试（端口在手机「无线调试」页面查看） */
async function connectAddress(
  input: string
): Promise<{ ok: boolean; serial?: string; error?: string }> {
  const text = String(input ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(text)
  if (!match) {
    return { ok: false, error: '请按「手机IP:端口」填写，例如 192.168.31.214:42451' }
  }
  const port = match[2] ? Number(match[2]) : ADB_PORT
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    return { ok: false, error: '端口不正确，应为 1~65535' }
  }
  await ensureAdbServer()
  const adb = resolveAdbPath()
  if (!adb) return { ok: false, error: '没有找到 adb，请运行 npm run fetch:adb 或安装 Android SDK' }

  const serial = `${match[1]}:${port}`
  const result = await connect(match[1], port)
  if (!result.ok) {
    const raw = (result.error ?? '').toLowerCase()
    if (raw.includes('failed to connect') || raw.includes('cannot connect')) {
      return {
        ok: false,
        error: `连不上 ${serial}：请确认手机「无线调试」页面还开着，并填写该页面「IP 地址和端口」显示的数字（不是配对弹窗里的端口）。新手机需要先配对。`
      }
    }
    if (raw.includes('unauthorized') || raw.includes('authenticate')) {
      return { ok: false, error: '这台电脑还没被手机授权，请在手机上点「允许」；新手机请先用配对码配对。' }
    }
    return { ok: false, error: result.error || `无法连接 ${serial}` }
  }

  // adb connect 对任意开放端口都会报成功，必须确认设备真的处于 device 状态
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const devices = await listDevices().catch(() => [])
    const hit = devices.find((device) => device.serial === serial)
    if (hit?.state === 'device') return { ok: true, serial }
    if (hit?.state === 'unauthorized') {
      return { ok: false, error: '手机还没允许调试，请在手机上点「允许」后重试' }
    }
    await new Promise((resolve) => setTimeout(resolve, 700))
  }
  return {
    ok: false,
    error: `已连接 ${serial}，但手机没有响应。请确认无线调试页面显示的端口没有变化`
  }
}

/**
 * 新手机先配对：填写「无线调试 → 使用配对码配对设备」弹窗里的端口和 6 位码。
 * 配对成功后 Android 11+ 通常会自动建立无线连接，这里顺便等它出现。
 */
async function pairAddress(
  input: string,
  code: string
): Promise<{ ok: boolean; serial?: string; error?: string }> {
  const text = String(input ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?::(\d{1,5}))?$/.exec(text)
  if (!match) {
    return { ok: false, error: '请填写配对弹窗里的「IP:端口」，例如 192.168.31.180:37123' }
  }
  const port = match[2] ? Number(match[2]) : ADB_PORT
  const pairCode = String(code ?? '').trim()
  if (!/^\d{6}$/.test(pairCode)) {
    return { ok: false, error: '配对码是手机弹窗里的 6 位数字' }
  }
  await ensureAdbServer()
  const adb = resolveAdbPath()
  if (!adb) return { ok: false, error: '没有找到 adb，请运行 npm run fetch:adb 或安装 Android SDK' }

  const before = new Set((await listDevices().catch(() => [])).map((device) => device.serial))
  const result = await runShell(adb, ['pair', `${match[1]}:${port}`, pairCode], 30_000)
  const output = `${result.stdout}\n${result.stderr}`.trim()
  if (!/successfully paired/i.test(output)) {
    return {
      ok: false,
      error: output
        ? `配对失败：${output}`
        : '配对失败，请确认配对端口和配对码来自同一个弹窗，且弹窗没有关闭'
    }
  }

  for (let attempt = 0; attempt < 12; attempt += 1) {
    const devices = await listDevices().catch(() => [])
    const fresh = devices.find(
      (device) =>
        !before.has(device.serial) && device.state === 'device' && !isUsbSerial(device.serial)
    )
    if (fresh) return { ok: true, serial: fresh.serial }
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }
  return { ok: true }
}

function findApkPath(): string | null {
  const resourcesRoot = (process as unknown as { resourcesPath?: string }).resourcesPath
  const candidates = [
    ...(resourcesRoot ? [join(resourcesRoot, 'mobile', 'GrowBuddyMobile.apk')] : []),
    join(process.cwd(), 'resources', 'mobile', 'GrowBuddyMobile.apk'),
    join(process.cwd(), 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk')
  ]
  return candidates.find((path) => existsSync(path)) ?? null
}

async function install(
  serial: string
): Promise<{ ok: boolean; installedVersion?: string; error?: string; hint?: string }> {
  const apkPath = findApkPath()
  if (!apkPath) {
    return {
      ok: false,
      error: '没有找到手机安装包；请先运行 npm run android:apk 或 npm run android:install:wireless'
    }
  }
  const result = await installApk(serial, apkPath)
  if (!result.ok) {
    const code = result.code ?? ''
    const phoneHint =
      code === 'INSTALL_FAILED_USER_RESTRICTED'
        ? '手机系统拦截了安装：请在「开发者选项」打开「USB 安装」（小米/红米可能还要求登录小米账号并插入 SIM 卡），并打开「USB 调试（安全设置）」，保持屏幕解锁后再点一次安装'
        : code === 'INSTALL_FAILED_INSUFFICIENT_STORAGE'
          ? '手机存储空间不足，请清理后再安装'
          : code === 'INSTALL_FAILED_UPDATE_INCOMPATIBLE'
            ? '手机上已有签名不同的同包名应用，请先在手机上卸载旧版再安装'
            : ''
    return { ok: false, error: phoneHint || result.hint, hint: result.hint }
  }
  const adb = resolveAdbPath()
  if (adb) {
    await runShell(
      adb,
      ['-s', serial, 'shell', 'am', 'start', '-n', `${MOBILE_PACKAGE}/.MainActivity`],
      15_000
    )
  }
  const version = await installedVersion(serial, MOBILE_PACKAGE).catch(() => '')
  return { ok: true, installedVersion: version || undefined }
}

let registered = false

export function registerMobileAdbIpc(): void {
  if (registered) return
  registered = true
  ipcMain.handle('android:list-devices', () => list())
  ipcMain.handle('android:connect-wireless', (_event, serial: string) => connectWireless(serial))
  ipcMain.handle('android:connect-address', (_event, address: string) => connectAddress(address))
  ipcMain.handle('android:pair-address', (_event, address: string, code: string) =>
    pairAddress(address, code)
  )
  ipcMain.handle('android:install-apk', (_event, serial: string) => install(serial))
}

export const MOBILE_PACKAGE_NAME = MOBILE_PACKAGE
export const MOBILE_APK_CANDIDATES = findApkPath()
