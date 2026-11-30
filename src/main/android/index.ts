import { spawn } from 'node:child_process'
import { ipcMain } from 'electron'
import { ensureAdb, ensureMobileApk } from '../artifacts'
import {
  connect,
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
  manufacturer: string
  androidVersion: string
  isUsb: boolean
  /** 该手机当前可用的 USB 通道 serial（没插线为 null） */
  usbSerial: string | null
  /** 该手机当前可用的无线通道 serial（没开无线调试为 null） */
  wirelessSerial: string | null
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

interface AdbDeviceProps {
  model: string
  manufacturer: string
  androidVersion: string
  hardwareSerial: string
}

/** 一次 shell getprop 读全量属性（比逐条 getprop 少 3 次 adb 往返） */
async function readProps(adb: string, serial: string): Promise<AdbDeviceProps> {
  const result = await runShell(adb, ['-s', serial, 'shell', 'getprop'], 10_000)
  const props = new Map<string, string>()
  for (const line of result.stdout.split(/\r?\n/)) {
    const match = /^\[([^\]]+)\]:\s*\[(.*)\]$/.exec(line.trim())
    if (match) props.set(match[1], match[2].trim())
  }
  return {
    model: props.get('ro.product.model') ?? '',
    manufacturer: props.get('ro.product.manufacturer') ?? '',
    androidVersion: props.get('ro.build.version.release') ?? '',
    hardwareSerial: props.get('ro.serialno') || props.get('ro.boot.serialno') || ''
  }
}

interface DeviceGroup {
  usbSerial: string | null
  wirelessSerial: string | null
  model: string
  manufacturer: string
  androidVersion: string
}

async function list(): Promise<{ adb: boolean; devices: AdbMobileDevice[] }> {
  if (!resolveAdbPath()) return { adb: false, devices: [] }
  await ensureAdbServer()
  const adb = resolveAdbPath()
  if (!adb) return { adb: false, devices: [] }
  const rawDevices = await listDevices().catch(() => [])

  // 同一台手机可能同时以 USB serial 和「IP:端口」两条记录出现，用硬件序列号归并成一条
  const groups = new Map<string, DeviceGroup>()
  for (const device of rawDevices) {
    if (device.state !== 'device') continue
    let props: AdbDeviceProps = {
      model: device.model ?? '',
      manufacturer: '',
      androidVersion: '',
      hardwareSerial: ''
    }
    try {
      props = await readProps(adb, device.serial)
    } catch {
      // 读属性失败不影响设备在线，用 adb devices 里的信息兜底
    }
    const usb = isUsbSerial(device.serial)
    const key = (props.hardwareSerial || device.serial).toLowerCase()
    const group = groups.get(key)
    if (!group) {
      groups.set(key, {
        usbSerial: usb ? device.serial : null,
        wirelessSerial: usb ? null : device.serial,
        model: props.model || device.model || '',
        manufacturer: props.manufacturer,
        androidVersion: props.androidVersion
      })
      continue
    }
    if (usb) {
      group.usbSerial = group.usbSerial ?? device.serial
    } else {
      group.wirelessSerial = group.wirelessSerial ?? device.serial
    }
    if (!group.model) group.model = props.model || device.model || ''
    if (!group.manufacturer) group.manufacturer = props.manufacturer
    if (!group.androidVersion) group.androidVersion = props.androidVersion
  }

  const devices: AdbMobileDevice[] = []
  for (const group of groups.values()) {
    // 优先用无线通道：IP 固定、拔线也能装
    const serial = group.wirelessSerial ?? group.usbSerial
    if (!serial) continue
    const installed = await installedVersion(serial, MOBILE_PACKAGE).catch(() => '')
    devices.push({
      serial,
      host: hostOfSerial(serial),
      state: 'device',
      model: group.model,
      manufacturer: group.manufacturer,
      androidVersion: group.androidVersion,
      isUsb: isUsbSerial(serial),
      usbSerial: group.usbSerial,
      wirelessSerial: group.wirelessSerial,
      installedVersion: installed || null,
      hasApp: Boolean(installed)
    })
  }
  return { adb: true, devices }
}

async function connectWireless(
  usbSerial: string
): Promise<{ ok: boolean; serial?: string; error?: string }> {
  await ensureAdb()
  const adb = resolveAdbPath()
  if (!adb) {
    return { ok: false, error: 'adb 下载失败，请检查网络后重试，或运行 npm run fetch:adb' }
  }
  await ensureAdbServer()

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
  await ensureAdb()
  const adb = resolveAdbPath()
  if (!adb) {
    return { ok: false, error: 'adb 下载失败，请检查网络后重试，或运行 npm run fetch:adb' }
  }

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
  await ensureAdb()
  const adb = resolveAdbPath()
  if (!adb) {
    return { ok: false, error: 'adb 下载失败，请检查网络后重试，或运行 npm run fetch:adb' }
  }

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

async function install(
  serial: string
): Promise<{ ok: boolean; installedVersion?: string; error?: string; hint?: string }> {
  await ensureAdb()
  const ensured = await ensureMobileApk()
  if (!ensured.ok || !ensured.path) {
    return { ok: false, error: ensured.error ?? '手机安装包不可用，请稍后重试' }
  }
  const result = await installApk(serial, ensured.path)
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
