/**
 * 可选 APM 接入层。
 *
 * 默认关闭：关闭时不启动定时器、不发任何网络请求，只保留本地 /admin/api/metrics 查询。
 * 打开后（APM_ENABLED=true）每 60 秒输出一条结构化指标日志，供 CLS / 采集侧消费；
 * 如果同时配置了 OTLP metrics endpoint，再按 OTLP/HTTP JSON 推送一份技术指标。
 *
 * 推送内容只有路由模板、方法、状态码和耗时桶，不包含家庭 / 设备标识、请求参数或业务内容。
 */
import type { ApmConfig } from '../config.js'
import type { HttpMetrics, HttpMetricsSnapshot } from './metrics.js'

export interface ApmLogger {
  info(payload: Record<string, unknown>, message: string): void
  warn(detail: unknown, message: string): void
}

export interface ApmReporterOptions {
  config?: ApmConfig
  metrics: HttpMetrics
  logger: ApmLogger
  /** 可注入 fetch，测试时不发真实网络请求 */
  fetchImpl?: typeof fetch
  now?: () => number
}

export interface ApmFlushResult {
  enabled: boolean
  exported: boolean
  reason?: string
  routeCount: number
}

export interface ApmReporter {
  start(): void
  stop(): void
  flush(): Promise<ApmFlushResult>
}

const DURATION_BUCKETS_MS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000]

function toUnixNano(ms: number): string {
  return (BigInt(Math.max(0, Math.round(ms))) * 1_000_000n).toString()
}

function attributes(values: Record<string, string>): { key: string; value: { stringValue: string } }[] {
  return Object.entries(values).map(([key, value]) => ({
    key,
    value: { stringValue: value }
  }))
}

function bucketCounts(samples: number[]): string[] {
  const counts = new Array(DURATION_BUCKETS_MS.length + 1).fill(0)
  for (const value of samples) {
    const index = DURATION_BUCKETS_MS.findIndex((bound) => value <= bound)
    counts[index === -1 ? DURATION_BUCKETS_MS.length : index] += 1
  }
  return counts.map((value) => String(value))
}

/**
 * 构造 OTLP/HTTP JSON。只读 snapshot 里的技术字段，
 * 即使调用方传入了额外信息也不会进入 payload。
 */
export function buildOtlpMetricsPayload(
  snapshot: HttpMetricsSnapshot,
  config: ApmConfig,
  nowMs = Date.now(),
  samplesByRoute?: Map<string, number[]>,
  startMs?: number
): Record<string, unknown> {
  const startNano = toUnixNano(startMs ?? (Date.parse(snapshot.startedAt) || nowMs))
  const timeNano = toUnixNano(nowMs)
  const metrics = snapshot.routes.map((route) => {
    const samples = samplesByRoute?.get(`${route.method} ${route.route}`) ?? []
    const sum = samples.reduce((acc, value) => acc + value, 0)
    return {
      name: 'relay.http.server.duration',
      unit: 'ms',
      description: 'HTTP 请求耗时（中继服务本地窗口）',
      histogram: {
        aggregationTemporality: 1,
        dataPoints: [
          {
            attributes: attributes({
              'http.request.method': route.method,
              'http.route': route.route
            }),
            startTimeUnixNano: startNano,
            timeUnixNano: timeNano,
            count: String(samples.length),
            sum: Math.round(sum * 100) / 100,
            min: route.minMs,
            max: route.maxMs,
            bucketCounts: bucketCounts(samples),
            explicitBounds: DURATION_BUCKETS_MS
          }
        ]
      }
    }
  })

  const resourceAttributes: Record<string, string> = {
    'service.name': config.serviceName,
    'service.version': config.serviceVersion ?? '1.0.0',
    ...(config.resourceAttributes ?? {})
  }

  return {
    resourceMetrics: [
      {
        resource: { attributes: attributes(resourceAttributes) },
        scopeMetrics: [
          {
            scope: { name: 'growbuddy-relay', version: config.serviceVersion ?? '1.0.0' },
            metrics
          }
        ]
      }
    ]
  }
}

