import { connect } from 'node:net'
import { networkInterfaces } from 'node:os'
import type { TvSetupCandidate } from '../../shared/types'
import { isPrivateIPv4 } from '../../shared/tv'
import { discoverTvCastDevices } from '../tvcast/dlna'
import { listDevices } from './adb'

const ADB_PORT = 5555

const SOURCE_PRIORITY: Record<TvSetupCandidate['source'], number> = {
  dlna: 4,
  miotv: 3,
  adb: 2,
  scan: 1
}

const ADB_STATE_PRIORITY: Record<NonNullable<TvSetupCandidate['adbState']>, number> = {
  device: 4,
  unauthorized: 3,
  offline: 2,
  unknown: 1
}

function localIPv4Addresses(): string[] {
  const addresses: string[] = []
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family === 'IPv4' && !info.internal) addresses.push(info.address)
    }
  }
  return Array.from(new Set(addresses))
}

/** /24 网段展开为可探测的主机地址，跳过本机 IP */
export function localSubnetHosts(ip: string): string[] {
  const parts = ip.split('.').map((part) => Number(part))
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return []
  }
  const prefix = `${parts[0]}.${parts[1]}.${parts[2]}`
  const hosts: string[] = []
  for (let last = 1; last <= 254; last += 1) {
    const host = `${prefix}.${last}`
    if (host !== ip) hosts.push(host)
  }
  return hosts
}

/**
 * 分优先级的探测目标：先网关 + 前 8 台常见地址（秒回），
 * 再 20-30 台可能的电视 IP（.100-.120），最后才扫剩余 200+ 台。
 * 这样第一波 300ms 内就能看到最可能的候选，而不是全等完。
 */
function prioritizeHosts(hosts: string[]): string[][] {
  const groups: string[][] = [[], [], []]
  for (const host of hosts) {
    const last = Number(host.split('.')[3])
    if (last === 1 || last <= 10) groups[0].push(host)
    else if (last >= 100 && last <= 130) groups[1].push(host)
    else groups[2].push(host)
  }
  return groups
}

/** 探测 TCP 端口是否开放，超时或拒绝都视为不可用 */
export function probePort(host: string, port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ host, port })
    let settled = false
    const finish = (ok: boolean): void => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once('connect', () => finish(true))
    socket.once('timeout', () => finish(false))
    socket.once('error', () => finish(false))
  })
}

function adbStateOf(state: string): NonNullable<TvSetupCandidate['adbState']> {
  if (state === 'device') return 'device'
  if (state === 'unauthorized') return 'unauthorized'
  if (state === 'offline') return 'offline'
  return 'unknown'
}

function hostOfSerial(serial: string): { host: string; port: number } | null {
  const match = /^(\d+\.\d+\.\d+\.\d+)(?::(\d+))?$/.exec(serial.trim())
  if (!match) return null
  const port = match[2] ? Number(match[2]) : ADB_PORT
  if (!Number.isFinite(port) || port <= 0 || port > 65535) return null
  return { host: match[1], port }
}

/**
 * 按 host 合并候选：name 取信号最强的来源，adb 状态取最好的。
 */
export function mergeCandidates(candidates: TvSetupCandidate[]): TvSetupCandidate[] {
  const map = new Map<string, TvSetupCandidate>()
  for (const candidate of candidates) {
    const host = (candidate.host ?? '').trim()
    if (!host) continue
    const port =
      Number.isFinite(candidate.port) && candidate.port > 0
        ? Math.trunc(candidate.port)
        : ADB_PORT
    const current: TvSetupCandidate = { ...candidate, host, port, name: candidate.name || host }
    const previous = map.get(host)
    if (!previous) {
      map.set(host, current)
      continue
    }
    const nameOwner =
      SOURCE_PRIORITY[current.source] > SOURCE_PRIORITY[previous.source] ? current : previous
    const fallbackName =
      nameOwner.name && nameOwner.name !== nameOwner.host ? nameOwner.name : previous.name || current.name
    const states = [previous.adbState, current.adbState].filter(
      (value): value is NonNullable<TvSetupCandidate['adbState']> => Boolean(value)
    )
    states.sort((a, b) => ADB_STATE_PRIORITY[b] - ADB_STATE_PRIORITY[a])
    map.set(host, {
      host,
      port: previous.port || current.port,
      name: fallbackName || host,
      source: nameOwner.source,
      ...(states[0] ? { adbState: states[0] } : {})
    })
  }
  return Array.from(map.values()).sort((a, b) => {
    if (a.adbState === 'device' && b.adbState !== 'device') return -1
    if (b.adbState === 'device' && a.adbState !== 'device') return 1
    if (a.adbState === 'unauthorized' && b.adbState !== 'unauthorized') return -1
    if (b.adbState === 'unauthorized' && a.adbState !== 'unauthorized') return 1
    return a.host.localeCompare(b.host, 'en')
  })
}

