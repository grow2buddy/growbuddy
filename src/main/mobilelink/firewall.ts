import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { TvCastFirewallStatus } from '../../shared/types'

const execFileAsync = promisify(execFile)
export const MOBILE_LINK_TCP_RULE = 'GrowBuddy Mobile Link'
export const MOBILE_LINK_UDP_RULE = 'GrowBuddy Mobile Link Discovery'
export const MOBILE_LINK_HTTP_PORT = 18770
export const MOBILE_LINK_DISCOVERY_PORT = 18771

function errorText(error: unknown): string {
  if (error && typeof error === 'object') {
    const detail = error as { stderr?: string; stdout?: string; message?: string }
    return [detail.stderr, detail.stdout, detail.message].filter(Boolean).join(' ').trim()
  }
  return String(error ?? '')
}

async function hasRule(name: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync(
      'netsh',
      ['advfirewall', 'firewall', 'show', 'rule', `name=${name}`],
      { timeout: 8_000, windowsHide: true }
    )
    return stdout.includes(name)
  } catch {
    return false
  }
}

export async function getMobileLinkFirewallStatus(): Promise<TvCastFirewallStatus> {
  if (process.platform !== 'win32') return 'unsupported'
  const [tcp, udp] = await Promise.all([hasRule(MOBILE_LINK_TCP_RULE), hasRule(MOBILE_LINK_UDP_RULE)])
  return tcp && udp ? 'granted' : 'missing'
}

/**
 * 家长主动点击「放行防火墙」时申请管理员授权，放行手机联动端口。
 * 自动同步流程中不弹 UAC，授权只放在用户操作里。
 */
export async function authorizeMobileLinkFirewall(): Promise<{
  ok: boolean
  canceled?: boolean
  error?: string
}> {
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前系统不需要配置 Windows 防火墙' }
  }
  if ((await getMobileLinkFirewallStatus()) === 'granted') return { ok: true }

  const command = [
    `$tcp = @('advfirewall','firewall','add','rule','name="${MOBILE_LINK_TCP_RULE}"',` +
      `'dir=in','action=allow','protocol=TCP','localport=${MOBILE_LINK_HTTP_PORT}','enable=yes','profile=any');`,
    `$udp = @('advfirewall','firewall','add','rule','name="${MOBILE_LINK_UDP_RULE}"',` +
      `'dir=in','action=allow','protocol=UDP','localport=${MOBILE_LINK_DISCOVERY_PORT}','enable=yes','profile=any');`,
    `Start-Process -FilePath 'netsh.exe' -ArgumentList $tcp -Verb RunAs -WindowStyle Hidden -Wait;`,
    `Start-Process -FilePath 'netsh.exe' -ArgumentList $udp -Verb RunAs -WindowStyle Hidden -Wait`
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

  const status = await getMobileLinkFirewallStatus()
  return status === 'granted'
    ? { ok: true }
    : { ok: false, error: '授权已提交，但防火墙规则尚未生效，请稍后重试' }
}
