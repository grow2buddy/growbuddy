import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { buildApp } from '../src/app.js'
import type { AlertConfig, ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'
import { HttpMetrics } from '../src/observability/metrics.js'
import { RelayStats } from '../src/observability/relay-stats.js'
import { createAlertMonitor } from '../src/observability/alerts.js'
import type { RelayHub } from '../src/relay/hub.js'
import { createBackup } from '../scripts/backup.js'

const ADMIN_EMAIL = 'p2-admin@example.com'
const ADMIN_PASSWORD = 'p2-admin-password-123'
const cleanups: (() => Promise<void>)[] = []

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-admin-p2-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: 'p2-secret-p2-secret-p2-secret',
    allowRegistration: true,
    registrationInviteCode: '',
    allowedOrigins: [],
    adminUiDir: join(dataDir, 'admin-ui'),
    speech: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      scoreCoeff: 1.4,
      passScore: 90,
      maxSeconds: 55
    },
    ...overrides
  }
}

interface AppHandle {
  app: Awaited<ReturnType<typeof buildApp>>
  config: ServerConfig
}

async function createApp(overrides: Partial<ServerConfig> = {}): Promise<AppHandle> {
  const config = makeConfig(overrides)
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

function openRepo(config: ServerConfig): { db: ReturnType<typeof openDatabase>; repo: Repository } {
  const db = openDatabase(config.dbPath)
  return { db, repo: new Repository(db) }
}

async function login(app: AppHandle['app']): Promise<Record<string, string>> {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/api/login',
    payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
  })
  expect(response.statusCode).toBe(200)
  return { authorization: `Bearer ${(response.json() as { token: string }).token}` }
}

async function registerFamily(
  app: AppHandle['app'],
  email: string,
  familyName = '阶段二家庭',
  headers: Record<string, string> = {}
): Promise<{ token: string; familyId: string; deviceId: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    headers,
    payload: {
      email,
      password: 'password123',
      familyName,
      deviceName: '阶段二电脑',
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  expect(response.statusCode).toBe(200)
  return response.json() as { token: string; familyId: string; deviceId: string }
}

afterEach(async () => {
  while (cleanups.length) {
    const cleanup = cleanups.pop()
    if (cleanup) await cleanup()
  }
})

describe('admin 设备搜索', () => {
  it('支持设备 ID / 名称 / 令牌前缀 / IP / 家庭 ID，并强制分页 ≤50', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'search-device@example.com', '搜索家庭', {
      'x-client-version': '1.20.0',
      'x-client-platform': 'windows'
    })
    await registerFamily(handle.app, 'other@example.com', '另一个家庭')
    const auth = await login(handle.app)

    const detail = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}`,
      headers: auth
    })
    const prefix = (detail.json() as { family: { devices: Array<{ tokenHashPrefix: string }> } }).family
      .devices[0].tokenHashPrefix

    const cases = [
      family.deviceId,
      '阶段二电脑',
      prefix,
      '127.0.0.1',
      family.familyId
    ]
    for (const q of cases) {
      const response = await handle.app.inject({
        method: 'GET',
        url: `/admin/api/devices?q=${encodeURIComponent(q)}&page=1&pageSize=100`,
        headers: auth
      })
      expect(response.statusCode).toBe(200)
      const body = response.json() as {
        pageSize: number
        maxPageSize: number
        total: number
        items: Array<{ id: string; familyId: string; familyName: string; tokenHashPrefix: string }>
      }
      expect(body.pageSize).toBe(50)
      expect(body.maxPageSize).toBe(50)
      expect(body.total).toBeGreaterThanOrEqual(1)
      expect(body.items.some((item) => item.id === family.deviceId)).toBe(true)
      expect(body.items[0].familyId).toBeTruthy()
      expect(body.items[0].familyName).toBeTruthy()
      expect(body.items[0].tokenHashPrefix).toHaveLength(8)
    }

    // 关键词超长时截断到 64，不报错
    const longQuery = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/devices?q=${encodeURIComponent('长'.repeat(200))}`,
      headers: auth
    })
    expect(longQuery.statusCode).toBe(200)
    expect((longQuery.json() as { q: string }).q).toHaveLength(64)
  })

  it('未登录访问设备搜索返回 401', async () => {
    const handle = await createApp()
    const response = await handle.app.inject({ method: 'GET', url: '/admin/api/devices?q=x' })
    expect(response.statusCode).toBe(401)
  })
})

