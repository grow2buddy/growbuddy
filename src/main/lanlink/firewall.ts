import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { LanFirewallStatus } from '../../shared/sync/types'

const execFileAsync = promisify(execFile)

export const LAN_TCP_RULE = 'GrowBuddy LAN Link'
export const LAN_UDP_RULE = 'GrowBuddy LAN Discovery'
export const LAN_HTTP_PORT = 18770
export const LAN_DISCOVERY_PORT = 18771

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

export async function getLanFirewallStatus(): Promise<LanFirewallStatus> {
  // macOS 由系统防火墙在首次监听端口时询问，没有可查询的持久规则
  if (process.platform === 'darwin') return 'granted'
  if (process.platform !== 'win32') return 'unsupported'
  const [tcp, udp] = await Promise.all([hasRule(LAN_TCP_RULE), hasRule(LAN_UDP_RULE)])
  return tcp && udp ? 'granted' : 'missing'
}

/**
 * 只对专用网络放行局域网直连端口，降低在公共网络上的暴露面。
 */
export async function authorizeLanFirewall(): Promise<{
  ok: boolean
  canceled?: boolean
  error?: string
}> {
  if (process.platform === 'darwin') return { ok: true }
  if (process.platform !== 'win32') {
    return { ok: false, error: '当前系统不需要配置 Windows 防火墙' }
  }
  if ((await getLanFirewallStatus()) === 'granted') return { ok: true }

  const command = [
    `$tcp = @('advfirewall','firewall','add','rule','name="${LAN_TCP_RULE}"',` +
      `'dir=in','action=allow','protocol=TCP','localport=${LAN_HTTP_PORT}','enable=yes','profile=private');`,
    `$udp = @('advfirewall','firewall','add','rule','name="${LAN_UDP_RULE}"',` +
      `'dir=in','action=allow','protocol=UDP','localport=${LAN_DISCOVERY_PORT}','enable=yes','profile=private');`,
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

  const status = await getLanFirewallStatus()
  return status === 'granted'
    ? { ok: true }
    : { ok: false, error: '授权已提交，但防火墙规则尚未生效，请稍后重试' }
}
