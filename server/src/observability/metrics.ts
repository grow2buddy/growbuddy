/**
 * 中继服务本地耗时指标。
 *
 * 只记录技术数据：路由模板、方法、状态码、耗时。不记录 URL 实际参数、
 * 家庭 / 设备标识或任何业务内容，因此可以直接在管理后台查询，不涉及新增上报。
 */

export interface HttpMetricSample {
  durationMs: number
  statusCode: number
  at: number
}

export interface RouteMetricSnapshot {
  method: string
  route: string
  /** 进程启动以来的累计请求数（不受样本窗口淘汰影响） */
  count: number
  errorCount: number
  clientErrorCount: number
  minMs: number
  maxMs: number
  avgMs: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  lastStatusCode: number | null
  lastAt: string | null
  /** 当前样本窗口内的请求数，P95 基于这些样本计算 */
  windowCount: number
}

export interface HttpMetricsSnapshot {
  startedAt: string
  uptimeMs: number
  window: {
    maxSamplesPerRoute: number
    routeCount: number
    sampleCount: number
  }
  totals: {
    requests: number
    errors: number
    clientErrors: number
  }
  routes: RouteMetricSnapshot[]
}

export interface HttpMetricsOptions {
  /** 每个路由保留的最近耗时样本数，默认 2048 */
  maxSamplesPerRoute?: number
  /** 最多保留多少个路由，防止异常路径把内存撑大，默认 200 */
  maxRoutes?: number
  /** 可注入时钟，便于测试 */
  now?: () => number
}

/** 最近一段时间内的聚合值；5xx 率与告警都用同一口径 */
export interface HttpWindowTotals {
  windowMs: number
  requests: number
  errors: number
  clientErrors: number
  errorRate: number
  p95Ms: number
  p99Ms: number
  /** 窗口内最近一次请求时间；用于区分「持续有流量」与「早期一次性尖峰」 */
  lastSampleAt: number | null
}

interface RouteState {
  method: string
  route: string
  samples: HttpMetricSample[]
  cursor: number
  count: number
  errorCount: number
  clientErrorCount: number
  lastStatusCode: number | null
  lastAt: number | null
}

export interface SnapshotQuery {
  route?: string
  method?: string
}

const DEFAULT_MAX_SAMPLES = 2048
const DEFAULT_MAX_ROUTES = 200
const MAX_ROUTE_LENGTH = 160

function round(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.round(value * 100) / 100
}

/** 最近秩百分位：样本为空返回 0，避免把“没有请求”误报成很快 */
export function percentile(values: number[], p: number): number {
  if (!values.length) return 0
  const ratio = Math.min(100, Math.max(0, p))
  const sorted = [...values].sort((a, b) => a - b)
  const rank = Math.min(sorted.length - 1, Math.max(0, Math.ceil((ratio / 100) * sorted.length) - 1))
  return round(sorted[rank])
}

function normalizeMethod(method: string): string {
  const text = (method || 'GET').trim().toUpperCase()
  return /^[A-Z]{1,12}$/.test(text) ? text : 'GET'
}

/**
 * 只接受路由模板（如 /v1/sync/part/:name）。
 * 超过长度或包含换行的输入统一折叠，避免把真实 URL 里的参数带进指标。
 */
function normalizeRoute(route: string | undefined): string {
  const text = (route ?? '').trim().replace(/\s+/g, '')
  if (!text) return 'unmatched'
  if (!text.startsWith('/')) return text.slice(0, MAX_ROUTE_LENGTH)
  return text.slice(0, MAX_ROUTE_LENGTH)
}

export class HttpMetrics {
  private readonly maxSamples: number
  private readonly maxRoutes: number
  private readonly now: () => number
  private readonly startedAtMs: number
  private readonly routes = new Map<string, RouteState>()

  constructor(options: HttpMetricsOptions = {}) {
    this.maxSamples = Math.max(1, Math.floor(options.maxSamplesPerRoute ?? DEFAULT_MAX_SAMPLES))
    this.maxRoutes = Math.max(1, Math.floor(options.maxRoutes ?? DEFAULT_MAX_ROUTES))
    this.now = options.now ?? Date.now
    this.startedAtMs = this.now()
  }

  record(route: string | undefined, method: string, statusCode: number, durationMs: number): void {
    const safeDuration = Number.isFinite(durationMs) ? Math.max(0, durationMs) : 0
    const safeStatus = Number.isFinite(statusCode) ? Math.floor(statusCode) : 0
    const key = `${normalizeMethod(method)} ${normalizeRoute(route)}`
    let state = this.routes.get(key)
    if (!state) {
      // 路由数量到上限后不再接收新 key，但仍然累计到 unmatched，保证总数不丢
      if (this.routes.size >= this.maxRoutes) {
        state = this.routes.get('GET unmatched')
        if (!state) {
          state = this.createState('GET', 'unmatched')
          this.routes.set('GET unmatched', state)
        }
      } else {
        state = this.createState(normalizeMethod(method), normalizeRoute(route))
        this.routes.set(key, state)
      }
    }

