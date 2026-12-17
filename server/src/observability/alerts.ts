/**
 * 最小告警：10 分钟滑动窗口 + 持续时长 + 最小样本量。
 *
 * 指标类（5xx 率 / 在线为 0 / 磁盘）必须同时满足：
 * - 窗口内有足够样本（默认 ≥50 个请求）且最近仍有流量；
 * - 条件连续成立满 10 分钟才触发，避免瞬时抖动；
 * - 触发后保持 active，连续 3 次健康检查才 resolved，期间不重复通知。
 * 事件类（备份失败）立即触发，按状态文件去重，恢复后发 resolved。
 *
 * 只写聚合技术字段（规则、窗口、观察值、阈值、样本数、时间、状态），
 * 不写家庭 / 设备 / 管理员 ID、IP、邮箱或业务内容。可选 webhook 同口径。
 */
import { statfsSync } from 'node:fs'
import type { AlertConfig } from '../config.js'
import type { RelayHub } from '../relay/hub.js'
import type { HttpMetrics } from './metrics.js'
import type { BackupStatus } from '../backup/manifest.js'
import { readBackupStatus } from '../backup/manifest.js'

export type AlertKind = 'http_5xx_rate' | 'online_zero' | 'disk_usage' | 'backup_failed'

export interface AlertEvent {
  event: 'relay.alert'
  rule: AlertKind
  kind: AlertKind
  status: 'active' | 'resolved'
  severity: 'warn' | 'critical'
  message: string
  value: number | null
  threshold: number | null
  samples: number | null
  windowStart: string | null
  windowEnd: string
  at: string
  detail?: Record<string, unknown>
}

export interface AlertSnapshot {
  enabled: boolean
  webhookConfigured: boolean
  intervalMs: number
  windowMs: number
  sustainMs: number
  minRequests: number
  /** 阈值比较为严格大于，边界 5% 不触发 */
  comparison: '>'
  thresholds: {
    errorRate: number
    minRequests: number
    diskPercent: number
    onlineZero: boolean
  }
  checks: number
  lastCheckAt: string | null
  active: AlertEvent[]
  lastAlerts: AlertEvent[]
  counts: Record<AlertKind, number>
  backup: BackupStatus | null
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
  /** 测试时注入备份状态读取 */
  backupStatus?: (dataDir: string) => BackupStatus | null
}

export interface AlertMonitor {
  start(): void
  stop(): void
  check(): Promise<AlertEvent[]>
  snapshot(): AlertSnapshot
}

const DEFAULT_WINDOW_MS = 10 * 60 * 1000
const DEFAULT_SUSTAIN_MS = 10 * 60 * 1000
const DEFAULT_MIN_REQUESTS = 50
const MAX_KEPT_ALERTS = 20
const RECOVERY_CHECKS = 3

interface RuleState {
  conditionSince: number | null
  active: AlertEvent | null
  healthyChecks: number
  lastNotifiedAt: number | null
}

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

function newState(): RuleState {
  return { conditionSince: null, active: null, healthyChecks: 0, lastNotifiedAt: null }
}

