import { randomBytes } from 'node:crypto'
import { ipcMain } from 'electron'
import type {
  AppData,
  TvSetupCandidate,
  TvSetupStartInput,
  TvSetupState
} from '../../shared/types'
import log from '../logger'
import { ensureAdb } from '../artifacts'
import { castServerPort, ensureCastServer, localAddressForHost } from '../tvcast'
import { getTvCastFirewallStatus } from '../tvcast/firewall'
import { configureTvLink, tvLinkSnapshot } from '../tvlink'
import {
  adbVersion,
  connect,
  deviceProps,
  hasAdb,
  installApk,
  installedVersion,
  launchTvApp,
  listDevices,
  resolveAdbPath,
  uninstallApk
} from './adb'
import { adbErrorHint, type AdbConnectReason, adbConnectReason, type AdbDeviceInfo } from './adbParse'
import { resolveApkInfo, type TvApkInfo } from './apk'
import { discoverCandidates, probePort } from './scan'

const logger = log.scope('tvsetup')
const CONNECT_TIMEOUT_MS = 30_000
const HELLO_TIMEOUT_MS = 25_000
const POLL_MS = 1500
const GENERIC_HINT = '请重试；如果仍然失败，展开诊断信息查看详细原因'

export interface TvSetupOptions {
  getData: () => AppData | null
  notify: (channel: string, payload: unknown) => void
}

type DiagnoseItem = { label: string; ok: boolean; detail: string }

let options: TvSetupOptions | null = null
let busy = false
let cancelled = false
let registered = false

function initialState(): TvSetupState {
  return {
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
    updatedAt: new Date().toISOString()
  }
}

let state: TvSetupState = initialState()

function emit(next: Partial<TvSetupState>): void {
  state = {
    ...state,
    ...next,
    logs: (next.logs ?? state.logs).slice(-50),
    updatedAt: new Date().toISOString()
  }
  options?.notify('tvsetup:state', state)
}

