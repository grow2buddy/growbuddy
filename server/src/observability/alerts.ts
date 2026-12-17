/**
 * 最小告警实现：5xx 率、在线数为 0、磁盘使用率超阈值。
 *
 * - 命中后只写一条结构化日志（event=relay.alert），不接通知平台；
 * - 配置 ALERT_WEBHOOK_URL 时额外 POST 一份同样的 JSON，失败只记日志；
 * - 同类告警有冷却时间，避免每轮检查都刷屏；
 * - 全部在进程内完成，不新增依赖，也不读取业务内容。
 */
import { statfsSync } from 'node:fs'
import type { AlertConfig } from '../config.js'
import type { RelayHub } from '../relay/hub.js'
import type { HttpMetrics } from './metrics.js'

export type AlertKind = 'http_5xx_rate' | 'online_zero' | 'disk_usage'

export interface AlertEvent {
  event: 'relay.alert'
  kind: AlertKind
  severity: 'warn' | 'critical'
  message: string
  value: number | null
  threshold: number | null
  at: string
  detail?: Record<string, unknown>
}

export interface AlertSnapshot {
  enabled: boolean
  webhookConfigured: boolean
  intervalMs: number
  thresholds: {
    errorRate: number
    minRequests: number
    diskPercent: number
    onlineZero: boolean
  }
  checks: number
  lastCheckAt: string | null
  lastAlerts: AlertEvent[]
  counts: Record<AlertKind, number>
}

export interface AlertMonitorOptions {
  config?: AlertConfig
  metrics: HttpMetrics
  hub: RelayHub
  dataDir: string
  logger: {
    warn(detail: Record<string, unknown>, message: string): void
  }
  /** 测试时注入，避免真实网络请求 */
  fetchImpl?: typeof fetch
  now?: () => number
  /** 测试时注入磁盘占用，返回 null 表示读取失败（跳过磁盘告警） */
  diskUsage?: (path: string) => { percent: number; freeBytes: number; totalBytes: number } | null
}

export interface AlertMonitor {
  start(): void
  stop(): void
  check(): Promise<AlertEvent[]>
  snapshot(): AlertSnapshot
}

const WINDOW_MS = 5 * 60 * 1000
const MAX_KEPT_ALERTS = 20

function readDiskUsage(path: string): { percent: number; freeBytes: number; totalBytes: number } | null {
  try {
    const stat = statfsSync(path)
    const totalBytes = Number(stat.bsize) * Number(stat.blocks)
    const freeBytes = Number(stat.bsize) * Number(stat.bavail)
    if (!Number.isFinite(totalBytes) || totalBytes <= 0) return null
    const usedPercent = ((totalBytes - freeBytes) / totalBytes) * 100
    return {
      percent: Math.round(usedPercent * 100) / 100,
      freeBytes,
      totalBytes
    }
  } catch {
    return null
  }
}

