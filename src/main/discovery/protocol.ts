import { createHash } from 'node:crypto'
import { hostname, networkInterfaces } from 'node:os'

/**
 * 通用局域网发现协议（v2）。
 *
 * 设计目标：电脑把自己「是谁、在哪、提供哪些服务」播给局域网里的所有设备，
 * 任何新设备（电视、桌面终端、作业钟、手机…）只要实现这一个协议就能接入，
 * 不必再为每种设备单独发明一套广播。
 *
 * 端口 18771 与 android/tvapp/.../Discovery.java 的 LAN_PORT 必须一致。
 */
export const LAN_DISCOVERY_PORT = 18771
export const LAN_PROTOCOL_VERSION = 2
export const LAN_SERVICE = 'growbuddy'
/** 广播有效期：设备超过这个时长没再收到广播就认为电脑离线（取代各端硬编码的 90 秒） */
export const LAN_TTL_MS = 15_000
/** 设备主动查询：广播里丢包时，设备发一句问话，电脑立刻单播回一次 */
export const LAN_QUERY = 'gb:query'

export interface LanServiceEntry {
  /** 服务标识：tv（电视大屏）、cast（投屏）、desk（书桌端）… */
  id: string
  /** 服务在 HTTP 服务上的根路径，最终地址 = urls[i] + path */
  path: string
  /** 接入票据：只有需要短期凭据的服务（电视端）才下发，一次性、60 秒过期 */
  ticket?: string
}

export interface LanBeaconPayload {
  service: string
  proto: number
  /** 电脑的稳定标识：同一台电脑重启也不变，设备据此记住「上次连的是哪台」 */
  serverId: string
  name: string
  appVersion: string
  urls: string[]
  services: LanServiceEntry[]
  ttlMs: number
  issuedAt: string
}

export interface LanBeaconInput {
  name: string
  urls: string[]
  appVersion: string
  services: LanServiceEntry[]
  serverId?: string
}

let cachedServerId = ''

/**
 * serverId 由「主机名 + 各网卡 MAC」推导，不落盘：
 * 换网卡/改主机名会变（设备会当成一台新电脑重新配对），
 * 但日常重启、换 IP、插拔网线都不变——这正是我们需要的稳定性。
 */
export function serverIdOf(): string {
  if (cachedServerId) return cachedServerId
  const macs: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.internal) continue
      if (!item.mac || item.mac === '00:00:00:00:00:00') continue
      macs.push(item.mac.toLowerCase())
    }
  }
  macs.sort()
  cachedServerId = createHash('sha256')
    .update(`${hostname()}|${macs.join(',')}`)
    .digest('hex')
    .slice(0, 16)
  return cachedServerId
}

export function buildLanPayload(input: LanBeaconInput): LanBeaconPayload {
  return {
    service: LAN_SERVICE,
    proto: LAN_PROTOCOL_VERSION,
    serverId: input.serverId ?? serverIdOf(),
    name: input.name,
    appVersion: input.appVersion,
    urls: input.urls.filter((item) => Boolean(item)),
    services: input.services.filter((item) => Boolean(item?.id && item?.path)),
    ttlMs: LAN_TTL_MS,
    issuedAt: new Date().toISOString()
  }
}

/** 解析广播/应答；字段不全或版本不对返回 null，调用方直接丢弃 */
export function parseLanPayload(raw: string): LanBeaconPayload | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const body = parsed as Record<string, unknown>
  if (body.service !== LAN_SERVICE) return null
  if (typeof body.proto !== 'number' || body.proto < LAN_PROTOCOL_VERSION) return null
  if (typeof body.serverId !== 'string' || !body.serverId) return null
  if (!Array.isArray(body.urls) || body.urls.length === 0) return null
  const urls = body.urls.filter((item): item is string => typeof item === 'string' && item.length > 0)
  if (urls.length === 0) return null
  const services = Array.isArray(body.services)
    ? (body.services as LanServiceEntry[]).filter(
        (item) => item && typeof item.id === 'string' && typeof item.path === 'string'
      )
    : []
  return {
    service: LAN_SERVICE,
    proto: body.proto,
    serverId: body.serverId,
    name: typeof body.name === 'string' ? body.name : '',
    appVersion: typeof body.appVersion === 'string' ? body.appVersion : '',
    urls,
    services,
    ttlMs: typeof body.ttlMs === 'number' && body.ttlMs > 0 ? body.ttlMs : LAN_TTL_MS,
    issuedAt: typeof body.issuedAt === 'string' ? body.issuedAt : ''
  }
}

/** 设备发来的「你在哪」问话 */
export function parseLanQuery(raw: string): { dev: string } | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object') return null
  const body = parsed as Record<string, unknown>
  if (body.gb !== 'query') return null
  return { dev: typeof body.dev === 'string' ? body.dev : '' }
}

/** 有线/无线/虚拟网卡都算上，避免多网卡时设备收不到广播 */
export function broadcastTargets(): string[] {
  const targets = new Set<string>(['255.255.255.255'])
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family !== 'IPv4' || item.internal) continue
      const address = item.address.split('.').map(Number)
      const mask = item.netmask.split('.').map(Number)
      if (address.length !== 4 || mask.length !== 4) continue
      if (address.some((part) => !Number.isFinite(part)) || mask.some((part) => !Number.isFinite(part))) {
        continue
      }
      const broadcast = address
        .map((part, index) => (part | (~mask[index] & 255)) & 255)
        .join('.')
      targets.add(broadcast)
    }
  }
  return [...targets]
}

/** 虚拟网卡/容器网段，手机不可能通过这些地址连到电脑 */
const VIRTUAL_INTERFACE = /default switch|wsl|docker|vmware|virtualbox|loopback|tailscale|zerotier|flclash|meta tunnel|veth\d|utun|tun\d|tap\d/i

/**
 * 电脑端可供手机单播尝试的局域网地址。
 *
 * UDP 广播在部分路由器/系统上会被隔离，手机拿到云端清单后可以直接
 * 逐个 ping 这些地址，不必依赖广播发现。只保留私网地址，并排除
 * Hyper-V Default Switch、WSL、Docker、代理 TUN 等虚拟网卡。
 */
export function localLanAddresses(): string[] {
  const entries: Array<{ name: string; family: string; address: string; internal: boolean }> = []
  for (const [name, list] of Object.entries(networkInterfaces())) {
    for (const item of list ?? []) {
      entries.push({
        name,
        family: item.family,
        address: item.address,
        internal: item.internal
      })
    }
  }
  return lanAddressesFrom(entries)
}

export function lanAddressesFrom(
  entries: Array<{ name: string; family: string; address: string; internal: boolean }>
): string[] {
  const found: string[] = []
  for (const entry of entries) {
    if (VIRTUAL_INTERFACE.test(entry.name)) continue
    if (entry.family !== 'IPv4' || entry.internal) continue
    if (!isPrivateAddress(entry.address)) continue
    if (entry.address.startsWith('169.254.')) continue
    if (!found.includes(entry.address)) found.push(entry.address)
  }
  const rank = (ip: string): number => {
    if (ip.startsWith('192.168.')) return 0
    if (ip.startsWith('10.')) return 1
    return 2
  }
  return found.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
}

/** 只接受内网来源：局域网发现不该被外网请求打到 */
export function isPrivateAddress(address: string): boolean {
  const value = address.replace(/^::ffff:/, '')
  if (value === '::1' || value === '127.0.0.1') return true
  const parts = value.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) return false
  if (parts[0] === 10) return true
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
  if (parts[0] === 192 && parts[1] === 168) return true
  if (parts[0] === 169 && parts[1] === 254) return true
  return false
}