function parseEndpoint(value: string): URL | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url
  } catch {
    return null
  }
}

export function createApmReporter(options: ApmReporterOptions): ApmReporter {
  const config = options.config
  const enabled = Boolean(config?.enabled)
  const now = options.now ?? Date.now
  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  let timer: NodeJS.Timeout | null = null
  let inFlight = false
  /** 上一次导出时刻：OTLP delta 直方图的起点 */
  let periodStartMs = now()

  async function flush(): Promise<ApmFlushResult> {
    if (!enabled) return { enabled: false, exported: false, reason: 'disabled', routeCount: 0 }
    if (inFlight) return { enabled: true, exported: false, reason: 'busy', routeCount: 0 }
    const snapshot = options.metrics.snapshot()
    options.logger.info(
      {
        event: 'relay.apm.snapshot',
        service: config?.serviceName ?? 'growbuddy-relay',
        startedAt: snapshot.startedAt,
        uptimeMs: snapshot.uptimeMs,
        totals: snapshot.totals,
        routes: snapshot.routes.map((route) => ({
          method: route.method,
          route: route.route,
          count: route.count,
          errors: route.errorCount,
          clientErrors: route.clientErrorCount,
          avgMs: route.avgMs,
          p95Ms: route.p95Ms,
          p99Ms: route.p99Ms,
          maxMs: route.maxMs
        }))
      },
      'APM 指标快照'
    )

    const endpoint = (config?.metricsEndpoint ?? '').trim()
    if (!endpoint) {
      return { enabled: true, exported: false, reason: 'no-endpoint', routeCount: snapshot.routes.length }
    }
    const url = parseEndpoint(endpoint)
    if (!url) {
      options.logger.warn({ endpoint: '<invalid>' }, 'APM 指标地址无效，本次只写本地日志')
      return { enabled: true, exported: false, reason: 'invalid-endpoint', routeCount: snapshot.routes.length }
    }
    if (!fetchImpl) {
      options.logger.warn({}, '当前运行时不支持 fetch，APM 指标只写本地日志')
      return { enabled: true, exported: false, reason: 'no-fetch', routeCount: snapshot.routes.length }
    }
    if (!snapshot.routes.length) {
      return { enabled: true, exported: false, reason: 'no-samples', routeCount: 0 }
    }

    inFlight = true
    const flushAt = now()
    const startAt = periodStartMs
    try {
      const response = await fetchImpl(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(config?.headers ?? {})
        },
        body: JSON.stringify(
          buildOtlpMetricsPayload(
            snapshot,
            config as ApmConfig,
            flushAt,
            options.metrics.samplesByRoute(),
            startAt
          )
        )
      })
      if (!response.ok) {
        options.logger.warn(
          { status: response.status },
          'APM 指标推送失败，本地指标不受影响'
        )
        return { enabled: true, exported: false, reason: `http-${response.status}`, routeCount: snapshot.routes.length }
      }
      return { enabled: true, exported: true, routeCount: snapshot.routes.length }
    } catch (error) {
      options.logger.warn({ error: String(error) }, 'APM 指标推送异常，本地指标不受影响')
      return { enabled: true, exported: false, reason: 'network-error', routeCount: snapshot.routes.length }
    } finally {
      inFlight = false
      periodStartMs = flushAt
    }
  }

  return {
    start(): void {
      if (!enabled || timer) return
      const interval = Math.max(10_000, Math.min(3_600_000, config?.exportIntervalMs ?? 60_000))
      timer = setInterval(() => {
        void flush()
      }, interval)
      timer.unref?.()
    },
    stop(): void {
      if (!timer) return
      clearInterval(timer)
      timer = null
    },
    flush
  }
}
