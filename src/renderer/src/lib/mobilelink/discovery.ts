import { Capacitor, registerPlugin } from '@capacitor/core'
import { isAndroid } from '../native'
import { MOBILE_DISCOVERY_PORT } from './config'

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
  getStatus(): Promise<{ ip: string; subnet: string; ssid: string }>
}

const plugin = registerPlugin<MobileDiscoveryPlugin>('MobileDiscovery')

export function discoveryAvailable(): boolean {
  return isAndroid() && Capacitor.isPluginAvailable('MobileDiscovery')
}

export async function scanHosts(timeoutMs = 1500): Promise<DiscoveredHost[]> {
  if (!discoveryAvailable()) return []
  try {
    const result = await plugin.discover({ port: MOBILE_DISCOVERY_PORT, timeoutMs })
    const seen = new Set<string>()
    return (result.hosts ?? []).filter((host) => {
      const key = `${host.ip}:${host.port}`
      if (!host.ip || seen.has(key)) return false
      seen.add(key)
      return true
    })
  } catch {
    return []
  }
}

export async function getDeviceNetworkName(): Promise<string> {
  if (!discoveryAvailable()) return ''
  try {
    const status = await plugin.getStatus()
    return status.ssid && status.ssid !== '<unknown ssid>' ? status.ssid : ''
  } catch {
    return ''
  }
}
