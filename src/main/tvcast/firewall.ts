import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { TvCastFirewallStatus } from '../../shared/types'

const execFileAsync = promisify(execFile)
/** 电视通过局域网访问本机看板图片，需要放行投屏 HTTP 服务的端口段 */
export const TV_CAST_RULE_NAME = 'GrowBuddy TV Cast'
export const TV_CAST_PORT_RANGE = '18760-18769'

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const detail = error as { stderr?: string; stdout?: string; message?: string }
    return [detail.stderr, detail.stdout, detail.message].filter(Boolean).join(' ').trim()
  }
  return String(error ?? '')
}

export async function getTvCastFirewallStatus(): Promise<TvCastFirewallStatus> {
  // macOS 不靠 netsh 规则，投屏端口由系统防火墙在首次监听时询问
  if (process.platform === 'darwin') return 'granted'
  if (process.platform !== 'win32') return 'unsupported'
  try {
    const { stdout } = await execFileAsync(
      'netsh',
      ['advfirewall', 'firewall', 'show', 'rule', `name=${TV_CAST_RULE_NAME}`],
      { timeout: 8_000, windowsHide: true }
    )
    return stdout.includes(TV_CAST_RULE_NAME) ? 'granted' : 'missing'
  } catch {
    return 'missing'
  }
}

/**
 * 家长主动点击「允许电视访问」时申请管理员授权。
 * 到点自动投屏时不能弹 UAC，所以把授权放到用户操作里。
 */
export async function authorizeTvCastFirewall(): Promise<{
  ok: boolean
  canceled?: boolean
  error?: string
}> {
  if (process.platform === 'darwin') return { ok: true }
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前系统不需要配置 Windows 防火墙' }
  }
  if ((await getTvCastFirewallStatus()) === 'granted') return { ok: true }

  const command = [
    `$ruleArgs = @('advfirewall','firewall','add','rule','name="${TV_CAST_RULE_NAME}"',` +
      `'dir=in','action=allow','protocol=TCP','localport=${TV_CAST_PORT_RANGE}','enable=yes','profile=any');`,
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

  const status = await getTvCastFirewallStatus()
  return status === 'granted'
    ? { ok: true }
    : { ok: false, error: '授权已提交，但防火墙规则尚未生效，请稍后重试' }
}