export function createAlertMonitor(options: AlertMonitorOptions): AlertMonitor {
  const config = options.config
  const enabled = Boolean(config?.enabled)
  const now = options.now ?? Date.now
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const diskUsage = options.diskUsage ?? readDiskUsage
  const startedAtMs = now()
  const lastEmittedAt = new Map<AlertKind, number>()
  const lastAlerts: AlertEvent[] = []
  const counts: Record<AlertKind, number> = {
    http_5xx_rate: 0,
    online_zero: 0,
    disk_usage: 0
  }
  let checks = 0
  let lastCheckAt: number | null = null
  let timer: NodeJS.Timeout | null = null
  let checking = false

  const threshold = config?.errorRateThreshold ?? 0.05
  const minRequests = config?.minRequests ?? 20
  const diskPercent = config?.diskPercentThreshold ?? 85
  const cooldownMs = config?.cooldownMs ?? 10 * 60 * 1000

  async function postWebhook(event: AlertEvent): Promise<void> {
    const url = (config?.webhookUrl ?? '').trim()
    if (!url || !fetchImpl) return
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(event),
        signal: AbortSignal.timeout(5000)
      })
      if (!response.ok) {
        options.logger.warn(
          { event: 'relay.alert.webhook_failed', status: response.status },
          '告警 webhook 返回非 2xx，本地日志不受影响'
        )
      }
    } catch (error) {
      options.logger.warn(
        { event: 'relay.alert.webhook_failed', error: String(error) },
        '告警 webhook 推送失败，本地日志不受影响'
      )
    }
  }

  async function check(): Promise<AlertEvent[]> {
    if (!enabled || checking) return []
    checking = true
    try {
      const nowMs = now()
      const current: AlertEvent[] = []
      const http = options.metrics.windowTotals(WINDOW_MS)
      if (http.requests >= minRequests && http.errorRate >= threshold) {
        current.push({
          event: 'relay.alert',
          kind: 'http_5xx_rate',
          severity: 'warn',
          message: `5xx 率 ${(http.errorRate * 100).toFixed(2)}% 超过阈值 ${(threshold * 100).toFixed(2)}%`,
          value: http.errorRate,
          threshold,
          at: new Date(nowMs).toISOString(),
          detail: { requests: http.requests, errors: http.errors, windowMs: http.windowMs }
        })
      }

      // 启动初期还没有客户端连接是正常现象，前 5 分钟不报在线为 0
      const onlineDevices = options.hub.listOnline().length
      if (config?.onlineZero && onlineDevices === 0 && nowMs - startedAtMs >= 5 * 60 * 1000) {
        current.push({
          event: 'relay.alert',
          kind: 'online_zero',
          severity: 'warn',
          message: '当前在线设备数为 0',
          value: 0,
          threshold: 1,
          at: new Date(nowMs).toISOString()
        })
      }

      const disk = diskUsage(options.dataDir)
      if (disk && disk.percent >= diskPercent) {
        current.push({
          event: 'relay.alert',
          kind: 'disk_usage',
          severity: disk.percent >= 95 ? 'critical' : 'warn',
          message: `数据目录磁盘使用率 ${disk.percent}% 超过阈值 ${diskPercent}%`,
          value: disk.percent,
          threshold: diskPercent,
          at: new Date(nowMs).toISOString(),
          detail: { freeBytes: disk.freeBytes, totalBytes: disk.totalBytes }
        })
      }

      const emitted: AlertEvent[] = []
      for (const event of current) {
        const last = lastEmittedAt.get(event.kind)
        if (last !== undefined && nowMs - last < cooldownMs) continue
        lastEmittedAt.set(event.kind, nowMs)
        counts[event.kind] += 1
        lastAlerts.unshift(event)
        if (lastAlerts.length > MAX_KEPT_ALERTS) lastAlerts.length = MAX_KEPT_ALERTS
        options.logger.warn(
          {
            event: event.event,
            kind: event.kind,
            severity: event.severity,
            value: event.value,
            threshold: event.threshold,
            at: event.at,
            ...(event.detail ?? {})
          },
          event.message
        )
        emitted.push(event)
        await postWebhook(event)
      }
      checks += 1
      lastCheckAt = nowMs
      return emitted
    } finally {
      checking = false
    }
  }

  return {
    start(): void {
      if (!enabled || timer) return
      const interval = Math.max(10_000, config?.intervalMs ?? 60_000)
      timer = setInterval(() => {
        void check()
      }, interval)
      timer.unref?.()
    },
    stop(): void {
      if (!timer) return
      clearInterval(timer)
      timer = null
    },
    check,
    snapshot(): AlertSnapshot {
      return {
        enabled,
        webhookConfigured: Boolean((config?.webhookUrl ?? '').trim()),
        intervalMs: config?.intervalMs ?? 60_000,
        thresholds: {
          errorRate: threshold,
          minRequests,
          diskPercent,
          onlineZero: Boolean(config?.onlineZero)
        },
        checks,
        lastCheckAt: lastCheckAt ? new Date(lastCheckAt).toISOString() : null,
        lastAlerts: [...lastAlerts],
        counts: { ...counts }
      }
    }
  }
}