describe('admin 家庭用量', () => {
  it('只返回计数：最近同步、活跃设备、录音条数 / 字节、小芽对话轮数', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'usage@example.com', '用量家庭')
    const auth = await login(handle.app)

    const { db, repo } = openRepo(handle.config)
    repo.addSpeechRecording({
      id: 'rec_usage_1',
      familyId: family.familyId,
      deviceId: family.deviceId,
      refText: '静夜思全文不应出现在后台',
      size: 1000
    })
    repo.addSpeechRecording({
      id: 'rec_usage_2',
      familyId: family.familyId,
      deviceId: family.deviceId,
      refText: '春晓全文不应出现在后台',
      size: 2000
    })
    for (let i = 0; i < 3; i += 1) {
      repo.addVoiceTurn({
        id: `turn_${i}`,
        familyId: family.familyId,
        deviceId: family.deviceId,
        transcript: '孩子的对话正文不应出现在后台',
        reply: '小芽的回复正文不应出现在后台'
      })
    }
    db.close()

    const response = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/families/${family.familyId}/usage`,
      headers: auth
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      usage: {
        familyId: string
        lastSyncedAt: string | null
        activeDevices: number
        onlineDevices: number
        recordings: { count: number; bytes: number }
        voiceTurns: { count: number }
      }
    }
    expect(body.usage.familyId).toBe(family.familyId)
    expect(body.usage.lastSyncedAt).toBeTruthy()
    expect(body.usage.activeDevices).toBe(1)
    expect(body.usage.onlineDevices).toBe(0)
    expect(body.usage.recordings).toEqual({ count: 2, bytes: 3000 })
    expect(body.usage.voiceTurns).toEqual({ count: 3 })
    expect(response.body).not.toContain('静夜思')
    expect(response.body).not.toContain('春晓')
    expect(response.body).not.toContain('孩子的对话正文')
    expect(response.body).not.toContain('rec_usage_1')

    const missing = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/families/fam_not_exist/usage',
      headers: auth
    })
    expect(missing.statusCode).toBe(404)
  })
})

describe('admin 诊断日志过滤', () => {
  it('支持 level / topic / deviceId / q 组合过滤并带家庭名', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'diag-filter@example.com', '过滤家庭')
    const auth = await login(handle.app)

    const { db, repo } = openRepo(handle.config)
    repo.addDiagnosticLog({
      familyId: family.familyId,
      deviceId: family.deviceId,
      deviceName: '阶段二电脑',
      level: 'warn',
      topic: 'sync',
      message: '电脑未连接，稍后重试'
    })
    repo.addDiagnosticLog({
      familyId: family.familyId,
      deviceId: 'dev_mobile_1',
      deviceName: '宝贝手机',
      level: 'error',
      topic: 'redeem',
      message: '兑换请求未同步'
    })
    repo.addDiagnosticLog({
      familyId: family.familyId,
      deviceId: 'dev_mobile_1',
      deviceName: '宝贝手机',
      level: 'info',
      topic: 'app',
      message: '应用启动完成'
    })
    db.close()

    const byLevel = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/diagnostics/logs?level=warn',
      headers: auth
    })
    const levelBody = byLevel.json() as { total: number; items: Array<{ level: string; family_name: string }> }
    expect(levelBody.total).toBe(1)
    expect(levelBody.items[0].level).toBe('warn')
    expect(levelBody.items[0].family_name).toBe('过滤家庭')

    const byTopic = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/diagnostics/logs?topic=redeem',
      headers: auth
    })
    expect((byTopic.json() as { total: number }).total).toBe(1)

    const byDevice = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/diagnostics/logs?deviceId=dev_mobile_1',
      headers: auth
    })
    expect((byDevice.json() as { total: number }).total).toBe(2)

    const byKeyword = await handle.app.inject({
      method: 'GET',
      url: `/admin/api/diagnostics/logs?q=${encodeURIComponent('未同步')}`,
      headers: auth
    })
    expect((byKeyword.json() as { total: number }).total).toBe(1)

    const combined = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/diagnostics/logs?level=error&topic=redeem&deviceId=dev_mobile_1',
      headers: auth
    })
    expect((combined.json() as { total: number }).total).toBe(1)

    // 非法 level 不参与过滤，避免空结果误导
    const invalidLevel = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/diagnostics/logs?level=fatal',
      headers: auth
    })
    expect((invalidLevel.json() as { total: number }).total).toBe(3)
  })
})

describe('中继观测', () => {
  it('统计连接、消息与配对成功 / 失败，并暴露在线峰值', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'observe@example.com', '观测家庭')
    await handle.app.listen({ port: 0, host: '127.0.0.1' })
    const address = handle.app.server.address()
    const port = typeof address === 'object' && address ? address.port : 0

    const socket = await new Promise<WebSocket>((resolvePromise, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/v1/desktop/ws`, {
        headers: { Authorization: `Bearer ${family.token}` }
      })
      const timer = setTimeout(() => reject(new Error('websocket open timeout')), 5000)
      ws.on('open', () => {
        clearTimeout(timer)
        resolvePromise(ws)
      })
      ws.on('error', (error) => {
        clearTimeout(timer)
        reject(error)
      })
    })
    socket.send(JSON.stringify({ type: 'pong' }))
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 250))

    // 配对成功一次、失败一次
    const codeResponse = await handle.app.inject({
      method: 'POST',
      url: '/v1/family/pairing-code',
      headers: { authorization: `Bearer ${family.token}` }
    })
    const code = (codeResponse.json() as { code: string }).code
    const okPair = await handle.app.inject({
      method: 'POST',
      url: '/v1/pair',
      payload: { code, deviceName: '宝贝手机' }
    })
    expect(okPair.statusCode).toBe(200)
    const badPair = await handle.app.inject({
      method: 'POST',
      url: '/v1/pair',
      payload: { code: 'abc', deviceName: '失败手机' }
    })
    expect(badPair.statusCode).toBe(400)

    const auth = await login(handle.app)
    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/observability',
      headers: auth
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      relay: {
        connections: { current: number; peak: number; total: number }
        online: { families: number; devices: number; peakFamilies: number; peakDevices: number }
        messages: { received: number; sent: number; perMinute: { received: number; sent: number } }
        media: { totalBytes: number }
        pairing: { success: number; failure: number }
      }
      http: { requests: number; window: { p95Ms: number; errorRatePercent: number } }
      alerts: { enabled: boolean; lastAlerts: unknown[] }
    }
    expect(body.relay.connections.current).toBe(1)
    expect(body.relay.connections.peak).toBeGreaterThanOrEqual(1)
    expect(body.relay.online.families).toBe(1)
    expect(body.relay.online.peakFamilies).toBeGreaterThanOrEqual(1)
    expect(body.relay.messages.received).toBeGreaterThanOrEqual(1)
    expect(body.relay.messages.sent).toBeGreaterThanOrEqual(1)
    expect(body.relay.pairing.success).toBe(1)
    expect(body.relay.pairing.failure).toBe(1)
    expect(body.http.requests).toBeGreaterThan(0)
    expect(typeof body.http.window.p95Ms).toBe('number')
    expect(body.alerts.enabled).toBe(false)

    socket.close()
  })

  it('Ring 窗口只统计最近一分钟消息，重启即清零（新实例）', () => {
    let now = 1_000_000
    const stats = new RelayStats({ now: () => now, windowSeconds: 60 })
    stats.noteMessage('received')
    stats.noteMessage('sent')
    expect(stats.snapshot().messages.perMinute).toEqual({ received: 1, sent: 1 })
    now += 61_000
    expect(stats.snapshot().messages.perMinute).toEqual({ received: 0, sent: 0 })
    expect(stats.snapshot().messages.received).toBe(1)

    const fresh = new RelayStats()
    expect(fresh.snapshot().messages.received).toBe(0)
    expect(fresh.snapshot().connections.current).toBe(0)
  })
})