    state.count += 1
    if (safeStatus >= 500) state.errorCount += 1
    else if (safeStatus >= 400) state.clientErrorCount += 1
    state.lastStatusCode = safeStatus
    state.lastAt = this.now()

    const sample: HttpMetricSample = { durationMs: round(safeDuration), statusCode: safeStatus, at: state.lastAt }
    if (state.samples.length < this.maxSamples) {
      state.samples.push(sample)
    } else {
      state.samples[state.cursor] = sample
      state.cursor = (state.cursor + 1) % this.maxSamples
    }
  }

  snapshot(query: SnapshotQuery = {}): HttpMetricsSnapshot {
    const routeFilter = query.route?.trim()
    const methodFilter = query.method?.trim().toUpperCase()
    const routes: RouteMetricSnapshot[] = []
    let totalSamples = 0
    let requests = 0
    let errors = 0
    let clientErrors = 0

    for (const state of this.routes.values()) {
      if (routeFilter && state.route !== routeFilter) continue
      if (methodFilter && state.method !== methodFilter) continue
      requests += state.count
      errors += state.errorCount
      clientErrors += state.clientErrorCount
      const durations = state.samples.map((sample) => sample.durationMs)
      totalSamples += durations.length
      const sum = durations.reduce((acc, value) => acc + value, 0)
      routes.push({
        method: state.method,
        route: state.route,
        count: state.count,
        errorCount: state.errorCount,
        clientErrorCount: state.clientErrorCount,
        minMs: durations.length ? round(Math.min(...durations)) : 0,
        maxMs: durations.length ? round(Math.max(...durations)) : 0,
        avgMs: durations.length ? round(sum / durations.length) : 0,
        p50Ms: percentile(durations, 50),
        p95Ms: percentile(durations, 95),
        p99Ms: percentile(durations, 99),
        lastStatusCode: state.lastStatusCode,
        lastAt: state.lastAt ? new Date(state.lastAt).toISOString() : null,
        windowCount: durations.length
      })
    }

    routes.sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count
      return `${a.method} ${a.route}`.localeCompare(`${b.method} ${b.route}`)
    })

    return {
      startedAt: new Date(this.startedAtMs).toISOString(),
      uptimeMs: Math.max(0, this.now() - this.startedAtMs),
      window: {
        maxSamplesPerRoute: this.maxSamples,
        routeCount: this.routes.size,
        sampleCount: totalSamples
      },
      totals: { requests, errors, clientErrors },
      routes
    }
  }

  /** 最近 windowMs 的请求数、5xx 率与整体 P95 / P99；样本不足时按实际样本计算 */
  windowTotals(windowMs = 5 * 60 * 1000): HttpWindowTotals {
    const safeWindow = Math.max(1, Math.floor(windowMs))
    const cutoff = this.now() - safeWindow
    const durations: number[] = []
    let requests = 0
    let errors = 0
    let clientErrors = 0
    let lastSampleAt: number | null = null
    for (const state of this.routes.values()) {
      for (const sample of state.samples) {
        if (sample.at < cutoff) continue
        requests += 1
        if (sample.statusCode >= 500) errors += 1
        else if (sample.statusCode >= 400) clientErrors += 1
        durations.push(sample.durationMs)
        lastSampleAt = lastSampleAt === null ? sample.at : Math.max(lastSampleAt, sample.at)
      }
    }
    return {
      windowMs: safeWindow,
      requests,
      errors,
      clientErrors,
      errorRate: requests ? Math.round((errors / requests) * 10000) / 10000 : 0,
      p95Ms: percentile(durations, 95),
      p99Ms: percentile(durations, 99),
      lastSampleAt
    }
  }

  /** 当前窗口内的原始耗时样本，供 OTLP 直方图分桶；不进入管理后台 JSON */
  samplesByRoute(): Map<string, number[]> {
    const result = new Map<string, number[]>()
    for (const state of this.routes.values()) {
      result.set(
        `${state.method} ${state.route}`,
        state.samples.map((sample) => sample.durationMs)
      )
    }
    return result
  }

  reset(): void {
    this.routes.clear()
  }

  private createState(method: string, route: string): RouteState {
    return {
      method,
      route,
      samples: [],
      cursor: 0,
      count: 0,
      errorCount: 0,
      clientErrorCount: 0,
      lastStatusCode: null,
      lastAt: null
    }
  }
}
