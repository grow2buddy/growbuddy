import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { isAndroid } from '../native'

export interface MobileLinkConfig {
  deviceId: string
  deviceName: string
  host: string
  port: number
  token: string
  pairedAt: string | null
  lastSyncAt: string | null
  autoSync: boolean
  autoCleanPhotos: boolean
}

const FILE_NAME = 'mobile-link.json'
export const DEFAULT_MOBILE_PORT = 18770
/** 电脑端 UDP 发现端口 */
export const MOBILE_DISCOVERY_PORT = 18771

let cached: MobileLinkConfig | null = null

function randomHex(bytes: number): string {
  const data = new Uint8Array(bytes)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(data)
  } else {
    for (let index = 0; index < bytes; index += 1) data[index] = Math.floor(Math.random() * 256)
  }
  return Array.from(data, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** 多台手机时靠型号区分：从 WebView UA 里取出机型，例如 23127PN0CC */
function deviceModelName(): string {
  if (typeof navigator === 'undefined') return ''
  const ua = navigator.userAgent
  const segment = /Android[^;]*;\s*([^;)]+)/.exec(ua)?.[1] ?? ''
  const model = segment.replace(/\s+Build\/.*$/, '').replace(/\s+wv$/, '').trim()
  if (!model || /^(k|wv|linux)$/i.test(model)) return ''
  return model.slice(0, 40)
}

const DEFAULT_DEVICE_NAME = '宝贝的手机'

function createDefault(): MobileLinkConfig {
  return {
    deviceId: `mb-${randomHex(8)}`,
    deviceName: deviceModelName() || DEFAULT_DEVICE_NAME,
    host: '',
    port: DEFAULT_MOBILE_PORT,
    token: '',
    pairedAt: null,
    lastSyncAt: null,
    autoSync: true,
    autoCleanPhotos: true
  }
}

function normalize(raw: Partial<MobileLinkConfig> | null): MobileLinkConfig {
  const base = createDefault()
  if (!raw) return base
  const rawName = typeof raw.deviceName === 'string' ? raw.deviceName.trim() : ''
  // 老版本统一叫「宝贝的手机」，多设备场景下自动替换成真实机型
  const name = !rawName || rawName === DEFAULT_DEVICE_NAME ? base.deviceName : rawName
  return {
    deviceId: typeof raw.deviceId === 'string' && raw.deviceId ? raw.deviceId : base.deviceId,
    deviceName: name,
    host: typeof raw.host === 'string' ? raw.host : '',
    port: typeof raw.port === 'number' && raw.port > 0 ? raw.port : DEFAULT_MOBILE_PORT,
    token: typeof raw.token === 'string' ? raw.token : '',
    pairedAt: typeof raw.pairedAt === 'string' ? raw.pairedAt : null,
    lastSyncAt: typeof raw.lastSyncAt === 'string' ? raw.lastSyncAt : null,
    autoSync: raw.autoSync !== false,
    autoCleanPhotos: raw.autoCleanPhotos !== false
  }
}

export async function loadConfig(force = false): Promise<MobileLinkConfig> {
  if (cached && !force) return cached
  if (!isAndroid()) {
    cached = createDefault()
    return cached
  }
  try {
    const { data } = await Filesystem.readFile({ path: FILE_NAME, directory: Directory.Data })
    const text = typeof data === 'string' ? data : await (data as Blob).text()
    cached = normalize(JSON.parse(text) as Partial<MobileLinkConfig>)
  } catch {
    cached = createDefault()
  }
  return cached
}

export async function saveConfig(patch: Partial<MobileLinkConfig>): Promise<MobileLinkConfig> {
  const current = await loadConfig()
  const next = normalize({ ...current, ...patch })
  cached = next
  if (isAndroid()) {
    try {
      await Filesystem.writeFile({
        path: FILE_NAME,
        data: JSON.stringify(next),
        directory: Directory.Data,
        encoding: Encoding.UTF8
      })
    } catch {
      // 配置写入失败时保留内存值，下次再写
    }
  }
  return next
}

export function isPaired(config: MobileLinkConfig | null): boolean {
  return Boolean(config?.host && config?.token)
}

export function mobileHostLabel(config: MobileLinkConfig | null): string {
  if (!config?.host) return ''
  return `${config.host}:${config.port}`
}