describe('告警最小实现', () => {
  const config: AlertConfig = {
    enabled: true,
    webhookUrl: 'https://hooks.example.com/growbuddy',
    intervalMs: 60_000,
    errorRateThreshold: 0.05,
    minRequests: 20,
    diskPercentThreshold: 85,
    onlineZero: false,
    cooldownMs: 30_000
  }

  it('5xx 率与磁盘超阈值各写一次结构化告警，冷却期内不重复，webhook 只推一次', async () => {
    let now = 10 * 60 * 1000
    const metrics = new HttpMetrics({ now: () => now })
    for (let i = 0; i < 25; i += 1) metrics.record('/v1/sync/manifest', 'GET', 500, 20)
    const warnings: Record<string, unknown>[] = []
    let webhookCalls = 0
    const monitor = createAlertMonitor({
      config,
      metrics,
      hub: { listOnline: () => [] } as unknown as RelayHub,
      dataDir: '/tmp',
      logger: { warn: (detail) => warnings.push(detail) },
      fetchImpl: (async () => {
        webhookCalls += 1
        return new Response('', { status: 200 })
      }) as typeof fetch,
      now: () => now,
      diskUsage: () => ({ percent: 91.5, freeBytes: 10, totalBytes: 100 })
    })

    const events = await monitor.check()
    expect(events.map((event) => event.kind)).toEqual(['http_5xx_rate', 'disk_usage'])
    expect(warnings).toHaveLength(2)
    expect(warnings[0].event).toBe('relay.alert')
    expect(webhookCalls).toBe(2)
    expect(monitor.snapshot().counts.http_5xx_rate).toBe(1)
    expect(monitor.snapshot().lastAlerts).toHaveLength(2)

    expect(await monitor.check()).toHaveLength(0)
    now += 31_000
    expect((await monitor.check()).map((event) => event.kind)).toEqual(['http_5xx_rate', 'disk_usage'])
    expect(webhookCalls).toBe(4)
  })

  it('在线设备为 0 在启动 5 分钟后告警，关闭开关后不告警', async () => {
    let now = 0
    const metrics = new HttpMetrics({ now: () => now })
    const base = {
      metrics,
      hub: { listOnline: () => [] } as unknown as RelayHub,
      dataDir: '/tmp',
      logger: { warn: () => undefined },
      now: () => now,
      diskUsage: () => null
    }
    const monitor = createAlertMonitor({
      ...base,
      config: { ...config, onlineZero: true, minRequests: 1_000_000, webhookUrl: '' }
    })
    expect(await monitor.check()).toHaveLength(0)
    now = 5 * 60 * 1000 + 1
    expect((await monitor.check()).map((event) => event.kind)).toEqual(['online_zero'])

    const disabled = createAlertMonitor({
      ...base,
      config: { ...config, enabled: false }
    })
    expect(await disabled.check()).toHaveLength(0)
  })
})

