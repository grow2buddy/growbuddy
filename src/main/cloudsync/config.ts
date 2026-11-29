import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

export interface CloudSyncConfig {
  enabled: boolean
  serverUrl: string
  familyId: string
  email: string
  deviceId: string
  deviceToken: string
  deviceName: string
  lanEnabled: boolean
}

export function cloudConfigPath(): string {
  return join(app.getPath('userData'), 'cloud-sync.json')
}

export function defaultCloudConfig(): CloudSyncConfig {
  return {
    enabled: false,
    serverUrl: '',
    familyId: '',
    email: '',
    deviceId: '',
    deviceToken: '',
    deviceName: '家里的电脑',
    lanEnabled: true
  }
}

export async function loadCloudConfig(): Promise<CloudSyncConfig> {
  const fallback = defaultCloudConfig()
  try {
    const raw = await fs.readFile(cloudConfigPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>
    return {
      ...fallback,
      ...parsed,
      enabled: Boolean(parsed.enabled),
      lanEnabled: parsed.lanEnabled !== false
    }
  } catch {
    return fallback
  }
}

export async function saveCloudConfig(config: CloudSyncConfig): Promise<void> {
  await fs.mkdir(app.getPath('userData'), { recursive: true })
  await fs.writeFile(cloudConfigPath(), JSON.stringify(config, null, 2), 'utf8')
}

export function normalizeServerUrl(value: string): string {
  const text = value.trim().replace(/\/+$/, '')
  if (!text) return ''
  if (/^https?:\/\//i.test(text)) return text
  return `https://${text}`
}

export function websocketUrl(serverUrl: string): string {
  const base = normalizeServerUrl(serverUrl)
  if (!base) return ''
  return `${base.replace(/^http/i, 'ws')}/v1/desktop/ws`
}
