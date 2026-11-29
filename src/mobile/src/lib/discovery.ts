import { Capacitor, registerPlugin } from '@capacitor/core'
import { isAndroid } from './native'
import { pingLan } from './transport'

export const DISCOVERY_PORT = 18771

export interface DiscoveredHost {
  ip: string
  name: string
  port: number
}

interface MobileDiscoveryPlugin {
  discover(options: { port: number; timeoutMs?: number }): Promise<{
    localIp: string
    hosts: DiscoveredHost[]
  }>
}

const plugin = registerPlugin<MobileDiscoveryPlugin>('MobileDiscovery')

export function discoveryAvailable(): boolean {
  return isAndroid() && Capacitor.isPluginAvailable('MobileDiscovery')
}

export async function discoverHosts(timeoutMs = 1500): Promise<DiscoveredHost[]> {
  if (!discoveryAvailable()) return []
  try {
    const result = await plugin.discover({ port: DISCOVERY_PORT, timeoutMs })
    const seen = new Set<string>()
    return (result.hosts ?? []).filter((host) => {
      if (!host.ip) return false
      const key = `${host.ip}:${host.port}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  } catch {
    return []
  }
}

/** 发现并验证一台可用的电脑；Web 预览优先尝试同源本地端口 */
export async function findLanHost(): Promise<DiscoveredHost | null> {
  if (!isAndroid() && typeof location !== 'undefined' && location.hostname) {
    const probe = await pingLan(location.hostname, 18770)
    if (probe.ok) {
      return { ip: location.hostname, name: probe.name || '本机', port: probe.port ?? 18770 }
    }
  }
  const hosts = await discoverHosts()
  for (const host of hosts) {
    const probe = await pingLan(host.ip, host.port)
    if (probe.ok) {
      return { ip: host.ip, name: probe.name || host.name, port: probe.port ?? host.port }
    }
  }
  return null
}