describe('备份', () => {
  it('数据库与 recordings/ 一起备，后台只读展示最近一次', async () => {
    const handle = await createApp()
    const family = await registerFamily(handle.app, 'backup@example.com', '备份家庭')
    const { db, repo } = openRepo(handle.config)
    repo.addSpeechRecording({
      id: 'rec_backup_1',
      familyId: family.familyId,
      deviceId: family.deviceId,
      refText: '备份用诗文',
      size: 12
    })
    db.close()

    const recordingDir = join(handle.config.dataDir, 'recordings', family.familyId)
    mkdirSync(recordingDir, { recursive: true })
    writeFileSync(join(recordingDir, 'rec_backup_1.wav'), Buffer.alloc(12, 1))

    const outDir = join(handle.config.dataDir, 'backups')
    const manifest = await createBackup({
      dataDir: handle.config.dataDir,
      dbPath: handle.config.dbPath,
      outDir,
      keep: 1
    })
    expect(manifest.totalBytes).toBeGreaterThan(0)
    expect(manifest.dbBytes).toBeGreaterThan(0)
    expect(manifest.recordingsBytes).toBe(12)
    expect(manifest.recordingsFiles).toBe(1)
    expect(manifest.path.startsWith(outDir)).toBe(true)

    const auth = await login(handle.app)
    const response = await handle.app.inject({
      method: 'GET',
      url: '/admin/api/backups',
      headers: auth
    })
    expect(response.statusCode).toBe(200)
    const body = response.json() as {
      latest: { createdAt: string; totalBytes: number; path: string; recordingsFiles: number } | null
      items: Array<{ path: string }>
      backupsDir: string
      restore: string
    }
    expect(body.latest?.path).toBe(manifest.path)
    expect(body.latest?.totalBytes).toBe(manifest.totalBytes)
    expect(body.latest?.recordingsFiles).toBe(1)
    expect(body.items).toHaveLength(1)
    expect(body.restore).toBe('cli')
    expect(response.body).not.toContain('rec_backup_1')
  })
})

describe('P1 收尾', () => {
  it('静态页面不再出现「未配置邀请码时」的旧 403 口径，审计对象类型含 user', async () => {
    const handle = await createApp({
      adminUiDir: resolve(dirname(fileURLToPath(import.meta.url)), '../admin-ui')
    })
    const script = await handle.app.inject({ method: 'GET', url: '/admin/app.js' })
    expect(script.statusCode).toBe(200)
    expect(script.body).not.toContain('未配置邀请码时')
    expect(script.body).toContain('一律返回 403')
    expect(script.body).toContain("'device', 'user'")
  })
})
