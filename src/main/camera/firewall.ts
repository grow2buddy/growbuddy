import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { CameraFirewallAuthorizeResult, CameraFirewallStatus } from '../../shared/types'
import { go2rtcBinaryPath, isGo2rtcAvailable } from './go2rtc'

const execFileAsync = promisify(execFile)
/** 与历史安装脚本、卸载脚本保持同名，升级后不会残留第二条规则 */
const RULE_NAME = 'GrowBuddy go2rtc'

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const detail = error as { stderr?: string; stdout?: string; message?: string }
    return [detail.stderr, detail.stdout, detail.message].filter(Boolean).join(' ').trim()
  }
  return String(error ?? '')
}

/** 查询防火墙是否已经放行内置 go2rtc，只读操作不需要管理员权限 */
export async function getCameraFirewallStatus(): Promise<CameraFirewallStatus> {
  // macOS 没有 netsh 规则体系，本机端口由系统在首次监听时自行询问放行
  if (process.platform === 'darwin') return isGo2rtcAvailable() ? 'granted' : 'unsupported'
  if (process.platform !== 'win32' || !isGo2rtcAvailable()) return 'unsupported'
  try {
    const { stdout } = await execFileAsync(
      'netsh',
      ['advfirewall', 'firewall', 'show', 'rule', `name=${RULE_NAME}`],
      { timeout: 8_000, windowsHide: true }
    )
    return stdout.includes('go2rtc') ? 'granted' : 'missing'
  } catch {
    // 规则不存在时 netsh 返回非零退出码
    return 'missing'
  }
}

/**
 * 在用户主动启用摄像头时申请一次管理员授权并添加放行规则。
 * 摄像头通过 UDP 从另一个源端口回包，没有放行规则时会被 Windows 防火墙丢弃，
 * 表现为本地直连握手超时；因此只需在首次使用前授权一次。
 */
export async function authorizeCameraFirewall(): Promise<CameraFirewallAuthorizeResult> {
  if (process.platform === 'darwin') {
    // macOS 首次弹窗由系统在 go2rtc 监听端口时触发，无需预置规则
    return { ok: true }
  }
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前系统不需要配置 Windows 防火墙' }
  }
  if (!isGo2rtcAvailable()) {
    return { ok: false, error: '内置取流组件缺失，请重新安装应用' }
  }
  if ((await getCameraFirewallStatus()) === 'granted') return { ok: true }

  const program = go2rtcBinaryPath()
  const command = [
    `$ruleArgs = @('advfirewall','firewall','add','rule','name="${RULE_NAME}"',` +
      `'dir=in','action=allow','program="${program}"','enable=yes','profile=any');`,
    `Start-Process -FilePath 'netsh.exe' -ArgumentList $ruleArgs -Verb RunAs -WindowStyle Hidden -Wait`
  ].join(' ')

  try {
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', command],
      { timeout: 120_000, windowsHide: true }
    )
  } catch (error) {
    const message = errorText(error)
    if (/cancel|取消|拒绝|denied/i.test(message)) {
      return { ok: false, canceled: true }
    }
    return { ok: false, error: message || '管理员授权失败' }
  }

  const status = await getCameraFirewallStatus()
  return status === 'granted'
    ? { ok: true }
    : { ok: false, error: '授权已提交，但防火墙规则尚未生效，请稍后重试' }
}