function playlist<T>(items: T[], size: number): T[][] {
  const batches: T[][] = []
  const step = Math.max(1, size)
  for (let index = 0; index < items.length; index += step) {
    batches.push(items.slice(index, index + step))
  }
  return batches
}

/**
 * 扫描局域网电视，返回合并后的候选列表。
 *
 * 优化：
 * - 同时从三个来源拿"明确是电视"的信号：ADB 已连接设备、DLNA 发现的电视、米家电视设备
 * - 5555 端口探测按优先级分三批：网关+.1-10 → .100-.130 → 剩余主机
 * - 可以传 onBatch 回调，每批有新结果时立即通知调用方（向导 UI 无需等全扫完）
 */
export async function discoverCandidates(options?: {
  probeTimeoutMs?: number
  concurrency?: number
  /** 有明确信号的候选（DLNA / adb / 米家）立即触发；后续端口探测分批追加 */
  onBatch?: (batch: TvSetupCandidate[]) => void
}): Promise<TvSetupCandidate[]> {
  const timeoutMs = options?.probeTimeoutMs ?? 350
  const concurrency = Math.max(1, options?.concurrency ?? 48)

  // 并行拿三个"明确信号"来源（都很快，秒级完成）
  const [devices, castDevices, miotvPromise] = await Promise.all([
    listDevices().catch(() => []),
    discoverTvCastDevices().catch(() => []),
    (async () => {
      try {
        const { listIotDevices } = await import('../mi/tv')
        const all = await listIotDevices()
        return all.filter(
          (d) =>
            d.localip &&
            /tv|television|mi tv|redmi tv|l\d{2}m/i.test(`${d.model ?? ''} ${d.name ?? ''}`)
        )
      } catch {
        return []
      }
    })()
  ])

  const candidates: TvSetupCandidate[] = []

  for (const device of devices) {
    const address = hostOfSerial(device.serial)
    if (!address) continue
    candidates.push({
      host: address.host,
      port: address.port,
      name: device.model || address.host,
      source: 'adb',
      adbState: adbStateOf(device.state)
    })
  }
  for (const device of castDevices) {
    if (!device.host) continue
    candidates.push({
      host: device.host,
      port: ADB_PORT,
      name: device.name || device.model || device.host,
      source: 'dlna'
    })
  }
  for (const tv of miotvPromise) {
    candidates.push({
      host: tv.localip!,
      port: ADB_PORT,
      name: tv.name || tv.model || tv.localip!,
      source: 'miotv',
      adbState: tv.isOnline ? 'unknown' : undefined
    })
  }

  // 第一批（明确信号）合并后立即通知 UI
  let merged = mergeCandidates(candidates)
  options?.onBatch?.(merged)

  const knownHosts = new Set(merged.map((candidate) => candidate.host))
  const targets: string[] = []
  for (const address of localIPv4Addresses()) {
    // 只扫私有局域网：VPN、APIPA（169.254）等网段要么扫不到电视，
    // 要么会把大量无关主机当成候选，导致「找到 100 多台电视」。
    if (!isPrivateIPv4(address)) continue
    for (const host of localSubnetHosts(address)) {
      if (knownHosts.has(host) || targets.includes(host)) continue
      targets.push(host)
    }
  }

  const groups = prioritizeHosts(targets)
  for (const group of groups) {
    let groupFound = false
    for (const batch of playlist(group, concurrency)) {
      const results = await Promise.all(
        batch.map(async (host) => ({ host, open: await probePort(host, ADB_PORT, timeoutMs) }))
      )
      const newOnes: TvSetupCandidate[] = []
      for (const result of results) {
        if (!result.open) continue
        newOnes.push({
          host: result.host,
          port: ADB_PORT,
          name: result.host,
          source: 'scan',
          adbState: 'unknown'
        })
      }
      if (newOnes.length > 0) {
        groupFound = true
        merged = mergeCandidates([...merged, ...newOnes])
        options?.onBatch?.(merged)
      }
    }
    // 如果前两批已经找到了至少 1 台电视候选，就不再扫剩余 ~200 台
    // —— 实际家庭网络里不太可能有两台电视同时在这个网段上
    if (groupFound && groups.indexOf(group) >= 1) break
  }

  return merged
}
