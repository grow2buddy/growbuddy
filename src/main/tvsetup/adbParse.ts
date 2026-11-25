export interface AdbDeviceInfo {
  serial: string
  state: string
  model: string
}

export interface AdbConnectResult {
  ok: boolean
  unauthorized?: boolean
  error?: string
}

export interface AdbInstallResult {
  ok: boolean
  code?: string
  hint: string
}

/**
 * 把 adb / 网络错误映射成面向家长的指引。
 * 返回的字符串直接展示在向导的 error 区域，不再透出底层英文原文或错误码。
 */
export function adbErrorHint(text: string): string {
  const lower = text.toLowerCase()

  // 端口拒绝 —— 电视没开无线调试
  if (
    lower.includes('connection refused') ||
    lower.includes('(10061)') ||
    (lower.includes('cannot connect') && lower.includes('积极拒绝'))
  ) {
    return '电视的无线调试没开，或电脑/电视不在同一个 Wi-Fi'
  }
  if (lower.includes('failed to connect') || lower.includes('cannot connect')) {
    return '电视未开启 ADB 调试，或 IP/端口不对'
  }
  if (lower.includes('unauthorized')) {
    return '请拿起电视遥控器，在弹出的「允许 USB 调试」里勾选「一律允许」并点「确定」'
  }
  if (lower.includes('offline')) {
    return '电视调试服务未就绪；关闭再打开电视的无线调试后重试'
  }
  if (lower.includes('timeout') || lower.includes('timed out')) {
    return '连接超时，请确认电视已开启 ADB 调试且与电脑在同一 Wi-Fi'
  }
  if (lower.includes('no devices') || lower.includes('device not found')) {
    return '连接已断开；回到上一步重新选择电视 IP'
  }
  if (lower.includes('install_failed_user_restricted')) {
    return '电视禁止安装未知来源应用，请在电视设置中允许'
  }
  if (lower.includes('install_failed_update_incompatible')) {
    return '旧版签名不一致；请在电视上卸载旧版后重装'
  }
  if (lower.includes('install_failed_older_sdk')) {
    return '电视 Android 版本过低（需 ≥ 6.0）'
  }
  return '请重试；如果仍然失败，展开诊断信息查看详细原因'
}
export type AdbConnectReason =
  | 'port-closed'
  | 'unauthorized'
  | 'timeout'
  | 'install-restricted'
  | 'install-incompatible'
  | 'unknown'

export function adbConnectReason(text: string): AdbConnectReason {
  const lower = text.toLowerCase()
  if (
    lower.includes('connection refused') ||
    lower.includes('(10061)') ||
    lower.includes('积极拒绝') ||
    (lower.includes('cannot connect') && lower.includes('拒绝'))
  ) {
    return 'port-closed'
  }
  if (lower.includes('unauthorized')) return 'unauthorized'
  if (lower.includes('offline')) return 'port-closed'
  if (lower.includes('timeout') || lower.includes('timed out')) return 'timeout'
  if (lower.includes('install_failed_user_restricted')) return 'install-restricted'
  if (lower.includes('install_failed_update_incompatible')) return 'install-incompatible'
  if (lower.includes('failed to connect') || lower.includes('cannot connect')) return 'port-closed'
  return 'unknown'
}

export function parseDevices(output: string): AdbDeviceInfo[] {
  const devices: AdbDeviceInfo[] = []
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('List of devices')) continue
    if (line.startsWith('*')) continue
    const parts = line.split(/\s+/)
    if (parts.length < 2) continue
    const serial = parts[0]
    const state = parts[1]
    if (!serial || !state) continue
    const modelPart = parts.find((part) => part.startsWith('model:'))
    devices.push({
      serial,
      state,
      model: modelPart ? modelPart.slice('model:'.length).replace(/_/g, ' ') : ''
    })
  }
  return devices
}

export function parseConnectResult(output: string): AdbConnectResult {
  const text = output.trim()
  const lower = text.toLowerCase()
  if (lower.includes('unauthorized')) {
    return { ok: false, unauthorized: true, error: '电视还没有允许这台电脑调试' }
  }
  if (lower.includes('failed to connect') || lower.includes('cannot connect')) {
    return { ok: false, error: text || '无法连接电视' }
  }
  if (lower.includes('connected to') || lower.includes('already connected')) {
    return { ok: true }
  }
  if (lower.includes('connection refused')) {
    return { ok: false, error: '电视没有开放调试端口' }
  }
  return { ok: false, error: text || '连接结果未知' }
}

export function parseInstallOutput(output: string): AdbInstallResult {
  const text = output.trim()
  if (/^Success/im.test(text) || /\bSuccess\b/.test(text)) {
    return { ok: true, hint: '安装成功' }
  }
  const codeMatch = /(INSTALL_[A-Z_]+)/.exec(text)
  const code = codeMatch?.[1]
  return { ok: false, code, hint: adbErrorHint(text) }
}

export function parsePackageVersion(dumpsys: string): string {
  const match = /versionName=([^\s]+)/.exec(dumpsys)
  return match?.[1]?.trim() ?? ''
}

export function parseAdbVersion(output: string): string {
  const match = /Android Debug Bridge version ([^\s]+)/i.exec(output)
  return match?.[1] ?? ''
}