export function createAlertMonitor(options: AlertMonitorOptions): AlertMonitor {
  const config = options.config
  const enabled = Boolean(config?.enabled)
  const now = options.now ?? Date.now
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const diskUsage = options.diskUsage ?? readDiskUsage
  const backupStatus = options.backupStatus ?? readBackupStatus

  const windowMs = Math.max(60_000, config?.windowMs ?? DEFAULT_WINDOW_MS)
  const sustainMs = Math.max(windowMs, config?.sustainMs ?? DEFAULT_SUSTAIN_MS)
  const minRequests = Math.max(DEFAULT_MIN_REQUESTS, config?.minRequests ?? DEFAULT_MIN_REQUESTS)
  const threshold = config?.errorRateThreshold ?? 0.05
  const diskPercent = config?.diskPercentThreshold ?? 85
  const cooldownMs = config?.cooldownMs ?? 10 * 60 * 1000
  const intervalMs = config?.intervalMs ?? 60_000

  const states: Record<AlertKind, RuleState> = {
    http_5xx_rate: newState(),
    online_zero: newState(),
    disk_usage: newState(),
    backup_failed: newState()
  }
  const lastAlerts: AlertEvent[] = []
  const counts: Record<AlertKind, number> = {
    http_5xx_rate: 0,
    online_zero: 0,
    disk_usage: 0,
    backup_failed: 0
  }
  let checks = 0
  let lastCheckAt: number | null = null
  let timer: NodeJS.Timeout | null = null
  let checking = false
  let lastBackupStatus: BackupStatus | null = null

  function remember(event: AlertEvent): void {
    lastAlerts.unshift(event)
    if (lastAlerts.length > MAX_KEPT_ALERTS) lastAlerts.length = MAX_KEPT_ALERTS
    if (event.status === 'active') counts[event.rule] += 1
  }

  async function notify(event: AlertEvent): Promise<void> {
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

  async function emit(event: AlertEvent): Promise<void> {
    remember(event)
    options.logger.warn(
      {
        event: event.event,
        rule: event.rule,
        status: event.status,
        severity: event.severity,
        value: event.value,
        threshold: event.threshold,
        samples: event.samples,
        windowStart: event.windowStart,
        windowEnd: event.windowEnd,
        at: event.at,
        ...(event.detail ?? {})
      },
      event.message
    )
    await notify(event)
  }

  async function evaluateMetric(
    rule: Exclude<AlertKind, 'backup_failed'>,
    bad: boolean,
    payload: Omit<AlertEvent, 'event' | 'rule' | 'kind' | 'status' | 'severity' | 'message'> & {
      message: string
      severity: AlertEvent['severity']
    },
    sampleOk = true
  ): Promise<AlertEvent | null> {
    const state = states[rule]
    if (bad) {
      state.healthyChecks = 0
      if (state.conditionSince === null) state.conditionSince = now()
      if (state.active) return null
      // 样本不足时保持计时但不触发，避免低流量误报
      if (!sampleOk) return null
      if (now() - state.conditionSince < sustainMs) return null
      if (state.lastNotifiedAt !== null && now() - state.lastNotifiedAt < cooldownMs) return null
      const event: AlertEvent = {
        event: 'relay.alert',
        rule,
        kind: rule,
        status: 'active',
        severity: payload.severity,
        message: payload.message,
        value: payload.value,
        threshold: payload.threshold,
        samples: payload.samples,
        windowStart: payload.windowStart,
        windowEnd: payload.windowEnd,
        at: payload.at,
        detail: payload.detail
      }
      state.active = event
      state.lastNotifiedAt = now()
      await emit(event)
      return event
    }

    state.conditionSince = null
    if (!state.active) {
      state.healthyChecks = 0
      return null
    }
    state.healthyChecks += 1
    if (state.healthyChecks < RECOVERY_CHECKS) return null
    const resolved: AlertEvent = {
      ...state.active,
      status: 'resolved',
      message: `${state.active.message}（已恢复）`,
      at: new Date(now()).toISOString(),
      windowEnd: new Date(now()).toISOString()
    }
    state.active = null
    state.healthyChecks = 0
    await emit(resolved)
    return resolved
  }

  async function check(): Promise<AlertEvent[]> {
    if (!enabled || checking) return []
    checking = true
    try {
      const nowMs = now()
      const emitted: AlertEvent[] = []
      const end = new Date(nowMs).toISOString()
      const start = new Date(nowMs - windowMs).toISOString()

      const http = options.metrics.windowTotals(windowMs)
      const hasRecentTraffic =
        http.lastSampleAt !== null && nowMs - http.lastSampleAt <= Math.max(intervalMs * 2, 120_000)
      const httpBad = hasRecentTraffic && http.errorRate > threshold
      const httpEvent = await evaluateMetric('http_5xx_rate', httpBad, {
        message: httpBad
          ? `5xx 率 ${(http.errorRate * 100).toFixed(2)}% 超过阈值 ${(threshold * 100).toFixed(2)}%`
          : '5xx 率已恢复',
        severity: 'warn',
        value: http.errorRate,
        threshold,
        samples: http.requests,
        windowStart: start,
        windowEnd: end,
        at: end,
        detail: {
          requests: http.requests,
          errors: http.errors,
          windowMs,
          sustainMs,
          minRequests
        }
      }, http.requests >= minRequests)
      if (httpEvent) emitted.push(httpEvent)

      const onlineDevices = options.hub.listOnline().length
      const onlineZero = Boolean(config?.onlineZero) && onlineDevices === 0
      const onlineEvent = await evaluateMetric('online_zero', onlineZero, {
        message:
          onlineDevices === 0
            ? `在线设备为 0 已持续 ${(sustainMs / 60000).toFixed(0)} 分钟`
            : '在线设备已恢复',
        severity: 'warn',
        value: onlineDevices,
        threshold: 1,
        samples: 1,
        windowStart: start,
        windowEnd: end,
        at: end,
        detail: { windowMs, sustainMs, onlineZero: Boolean(config?.onlineZero) }
      })
      if (onlineEvent) emitted.push(onlineEvent)

      const disk = diskUsage(options.dataDir)
      const diskEvent = await evaluateMetric('disk_usage', Boolean(disk && disk.percent >= diskPercent), {
        message:
          disk && disk.percent >= diskPercent
            ? `数据目录磁盘使用率 ${disk.percent}% 超过阈值 ${diskPercent}%`
            : '磁盘使用率已恢复',
        severity: disk && disk.percent >= 95 ? 'critical' : 'warn',
        value: disk ? disk.percent : null,
        threshold: diskPercent,
        samples: 1,
        windowStart: start,
        windowEnd: end,
        at: end,
        detail: disk ? { freeBytes: disk.freeBytes, totalBytes: disk.totalBytes } : undefined
      })
      if (diskEvent) emitted.push(diskEvent)

      // 备份失败是事件型：读状态文件，同一失败只报一次，成功后发 resolved
      const backup = backupStatus(options.dataDir)
      lastBackupStatus = backup
      const backupState = states.backup_failed
      if (
        backup?.status === 'failed' &&
        backupState.active === null &&
        (backupState.lastNotifiedAt === null || nowMs - backupState.lastNotifiedAt >= cooldownMs)
      ) {
        const event: AlertEvent = {
          event: 'relay.alert',
          rule: 'backup_failed',
          kind: 'backup_failed',
          status: 'active',
          severity: 'critical',
          message: '最近一次备份失败',
          value: null,
          threshold: null,
          samples: null,
          windowStart: null,
          windowEnd: backup.at,
          at: new Date(nowMs).toISOString(),
          detail: {
            failedAt: backup.at,
            reason: backup.error,
            durationMs: backup.durationMs
          }
        }
        backupState.active = event
        backupState.lastNotifiedAt = nowMs
        await emit(event)
        emitted.push(event)
      } else if (backup?.status === 'success' && backupState.active) {
        const resolved: AlertEvent = {
          ...backupState.active,
          status: 'resolved',
          message: '备份已恢复成功',
          at: new Date(nowMs).toISOString(),
          windowEnd: backup.at,
          detail: { recoveredAt: backup.at, backupName: backup.backupName }
        }
        backupState.active = null
        await emit(resolved)
        emitted.push(resolved)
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
      timer = setInterval(() => {
        void check()
      }, Math.max(10_000, intervalMs))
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
        intervalMs,
        windowMs,
        sustainMs,
        minRequests,
        comparison: '>',
        thresholds: {
          errorRate: threshold,
          minRequests,
          diskPercent,
          onlineZero: Boolean(config?.onlineZero)
        },
        checks,
        lastCheckAt: lastCheckAt ? new Date(lastCheckAt).toISOString() : null,
        active: Object.values(states)
          .map((state) => state.active)
          .filter((event): event is AlertEvent => Boolean(event)),
        lastAlerts: [...lastAlerts],
        counts: { ...counts },
        backup: lastBackupStatus
      }
    }
  }
}
