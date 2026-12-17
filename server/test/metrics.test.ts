import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildApp } from '../src/app.js'
import type { ApmConfig, ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'
import { HttpMetrics, percentile } from '../src/observability/metrics.js'
import { buildOtlpMetricsPayload, createApmReporter } from '../src/observability/apm.js'

const ADMIN_EMAIL = 'metrics-admin@example.com'
const ADMIN_PASSWORD = 'metrics-admin-password'
const cleanups: (() => Promise<void>)[] = []

function makeConfig(): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-metrics-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: 'test-secret-test-secret-test-secret',
    allowRegistration: false,
    registrationInviteCode: '',
    allowedOrigins: [],
    adminUiDir: join(dataDir, 'admin-ui'),
    speech: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      scoreCoeff: 1.4,
      passScore: 60,
      maxSeconds: 90
    }
  }
}

async function createAppWithAdmin(): Promise<{
  app: Awaited<ReturnType<typeof buildApp>>
  config: ServerConfig
}> {
  const config = makeConfig()
  const db = openDatabase(config.dbPath)
  const repo = new Repository(db)
  const { hash, salt } = await hashPassword(ADMIN_PASSWORD)
  repo.createAdmin({ email: ADMIN_EMAIL, passwordHash: hash, passwordSalt: salt })
  db.close()

  const app = await buildApp(config)
  cleanups.push(async () => {
    await app.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
  return { app, config }
}

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

describe('中继本地耗时指标', () => {
  it('计算最近秩百分位', () => {
    expect(percentile([], 95)).toBe(0)
    expect(percentile([10], 95)).toBe(10)
    expect(percentile(Array.from({ length: 100 }, (_, index) => index + 1), 95)).toBe(95)
    expect(percentile([1, 2, 3, 4, 5], 50)).toBe(3)
  })

  it('按路由聚合耗时、错误数与 P95', () => {
    const metrics = new HttpMetrics()
    metrics.record('/v1/sync/manifest', 'GET', 200, 20)
    metrics.record('/v1/sync/manifest', 'GET', 200, 40)
    metrics.record('/v1/sync/manifest', 'GET', 500, 60)
    metrics.record('/v1/sync/ops', 'POST', 400, 10)

    const snapshot = metrics.snapshot()
    expect(snapshot.totals.requests).toBe(4)
    expect(snapshot.totals.errors).toBe(1)
    expect(snapshot.totals.clientErrors).toBe(1)

    const manifest = snapshot.routes.find((route) => route.route === '/v1/sync/manifest')
    expect(manifest?.count).toBe(3)
    expect(manifest?.errorCount).toBe(1)
    expect(manifest?.minMs).toBe(20)
    expect(manifest?.maxMs).toBe(60)
    expect(manifest?.p95Ms).toBe(60)

    const onlyPost = metrics.snapshot({ method: 'POST' })
    expect(onlyPost.routes.map((route) => route.route)).toEqual(['/v1/sync/ops'])
  })

  it('窗口只保留最近样本，但累计请求数不丢', () => {
    const metrics = new HttpMetrics({ maxSamplesPerRoute: 3 })
    for (const value of [1, 2, 100, 200, 300]) {
      metrics.record('/health', 'GET', 200, value)
    }
    const snapshot = metrics.snapshot()
    const health = snapshot.routes[0]
    expect(health.count).toBe(5)
    expect(health.windowCount).toBe(3)
    expect(health.minMs).toBe(100)
    expect(health.p95Ms).toBe(300)
  })

  it('未匹配路由统一折叠为 unmatched，不记录真实 URL', () => {
    const metrics = new HttpMetrics()
    metrics.record(undefined, 'get', 404, 1)
    const snapshot = metrics.snapshot()
    expect(snapshot.routes[0].route).toBe('unmatched')
    expect(snapshot.routes[0].method).toBe('GET')
  })
})

describe('可选 APM 接入', () => {
  const apmConfig: ApmConfig = {
    enabled: true,
    serviceName: 'growbuddy-relay',
    metricsEndpoint: 'https://apm.example.com/v1/metrics',
    exportIntervalMs: 60_000
  }

  it('默认关闭时不推送、不调用 fetch', async () => {
    const metrics = new HttpMetrics()
    metrics.record('/health', 'GET', 200, 12)
    let called = 0
    const reporter = createApmReporter({
      config: { ...apmConfig, enabled: false },
      metrics,
      logger: { info: () => undefined, warn: () => undefined },
      fetchImpl: (async () => {
        called += 1
        return new Response('', { status: 200 })
      }) as typeof fetch
    })
    const result = await reporter.flush()
    expect(result.enabled).toBe(false)
    expect(result.exported).toBe(false)
    expect(called).toBe(0)
  })

  it('打开后输出结构化摘要并推送只含技术字段的 OTLP payload', async () => {
    const metrics = new HttpMetrics()
    metrics.record('/v1/sync/manifest', 'GET', 200, 12)
    metrics.record('/v1/sync/manifest', 'GET', 500, 80)

    const summaries: Record<string, unknown>[] = []
    const requests: { url: string; body: string }[] = []
    const reporter = createApmReporter({
      config: apmConfig,
      metrics,
      logger: {
        info: (payload) => summaries.push(payload),
        warn: () => undefined
      },
      fetchImpl: (async (url: string | URL | Request, init?: RequestInit) => {
        requests.push({ url: String(url), body: String(init?.body ?? '') })
        return new Response('', { status: 200 })
      }) as typeof fetch
    })

    const result = await reporter.flush()
    expect(result.exported).toBe(true)
    expect(requests).toHaveLength(1)
    expect(summaries[0].event).toBe('relay.apm.snapshot')

    const payload = JSON.parse(requests[0].body) as Record<string, unknown>
    const text = JSON.stringify(payload)
    expect(text).toContain('relay.http.server.duration')
    expect(text).toContain('/v1/sync/manifest')
    expect(text).not.toMatch(/family|device|transcript|childName/i)

    const metricsPayload = (
      (payload.resourceMetrics as { scopeMetrics: { metrics: { histogram: { dataPoints: { bucketCounts: string[]; count: string }[] } }[] }[] }[])[0]
        .scopeMetrics[0].metrics[0]
    )
    expect(metricsPayload.histogram.dataPoints[0].count).toBe('2')
    expect(metricsPayload.histogram.dataPoints[0].bucketCounts).toHaveLength(12)
  })

  it('构造的 OTLP payload 不包含业务字段', () => {
    const metrics = new HttpMetrics()
    metrics.record('/health', 'GET', 200, 5)
    const snapshot = metrics.snapshot()
    const payload = buildOtlpMetricsPayload(snapshot, apmConfig, Date.now(), metrics.samplesByRoute())
    const text = JSON.stringify(payload)
    expect(text).toContain('/health')
    expect(text).not.toMatch(/family|device|child|transcript|reply/i)
  })
})

describe('管理后台指标查询', () => {
  it('未登录返回 401', async () => {
    const { app } = await createAppWithAdmin()
    const response = await app.inject({ method: 'GET', url: '/admin/api/metrics' })
    expect(response.statusCode).toBe(401)
  })

  it('登录后可查询关键接口 P95 与在线数', async () => {
    const { app } = await createAppWithAdmin()
    await app.inject({ method: 'GET', url: '/health' })
    await app.inject({ method: 'GET', url: '/health' })

    const login = await app.inject({
      method: 'POST',
      url: '/admin/api/login',
      payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
    })
    expect(login.statusCode).toBe(200)
    const token = (login.json() as { token: string }).token

    const response = await app.inject({
      method: 'GET',
      url: '/admin/api/metrics?route=/health',
      headers: { authorization: `Bearer ${token}` }
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      ok: boolean
      apm: { enabled: boolean }
      online: { families: number; devices: number }
      totals: { requests: number }
      routes: { route: string; count: number; p95Ms: number }[]
    }
    expect(body.ok).toBe(true)
    expect(body.apm.enabled).toBe(false)
    expect(body.online).toEqual({ families: 0, devices: 0 })
    expect(body.totals.requests).toBeGreaterThanOrEqual(2)
    const health = body.routes.find((route) => route.route === '/health')
    expect(health?.count).toBe(2)
    expect(health?.p95Ms).toBeGreaterThanOrEqual(0)
  })
})