function addLog(line: string): void {
  const time = new Date()
  const stamp = `${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}:${String(time.getSeconds()).padStart(2, '0')}`
  emit({ logs: [...state.logs, `${stamp} ${line}`] })
  logger.info(line)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function cancelledError(): Error {
  return new Error('已取消连接电视')
}

function throwIfCancelled(): void {
  if (cancelled) throw cancelledError()
}

function validHost(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  return parts.every((part) => {
    const value = Number(part)
    return Number.isInteger(value) && value >= 0 && value <= 255
  })
}

function serialOf(host: string, port: number): string {
  return `${host}:${port}`
}

/** 连接后等待电视允许调试；unauthorized 时把提示同步给向导 */
async function waitForDevice(
  host: string,
  port: number
): Promise<AdbDeviceInfo> {
  const serial = serialOf(host, port)
  const deadline = Date.now() + CONNECT_TIMEOUT_MS
  let lastState = ''
  while (Date.now() < deadline) {
    throwIfCancelled()
    const devices = await listDevices()
    const target =
      devices.find((device) => device.serial === serial) ??
      devices.find((device) => device.serial.startsWith(`${host}:`))
    if (target?.state === 'device') {
      emit({ phase: 'connected', hint: '' })
      addLog(`电视已允许调试：${target.model || serial}`)
      return target
    }
    if (target?.state === 'unauthorized') {
      emit({
        phase: 'unauthorized',
        hint: '请在电视弹窗中勾选「一律允许」，再点「确定」'
      })
      lastState = 'unauthorized'
    } else {
      lastState = target?.state ?? lastState
      // 电视刚开启调试时首次 connect 可能失败，轮询期间持续重试
      await connect(host, port)
    }
    await delay(POLL_MS)
  }
  if (lastState === 'unauthorized') {
    throw new Error('电视还没有允许这台电脑调试')
  }
  throw new Error('连接电视超时，请确认电视已开启 ADB 调试并和电脑在同一 Wi-Fi')
}

async function waitForHello(baseline: string | null, seenBaseline: string | null): Promise<void> {
  const deadline = Date.now() + HELLO_TIMEOUT_MS
  while (Date.now() < deadline) {
    throwIfCancelled()
    const snapshot = tvLinkSnapshot()
    // hello 是电视端主动上报；ping/看板等请求同样带令牌，任一到达都说明电视已连上
    if (snapshot.lastHelloAt && snapshot.lastHelloAt !== baseline) return
    if (snapshot.lastSeenAt && snapshot.lastSeenAt !== seenBaseline) return
    await delay(600)
  }
  throw new Error('电视端没有连上电脑：请确认电视能打开电脑地址，或检查防火墙是否放行 18760-18769')
}

async function installIfNeeded(serial: string, apk: TvApkInfo): Promise<void> {
  throwIfCancelled()
  const apkPath = apk.path
  if (!apkPath) throw new Error(apk.error ?? '未内置电视安装包')
  const current = await installedVersion(serial)
  if (current && current === apk.versionName) {
    emit({ installedVersion: current })
    addLog(`电视已安装最新版 ${current}，跳过安装`)
    return
  }
  const first = await installApk(serial, apkPath)
  if (first.ok) {
    emit({ installedVersion: apk.versionName ?? '' })
    addLog(`电视端 ${apk.versionName ?? ''} 安装成功`)
    return
  }
  if (first.code === 'INSTALL_FAILED_UPDATE_INCOMPATIBLE') {
    addLog('旧版签名不一致，正在卸载旧版后重装')
    await uninstallApk(serial)
    throwIfCancelled()
    const second = await installApk(serial, apkPath)
    if (second.ok) {
      emit({ installedVersion: apk.versionName ?? '' })
      addLog(`电视端 ${apk.versionName ?? ''} 安装成功`)
      return
    }
    throw new Error(second.hint)
  }
  throw new Error(first.hint)
}

async function runStart(
  input: TvSetupStartInput
): Promise<{ ok: boolean; error?: string; state: TvSetupState }> {
  const host = (input.host ?? '').trim()
  const port = input.port && input.port > 0 ? Math.trunc(input.port) : 5555
  if (!validHost(host)) {
    return { ok: false, error: '请输入正确的电视 IP 地址', state }
  }
  if (port > 65535) {
    return { ok: false, error: '端口需要在 1-65535 之间', state }
  }
  if (busy) {
    return { ok: false, error: '正在连接电视，请稍候', state }
  }

  const apk = resolveApkInfo()
  const install = input.install !== false
  if (install && !apk.available) {
    const message = apk.error ?? '未内置电视安装包；开发环境请先运行 npm run android:tv'
    emit({ phase: 'error', error: message, hint: message })
    return { ok: false, error: message, state }
  }

  const saved = options?.getData()?.settings?.tvClient
  const token = input.token || saved?.token || randomBytes(16).toString('hex')

  busy = true
  cancelled = false
  state = {
    ...initialState(),
    phase: 'connecting',
    host,
    port,
    token,
    apkVersion: apk.versionName ?? '',
    updatedAt: new Date().toISOString()
  }
  emit({})
  addLog(`开始连接电视 ${host}:${port}`)

  configureTvLink({
    token,
    onHello: (info) => {
      addLog(`电视端已连上电脑：${info.deviceName || info.model || info.address}`)
      if (info.deviceName || info.model) {
        emit({ deviceName: info.deviceName || info.model })
      }
    }
  })

  try {
    const ensuredAdb = await ensureAdb((progress) => {
      if (progress.kind !== 'adb' || progress.phase !== 'downloading') return
      addLog(
        progress.total
          ? `正在下载 adb ${Math.round((progress.received / progress.total) * 100)}%`
          : `正在下载 adb ${Math.round(progress.received / 1024 / 1024)} MB`
      )
    })
    if (!ensuredAdb.ok) throw new Error(ensuredAdb.error ?? 'adb 不可用')
    addLog(`adb：${resolveAdbPath() ?? ''} ${await adbVersion()}`)

    const serverPort = await ensureCastServer()
    const localIp = localAddressForHost(host)
    if (!localIp) throw new Error('电脑没有可用的局域网地址，请检查 Wi-Fi 连接')
    const serverUrl = `http://${localIp}:${serverPort}`
    addLog(`电脑服务地址：${serverUrl}`)

    const connected = await connect(host, port)
    if (!connected.ok) throw new Error(connected.error ?? '无法连接电视')
    const device = await waitForDevice(host, port)

    const props = await deviceProps(device.serial)
    emit({
      deviceId: device.serial,
      deviceName: props.model || device.model || host,
      model: props.model || device.model,
      androidVersion: props.androidVersion
    })
    addLog(`电视型号：${props.model || device.model || '未知'}，Android ${props.androidVersion || '未知'}`)

    if (install) {
      emit({ phase: 'installing' })
      await installIfNeeded(device.serial, apk)
    }

    throwIfCancelled()
    emit({ phase: 'launching' })
    const helloBaseline = tvLinkSnapshot().lastHelloAt
    const seenBaseline = tvLinkSnapshot().lastSeenAt
    await launchTvApp(device.serial, serverUrl, token)
    addLog('已启动电视端，等待电视回传连接信息')
    emit({ phase: 'verifying', hint: '电视正在连接电脑，请稍候' })
    await waitForHello(helloBaseline, seenBaseline)

    const snapshot = tvLinkSnapshot()
    emit({
      phase: 'done',
      hint: '',
      deviceName: state.deviceName || snapshot.clientName || props.model || host,
      installedVersion: state.installedVersion || (install ? apk.versionName ?? '' : '')
    })
    addLog('电视端安装完成，可以开始使用')
    return { ok: true, state }
  } catch (error) {
    if (cancelled) {
      emit({ phase: 'idle', hint: '已取消' })
      return { ok: false, error: '已取消连接电视', state }
    }
    const rawMessage = error instanceof Error && error.message ? error.message : '连接电视失败'
    const hint = adbErrorHint(rawMessage)
    // 把原始英文错误留在日志里（用户可以展开「复制日志」查看），
    // 向导的 error 区域展示中文引导，底层系统错误码不再透出给家长。
    addLog(`原始错误：${rawMessage}`)
    emit({ phase: 'error', error: hint, hint })
    return { ok: false, error: hint, state }
  } finally {
    busy = false
  }
}

async function scan(): Promise<TvSetupCandidate[]> {
  emit({ phase: 'scanning' })
  addLog('开始扫描局域网内的电视')
  const candidates = await discoverCandidates({
    onBatch: (batch) => {
      // 主动推送给渲染层，不用等全扫完
      options?.notify('tvsetup:candidates', batch)
    }
  }).catch((error) => {
    logger.warn('扫描电视失败', error)
    return []
  })
  addLog(candidates.length ? `找到 ${candidates.length} 台电视` : '没有找到电视，可手动输入 IP')
  emit({ phase: 'idle' })
  // 确保最终列表也推一次（discoverCandidates 返回的是最终合并结果）
  options?.notify('tvsetup:candidates', candidates)
  return candidates
}

async function diagnose(input?: {
  host?: string
  port?: number
}): Promise<{ items: DiagnoseItem[] }> {
  const items: DiagnoseItem[] = []
  const apk = resolveApkInfo()
  const host = (input?.host ?? state.host).trim()
  const port = input?.port ?? state.port ?? 5555
  const snapshot = tvLinkSnapshot()

  items.push(
    hasAdb()
      ? { label: 'ADB 工具', ok: true, detail: `${resolveAdbPath() ?? ''} ${await adbVersion()}` }
      : { label: 'ADB 工具', ok: false, detail: '未就绪；连接电视时会自动下载，或运行 npm run fetch:adb' }
  )

  items.push(
    apk.available
      ? { label: '电视安装包', ok: true, detail: `${apk.versionName ?? ''} ${apk.path ?? ''}` }
      : { label: '电视安装包', ok: false, detail: apk.error ?? '未内置电视安装包' }
  )

  if (host) {
    const open = await probePort(host, port, 600)
    items.push({
      label: '电视调试端口',
      ok: open,
      detail: open ? `${host}:${port} 可连接` : `${host}:${port} 不可达，请确认电视已开启 ADB 调试`
    })
    const devices = await listDevices().catch(() => [])
    const target =
      devices.find((device) => device.serial === serialOf(host, port)) ??
      devices.find((device) => device.serial.startsWith(`${host}:`))
    items.push({
      label: 'ADB 设备状态',
      ok: target?.state === 'device',
      detail: target ? `${target.serial} ${target.state}` : '尚未连接，请在向导中重新连接'
    })
  } else {
    items.push({ label: '电视地址', ok: false, detail: '还没有选择电视 IP' })
  }

  let serviceOk = false
  let serviceDetail = ''
  try {
    const servicePort = castServerPort() || (await ensureCastServer())
    const response = await fetch(`http://127.0.0.1:${servicePort}/health`, {
      signal: AbortSignal.timeout(3000)
    })
    serviceOk = response.ok
    serviceDetail = serviceOk ? `端口 ${servicePort} 正常` : `端口 ${servicePort} 返回 ${response.status}`
  } catch (error) {
    serviceDetail = error instanceof Error ? error.message : '电脑服务未启动'
  }
  items.push({ label: '电脑端服务', ok: serviceOk, detail: serviceDetail })

  const firewall = await getTvCastFirewallStatus()
  items.push({
    label: '防火墙放行',
    ok: firewall !== 'missing',
    detail:
      firewall === 'granted'
        ? '已放行 18760-18769'
        : firewall === 'unsupported'
          ? '当前系统不需要配置'
          : '未放行，请在设置中点击「允许电视访问」'
  })

  items.push({
    label: '电视最近心跳',
    ok: Boolean(snapshot.lastSeenAt),
    detail: snapshot.lastSeenAt
      ? `${snapshot.clientName || snapshot.clientAddress || '电视'} ${snapshot.lastSeenAt}`
      : '还没有收到电视请求'
  })

  items.push({
    label: '电视端界面',
    ok: snapshot.webReady,
    detail: snapshot.webReady ? '已构建' : '未构建，请运行 npm run build:tvweb'
  })

  return { items }
}

function registerIpc(): void {
  if (registered) return
  registered = true
  ipcMain.handle('tvsetup:scan', () => scan())
  ipcMain.handle('tvsetup:start', (_event, input: TvSetupStartInput) => runStart(input))
  ipcMain.handle('tvsetup:cancel', () => {
    cancelled = true
    busy = false
    emit({ phase: 'idle', hint: '已取消', error: '' })
  })
  ipcMain.handle('tvsetup:get-state', () => state)
  ipcMain.handle('tvsetup:apk-info', () => {
    const apk = resolveApkInfo()
    return {
      available: apk.available,
      versionName: apk.versionName,
      path: apk.path,
      error: apk.error
    }
  })
  ipcMain.handle(
    'tvsetup:diagnose',
    (_event, input?: { host?: string; port?: number }) => diagnose(input)
  )
}

export function initTvSetup(next: TvSetupOptions): void {
  options = next
  registerIpc()
}

export function shutdownTvSetup(): void {
  cancelled = true
  busy = false
}
