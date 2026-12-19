/**
 * 中继运行计数：连接、消息、媒体字节、配对结果。
 *
 * 全部保存在进程内存，使用固定容量的环形窗口统计「最近一分钟」消息量，
 * 不随请求量增长，重启即清零。只记技术计数，不记家庭 / 设备标识或业务内容。
 */

import { randomBytes } from 'node:crypto'
import { hashLogId } from './hash-id.js'

export interface RelayStatsEvent {
  event: string
  [key: string]: unknown
}

export interface RelayStatsOptions {
  /** 可注入时钟，便于测试 */
  now?: () => number
  /** 环形窗口秒数，默认 60；容量固定，不随请求增长 */
  windowSeconds?: number
  /** 日志标识哈希盐；默认进程内随机盐，重启后同一 ID 的哈希会变化 */
  hashSalt?: string
  /** 结构化事件出口（写入 Fastify 日志），不参与指标计算 */
  onEvent?: (payload: RelayStatsEvent) => void
}

export interface RelayStatsSnapshot {
  startedAt: string
  uptimeMs: number
  windowSeconds: number
  connections: {
    current: number
    peak: number
    total: number
    closed: number
  }
  online: {
    families: number
    devices: number
    peakFamilies: number
    peakDevices: number
  }
  messages: {
    received: number
    sent: number
    perMinute: { received: number; sent: number }
  }
  media: {
    uploadBytes: number
    downloadBytes: number
    totalBytes: number
  }
  pairing: {
    success: number
    failure: number
    total: number
    successRate: number
  }
}

interface MessageBucket {
  second: number
  received: number
  sent: number
}

const DEFAULT_WINDOW_SECONDS = 60

export class RelayStats {
  private readonly now: () => number
  private readonly windowSeconds: number
  private readonly onEvent?: (payload: RelayStatsEvent) => void
  private readonly hashSalt: string
  private readonly startedAtMs: number
  private readonly buckets: MessageBucket[]

  private totalConnections = 0
  private closedConnections = 0
  private currentConnections = 0
  private peakConnections = 0
  private onlineFamilies = 0
  private onlineDevices = 0
  private peakFamilies = 0
  private peakDevices = 0
  private receivedMessages = 0
  private sentMessages = 0
  private uploadBytes = 0
  private downloadBytes = 0
  private pairingSuccess = 0
  private pairingFailure = 0

  constructor(options: RelayStatsOptions = {}) {
    this.now = options.now ?? Date.now
    this.windowSeconds = Math.max(1, Math.floor(options.windowSeconds ?? DEFAULT_WINDOW_SECONDS))
    this.onEvent = options.onEvent
    this.hashSalt = options.hashSalt ?? randomBytes(16).toString('hex')
    this.startedAtMs = this.now()
    this.buckets = Array.from({ length: this.windowSeconds }, () => ({
      second: -1,
      received: 0,
      sent: 0
    }))
  }

  /** WebSocket 建连 / 断开事件；close 只在连接真正关闭时计一次 */
  noteConnection(state: 'open' | 'close', familyId: string, deviceId: string): void {
    if (state === 'open') {
      this.totalConnections += 1
      this.currentConnections += 1
      this.peakConnections = Math.max(this.peakConnections, this.currentConnections)
    } else {
      this.closedConnections += 1
      this.currentConnections = Math.max(0, this.currentConnections - 1)
    }
    this.onEvent?.({
      event: 'relay.ws.connection',
      state,
      // 只写加盐哈希前缀，原始 familyId / deviceId 不进入结构化日志
      familyIdHash: hashLogId(this.hashSalt, 'family', familyId),
      deviceIdHash: hashLogId(this.hashSalt, 'device', deviceId),
      at: new Date(this.now()).toISOString()
    })
  }

  /** 当前在线家庭 / 设备数由 RelayHub 在连接变化后同步过来 */
  noteOnline(families: number, devices: number): void {
    this.onlineFamilies = families
    this.onlineDevices = devices
    this.peakFamilies = Math.max(this.peakFamilies, families)
    this.peakDevices = Math.max(this.peakDevices, devices)
  }

  noteMessage(direction: 'received' | 'sent'): void {
    const second = Math.floor(this.now() / 1000)
    const bucket = this.buckets[((second % this.windowSeconds) + this.windowSeconds) % this.windowSeconds]
    if (bucket.second !== second) {
      bucket.second = second
      bucket.received = 0
      bucket.sent = 0
    }
    if (direction === 'received') {
      this.receivedMessages += 1
      bucket.received += 1
    } else {
      this.sentMessages += 1
      bucket.sent += 1
    }
  }

  noteMedia(direction: 'upload' | 'download', bytes: number): void {
    if (!Number.isFinite(bytes) || bytes <= 0) return
    const safe = Math.floor(bytes)
    if (direction === 'upload') this.uploadBytes += safe
    else this.downloadBytes += safe
  }

  notePairing(ok: boolean): void {
    if (ok) this.pairingSuccess += 1
    else this.pairingFailure += 1
  }

  snapshot(): RelayStatsSnapshot {
    const nowMs = this.now()
    const nowSecond = Math.floor(nowMs / 1000)
    let receivedPerMinute = 0
    let sentPerMinute = 0
    for (const bucket of this.buckets) {
      if (bucket.second < 0) continue
      if (bucket.second <= nowSecond - this.windowSeconds || bucket.second > nowSecond) continue
      receivedPerMinute += bucket.received
      sentPerMinute += bucket.sent
    }
    const pairingTotal = this.pairingSuccess + this.pairingFailure
    return {
      startedAt: new Date(this.startedAtMs).toISOString(),
      uptimeMs: Math.max(0, nowMs - this.startedAtMs),
      windowSeconds: this.windowSeconds,
      connections: {
        current: this.currentConnections,
        peak: this.peakConnections,
        total: this.totalConnections,
        closed: this.closedConnections
      },
      online: {
        families: this.onlineFamilies,
        devices: this.onlineDevices,
        peakFamilies: this.peakFamilies,
        peakDevices: this.peakDevices
      },
      messages: {
        received: this.receivedMessages,
        sent: this.sentMessages,
        perMinute: { received: receivedPerMinute, sent: sentPerMinute }
      },
      media: {
        uploadBytes: this.uploadBytes,
        downloadBytes: this.downloadBytes,
        totalBytes: this.uploadBytes + this.downloadBytes
      },
      pairing: {
        success: this.pairingSuccess,
        failure: this.pairingFailure,
        total: pairingTotal,
        successRate: pairingTotal ? Math.round((this.pairingSuccess / pairingTotal) * 10000) / 10000 : 0
      }
    }
  }
}
