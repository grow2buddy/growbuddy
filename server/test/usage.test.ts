import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import WebSocket from 'ws'
import { buildApp, type BuildAppOptions } from '../src/app.js'
import { DEFAULT_USAGE_PRICES, type ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'
import { SoeError, type SoeEvaluateResult } from '../src/soe/client.js'
import type { FetchLike } from '../src/voice/tencent.js'
import {
  computeUsageCost,
  countMonths,
  formatCents,
  formatMicroYuan,
  parsePriceToMicroYuan,
  resolveUsagePricing,
  seedUsageSettings
} from '../src/usage/pricing.js'
import { UsageMeter, measureAsrAudio } from '../src/usage/metering.js'

/**
 * 云资源用量一期：计量口径、金额换算、后台接口、CSV 与改价审计。
 * 全部不联网：SOE 评测与腾讯云 ASR / TTS 都走注入的假实现。
 */

const ADMIN_EMAIL = 'usage-admin@example.com'
const ADMIN_PASSWORD = 'usage-admin-password-123'
const cleanups: (() => Promise<void>)[] = []

function makeConfig(overrides: Partial<ServerConfig> = {}): ServerConfig {
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-usage-'))
  return {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'test.db'),
    sessionSecret: 'usage-secret-usage-secret-usage',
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
    voice: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      asrEngine: '16k_zh',
      asrMaxSeconds: 55,
      ttsVoiceType: 502007,
      ttsSampleRate: 16000,
      ttsSpeed: -0.2,
      ttsVolume: 0,
      ratePerMinute: 20,
      moderation: false
    },
    ...overrides
  }
}

interface AppHandle {
  app: Awaited<ReturnType<typeof buildApp>>
  config: ServerConfig
}

/** 配好密钥的语音对话配置：用于计量路由的成功 / 失败 / 超时用例 */
function voiceOn(): NonNullable<ServerConfig['voice']> {
  return {
    enabled: true,
    secretId: 'AKIDvoice',
    secretKey: 'voiceSecret',
    appId: '1300000001',
    asrEngine: '16k_zh',
    asrMaxSeconds: 55,
    ttsVoiceType: 502007,
    ttsSampleRate: 16000,
    ttsSpeed: -0.2,
    ttsVolume: 0,
    ratePerMinute: 20,
    moderation: false
  }
}

async function createApp(
  overrides: Partial<ServerConfig> = {},
  options: BuildAppOptions = {}
): Promise<AppHandle> {
  const config = makeConfig(overrides)
  const db = openDatabase(config.dbPath)
  const repo = new Repository(db)
  const { hash, salt } = await hashPassword(ADMIN_PASSWORD)
  repo.createAdmin({ email: ADMIN_EMAIL, passwordHash: hash, passwordSalt: salt })
  db.close()
  const app = await buildApp(config, options)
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

async function login(app: AppHandle['app']): Promise<Record<string, string>> {
  const response = await app.inject({
    method: 'POST',
    url: '/admin/api/login',
    payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
  })
  expect(response.statusCode).toBe(200)
  return { authorization: `Bearer ${(response.json() as { token: string }).token}` }
}

/** 清空指定资源单价：空值表示未配置，不允许回落到出厂价 */
async function clearPrices(
  app: AppHandle['app'],
  auth: Record<string, string>,
  resources: string[]
): Promise<void> {
  const response = await app.inject({
    method: 'PATCH',
    url: '/admin/api/usage/settings',
    headers: auth,
    payload: { prices: Object.fromEntries(resources.map((resource) => [resource, ''])) }
  })
  expect(response.statusCode).toBe(200)
}

async function registerFamily(
  app: AppHandle['app'],
  email: string,
  familyName: string
): Promise<{ token: string; familyId: string; deviceId: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/auth/register',
    payload: {
      email,
      password: 'password123',
      familyName,
      deviceName: `${familyName}的电脑`,
      deviceId: `dev_${Math.random().toString(36).slice(2, 10)}`
    }
  })
  expect(response.statusCode).toBe(200)
  return response.json() as { token: string; familyId: string; deviceId: string }
}

function makeWav(dataBytes = 32_000): Buffer {
  const buffer = Buffer.alloc(44 + dataBytes)
  buffer.write('RIFF', 0, 'ascii')
  buffer.writeUInt32LE(36 + dataBytes, 4)
  buffer.write('WAVE', 8, 'ascii')
  buffer.write('fmt ', 12, 'ascii')
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(1, 22)
  buffer.writeUInt32LE(16_000, 24)
  buffer.writeUInt32LE(32_000, 28)
  buffer.writeUInt16LE(2, 32)
  buffer.writeUInt16LE(16, 34)
  buffer.write('data', 36, 'ascii')
  buffer.writeUInt32LE(dataBytes, 40)
  return buffer
}

function fakeFetch(handler: (payload: Record<string, unknown>, action: string) => unknown): {
  impl: FetchLike
  calls: { action: string; payload: Record<string, unknown> }[]
} {
  const calls: { action: string; payload: Record<string, unknown> }[] = []
  const impl: FetchLike = async (_url, init) => {
    const action = init.headers['X-TC-Action'] ?? ''
    const payload = JSON.parse(init.body) as Record<string, unknown>
    calls.push({ action, payload })
    const body = handler(payload, action)
    return { ok: true, status: 200, text: async () => JSON.stringify(body) }
  }
  return { impl, calls }
}

const SOE_RESULT: SoeEvaluateResult = {
  sessionId: 'session-usage',
  requestId: 'req-usage',
  score: 95,
  accuracy: 96,
  fluency: 0.9,
  completion: 1,
  status: 'Finished',
  words: [{ word: '床', accuracy: 95, matchTag: 0 }]
}

function todayRange(): string {
  const today = new Date().toISOString().slice(0, 10)
  return new URLSearchParams({ from: today, to: today }).toString()
}

/** 页面同款家庭筛选：服务端只返回 hash key，测试也用它过滤 */
async function usageFamilyKeyOf(
  app: AppHandle['app'],
  auth: Record<string, string>,
  familyName: string
): Promise<string> {
  const response = await app.inject({
    method: 'GET',
    url: `/admin/api/usage/families?q=${encodeURIComponent(familyName)}`,
    headers: auth
  })
  expect(response.statusCode).toBe(200)
  const body = response.json() as { items: { familyKey: string; familyName: string }[] }
  const item = body.items.find((entry) => entry.familyName === familyName)
  expect(item).toBeTruthy()
  return item!.familyKey
}

interface UsageBody {
  range: { from: string; to: string; days: number; months: number }
  resources: Array<{
    resource: string
    label: string
    unit: string
    unitLabel: string
    events: number
    calls: number
    seconds: number
    characters: number
    success: number
    failure: number
    timeout: number
    rate_limited: number
    not_configured: number
    cache_hits: number
    duration_missing: number
    price: { configured: boolean; cnyPerUnit: string | null; source: string }
    quota: { configured: boolean; perMonth: number | null; months: number; freeQuota: number | null }
    billableQuantity: number
    amountCents: number | null
    amountCny: string | null
  }>
  totals: {
    events: number
    calls: number
    seconds: number
    characters: number
    cache_hits: number
    duration_missing: number
    success: number
    failure: number
    timeout: number
    rate_limited: number
    not_configured: number
    amountCents: number | null
    amountCny: string | null
    amountComplete: boolean
  }
  families: Array<{
    familyKey: string
    familyName: string
    calls: number
    seconds: number
    characters: number
    cache_hits: number
    duration_missing: number
    success: number
    failure: number
    timeout: number
    rate_limited: number
    amountCents: number | null
    amountCny: string | null
    resources: Array<{
      resource: string
      calls: number
      seconds: number
      characters: number
      cache_hits: number
      duration_missing: number
      billableQuantity: number
      success: number
      failure: number
      timeout: number
      rate_limited: number
      amountCents: number | null
    }>
  }>
  ranking: Array<{ familyName: string; calls: number }>
  unavailable: string[]
  note: string
}

async function usageOf(
  app: AppHandle['app'],
  auth: Record<string, string>,
  query = todayRange()
): Promise<UsageBody> {
  const response = await app.inject({ method: 'GET', url: `/admin/api/usage?${query}`, headers: auth })
  expect(response.statusCode).toBe(200)
  return response.json() as UsageBody
}

function resourceOf(body: UsageBody, resource: string) {
  return body.resources.find((item) => item.resource === resource)
}

describe('金额换算与免费额度', () => {
  it('单价按元解析成整数微元，非法值返回 null', () => {
    expect(parsePriceToMicroYuan('0.6')).toBe(600_000)
    expect(parsePriceToMicroYuan('0.0005')).toBe(500)
    expect(parsePriceToMicroYuan('12')).toBe(12_000_000)
    expect(parsePriceToMicroYuan('1.2345678')).toBeNull()
    expect(parsePriceToMicroYuan('-1')).toBeNull()
    expect(parsePriceToMicroYuan('abc')).toBeNull()
    expect(parsePriceToMicroYuan('')).toBeNull()
  })

  it('金额对外是两位小数的元，内部是整数分', () => {
    expect(formatCents(60)).toBe('0.60')
    expect(formatCents(5)).toBe('0.05')
    expect(formatCents(1234)).toBe('12.34')
    expect(formatMicroYuan(600_000)).toBe('0.6')
    expect(formatMicroYuan(500)).toBe('0.0005')
    expect(formatMicroYuan(null)).toBe('')
  })

  it('免费额度按自然月覆盖数放大，并按家庭抵扣', () => {
    expect(countMonths('2026-12-01', '2026-12-31')).toBe(1)
    expect(countMonths('2026-11-20', '2026-12-02')).toBe(2)
    expect(countMonths('2026-10-31', '2026-12-01')).toBe(3)

    const rule = {
      resource: 'asr' as const,
      unitPriceMicroYuan: 500_000,
      quotaPerMonth: 10,
      priceSource: 'settings' as const,
      quotaSource: 'settings' as const
    }
    const cost = computeUsageCost(25, rule, 2)
    expect(cost.freeQuota).toBe(20)
    expect(cost.billableQuantity).toBe(5)
    expect(cost.amountCents).toBe(250)
    expect(cost.amountCny).toBe('2.50')
  })

  it('单价或额度未配置时只返回用量', () => {
    const noPrice = computeUsageCost(10, {
      resource: 'tts',
      unitPriceMicroYuan: null,
      quotaPerMonth: null,
      priceSource: 'none',
      quotaSource: 'none'
    }, 1)
    expect(noPrice.amountCents).toBeNull()
    expect(noPrice.freeQuota).toBeNull()
    expect(noPrice.billableQuantity).toBe(10)
  })

  it('无 env 时首次启动写入产品种子，来源 default，且只补齐缺失项', () => {
    const config = makeConfig({ usage: { prices: {}, quotas: {} } })
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    // 模拟老库里已有用户改过的 ASR 单价：种子只能补缺失项，不能覆盖
    repo.setSetting('usage.price.asr', '2000')

    seedUsageSettings(repo, config)

    const pricing = resolveUsagePricing(repo)
    // 产品价：SOE 0.01 / ASR 0.001 / 流式 0.02 / TTS 0.0001
    expect(formatMicroYuan(pricing.soe.unitPriceMicroYuan)).toBe('0.01')
    expect(formatMicroYuan(pricing.asr_stream.unitPriceMicroYuan)).toBe('0.02')
    expect(formatMicroYuan(pricing.tts.unitPriceMicroYuan)).toBe('0.0001')
    // 已有值保留，来源按后台配置
    expect(formatMicroYuan(pricing.asr.unitPriceMicroYuan)).toBe('0.002')
    expect(pricing.asr.priceSource).toBe('settings')
    // 出厂种子来源是 default，额度 0 也为 default
    expect(pricing.soe.priceSource).toBe('default')
    expect(pricing.tts.priceSource).toBe('default')
    expect(pricing.soe.quotaPerMonth).toBe(0)
    expect(pricing.soe.quotaSource).toBe('default')
    expect(repo.getSettingOrNull('usage.price.soe.source')).toBe('default')
    db.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
})

describe('计量基座', () => {
  it('老库启动时幂等补建 usage 表，已有数据保留', () => {
    const config = makeConfig()
    const legacy = openDatabase(config.dbPath)
    legacy
      .prepare('INSERT INTO families (id, name, created_at) VALUES (?, ?, ?)')
      .run('fam_legacy', '老家庭', '2026-01-01T00:00:00.000Z')
    legacy.exec('DROP TABLE usage_daily; DROP TABLE usage_events;')
    legacy.close()

    const upgraded = openDatabase(config.dbPath)
    const tables = (
      upgraded
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'usage_%' ORDER BY name")
        .all() as { name: string }[]
    ).map((row) => row.name)
    expect(tables).toEqual(['usage_daily', 'usage_events'])
    expect(upgraded.prepare('SELECT name FROM families WHERE id = ?').get('fam_legacy')).toMatchObject({
      name: '老家庭'
    })
    upgraded.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })

  it('早期只有 quantity 的用量表自动补 seconds / characters / duration_missing', () => {
    const config = makeConfig()
    const legacy = openDatabase(config.dbPath)
    legacy.exec(`
      DROP TABLE usage_daily;
      DROP TABLE usage_events;
      CREATE TABLE usage_events (
        id TEXT PRIMARY KEY, day TEXT NOT NULL, resource TEXT NOT NULL, family_id TEXT NOT NULL,
        device_id TEXT, outcome TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0,
        quantity INTEGER NOT NULL DEFAULT 0, cache_hit INTEGER NOT NULL DEFAULT 0,
        error_code TEXT, created_at TEXT NOT NULL
      );
      CREATE TABLE usage_daily (
        day TEXT NOT NULL, resource TEXT NOT NULL, family_id TEXT NOT NULL, outcome TEXT NOT NULL,
        event_count INTEGER NOT NULL DEFAULT 0, calls INTEGER NOT NULL DEFAULT 0,
        quantity INTEGER NOT NULL DEFAULT 0, cache_hits INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (day, resource, family_id, outcome)
      );
    `)
    legacy.close()

    const upgraded = openDatabase(config.dbPath)
    for (const table of ['usage_events', 'usage_daily']) {
      const columns = new Set(
        (upgraded.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((row) => row.name)
      )
      expect(columns.has('seconds')).toBe(true)
      expect(columns.has('characters')).toBe(true)
      expect(columns.has('duration_missing')).toBe(true)
    }
    upgraded.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })

  it('成功 / 失败 / 超时 / 限流按上游请求累加，未配置不计调用', async () => {
    const { app, config } = await createApp()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    const meter = new UsageMeter(repo)
    meter.record({ resource: 'soe', familyId: 'fam_demo', outcome: 'success', calls: 1 })
    meter.record({ resource: 'soe', familyId: 'fam_demo', outcome: 'failure', calls: 1 })
    meter.record({ resource: 'soe', familyId: 'fam_demo', outcome: 'timeout', calls: 1 })
    meter.record({ resource: 'soe', familyId: 'fam_demo', outcome: 'rate_limited', calls: 1 })
    meter.record({ resource: 'soe', familyId: 'fam_demo', outcome: 'not_configured' })

    const today = new Date().toISOString().slice(0, 10)
    const rows = repo.aggregateUsage({ from: today, to: today, resource: 'soe' })
    const total = rows.reduce(
      (sum, row) => ({
        calls: sum.calls + Number(row.calls),
        seconds: sum.seconds + Number(row.seconds),
        characters: sum.characters + Number(row.characters),
        events: sum.events + Number(row.event_count)
      }),
      { calls: 0, seconds: 0, characters: 0, events: 0 }
    )
    expect(total).toEqual({ calls: 4, seconds: 0, characters: 0, events: 5 })
    expect(rows.find((row) => row.outcome === 'rate_limited')?.calls).toBe(1)
    db.close()
  })

  it('缺时长 seconds=0、calls=1 并标记 duration_missing', () => {
    const config = makeConfig()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    const meter = new UsageMeter(repo)
    const measured = measureAsrAudio(Buffer.alloc(44))
    expect(measured).toEqual({ seconds: 0, durationMissing: true })
    meter.record({
      resource: 'asr',
      familyId: 'fam_demo',
      outcome: 'failure',
      calls: 1,
      seconds: measured.seconds,
      durationMissing: measured.durationMissing
    })

    const today = new Date().toISOString().slice(0, 10)
    const rows = repo.aggregateUsage({ from: today, to: today, resource: 'asr' })
    expect(rows[0].calls).toBe(1)
    expect(rows[0].seconds).toBe(0)
    expect(rows[0].duration_missing).toBe(1)
    db.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })

  it('计量写库失败只记资源名，日志不出现 familyId', () => {
    const warnings: unknown[] = []
    const broken = {
      addUsageEvent: () => {
        throw new Error('db down')
      }
    } as unknown as Repository
    const meter = new UsageMeter(broken, { warn: (payload) => warnings.push(payload) })
    expect(
      meter.record({ resource: 'soe', familyId: 'fam_secret', outcome: 'success', calls: 1 })
    ).toBe(false)

    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ resource: 'soe' })
    expect(JSON.stringify(warnings)).not.toContain('fam_secret')
  })

  it('流式 ASR 一次会话只记 1 次，重复 settle 不重复计数', async () => {
    const { app, config } = await createApp()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    const meter = new UsageMeter(repo)
    const { createStreamSessionMeter } = await import('../src/usage/metering.js')
    const session = createStreamSessionMeter(meter, { familyId: 'fam_demo' })
    session.success()
    session.success()
    session.fail('AsrStreamFailed')

    const today = new Date().toISOString().slice(0, 10)
    const rows = repo.aggregateUsage({ from: today, to: today, resource: 'asr_stream' })
    expect(rows.reduce((sum, row) => sum + Number(row.calls), 0)).toBe(1)
    expect(rows.reduce((sum, row) => sum + Number(row.event_count), 0)).toBe(1)
    db.close()
  })

  it('usage_events 与 usage_daily 都按 180 天清理', () => {
    const config = makeConfig()
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    const old = new Date(Date.now() - 200 * 24 * 60 * 60 * 1000).toISOString()
    const fresh = new Date().toISOString()
    repo.addUsageEvent({
      id: 'use_old',
      resource: 'soe',
      familyId: 'fam_demo',
      outcome: 'success',
      calls: 1,
      at: old
    })
    repo.addUsageEvent({
      id: 'use_fresh',
      resource: 'soe',
      familyId: 'fam_demo',
      outcome: 'success',
      calls: 1,
      at: fresh
    })

    const count = (table: string): number =>
      (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n
    expect(count('usage_events')).toBe(2)
    expect(count('usage_daily')).toBe(2)

    repo.cleanupUsageEvents(180)
    // 原始表与聚合表同步裁剪，不能只清一张
    expect(count('usage_events')).toBe(1)
    expect(count('usage_daily')).toBe(1)
    expect(
      (db.prepare('SELECT id FROM usage_events').get() as { id: string }).id
    ).toBe('use_fresh')
    db.close()
    rmSync(config.dataDir, { recursive: true, force: true })
  })
})

describe('SOE 评测计量', () => {
  it('未配置密钥落 not_configured，但不算调用', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'soe-off@example.com', '未配置家庭')
    const auth = await login(app)
    await clearPrices(app, auth, ['soe'])

    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${family.token}`, 'content-type': 'application/json' },
      payload: { refText: '床前明月光', audio: makeWav().toString('base64') }
    })
    expect(response.statusCode).toBe(503)

    const body = await usageOf(app, auth)
    const soe = resourceOf(body, 'soe')!
    expect(soe.calls).toBe(0)
    expect(soe.seconds).toBe(0)
    expect(soe.characters).toBe(0)
    expect(soe.not_configured).toBe(1)
    expect(soe.price.configured).toBe(false)
    expect(soe.amountCents).toBeNull()
  })

  it('成功、失败、超时都按 1 次上游请求计，参数校验失败不入库', async () => {
    let mode: 'ok' | 'fail' | 'timeout' = 'ok'
    const { app } = await createApp(
      {
        speech: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          scoreCoeff: 1.4,
          passScore: 90,
          maxSeconds: 55
        }
      },
      {
        speech: {
          evaluate: async () => {
            if (mode === 'fail') throw new SoeError(5002, '引擎忙')
            if (mode === 'timeout') throw new SoeError('Timeout', '超时')
            return SOE_RESULT
          }
        }
      }
    )
    const family = await registerFamily(app, 'soe-modes@example.com', '评测家庭')
    const auth = await login(app)
    const post = () =>
      app.inject({
        method: 'POST',
        url: '/v1/speech/poem-eval',
        headers: { authorization: `Bearer ${family.token}`, 'content-type': 'application/json' },
        payload: { refText: '床前明月光', audio: makeWav().toString('base64') }
      })

    expect((await post()).statusCode).toBe(200)
    mode = 'fail'
    expect((await post()).statusCode).toBe(502)
    mode = 'timeout'
    expect((await post()).statusCode).toBe(502)

    const before = await usageOf(app, auth)
    const soeBefore = resourceOf(before, 'soe')!
    expect(soeBefore.calls).toBe(3)
    expect(soeBefore.seconds).toBe(0)
    expect(soeBefore.characters).toBe(0)
    expect(soeBefore).toMatchObject({ success: 1, failure: 1, timeout: 1 })

    // 少一本诗文：客户端参数校验失败，不能混入用量
    const invalid = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${family.token}`, 'content-type': 'application/json' },
      payload: { refText: '', audio: makeWav().toString('base64') }
    })
    expect(invalid.statusCode).toBe(400)

    const after = await usageOf(app, auth)
    expect(resourceOf(after, 'soe')!.events).toBe(soeBefore.events)
  })

  it('超时单独归类，不被当作普通失败', async () => {
    const { app } = await createApp(
      {
        speech: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          scoreCoeff: 1.4,
          passScore: 90,
          maxSeconds: 55
        }
      },
      {
        speech: {
          evaluate: async () => {
            throw new SoeError('Timeout', '等太久了')
          }
        }
      }
    )
    const family = await registerFamily(app, 'soe-timeout@example.com', '超时家庭')
    const auth = await login(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${family.token}`, 'content-type': 'application/json' },
      payload: { refText: '静夜思', audio: makeWav().toString('base64') }
    })
    expect(response.statusCode).toBe(502)

    const body = await usageOf(app, auth)
    const soe = resourceOf(body, 'soe')!
    expect(soe.timeout).toBe(1)
    expect(soe.calls).toBe(1)
  })

  it('上游 RequestLimitExceeded 归类为 rate_limited，仍按 1 次调用计', async () => {
    const { app } = await createApp(
      {
        speech: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          scoreCoeff: 1.4,
          passScore: 90,
          maxSeconds: 55
        }
      },
      {
        speech: {
          evaluate: async () => {
            throw new SoeError('RequestLimitExceeded', '请求过于频繁')
          }
        }
      }
    )
    const family = await registerFamily(app, 'soe-limit@example.com', '评测限流家庭')
    const auth = await login(app)
    const response = await app.inject({
      method: 'POST',
      url: '/v1/speech/poem-eval',
      headers: { authorization: `Bearer ${family.token}`, 'content-type': 'application/json' },
      payload: { refText: '静夜思', audio: makeWav().toString('base64') }
    })
    expect(response.statusCode).toBe(502)

    const body = await usageOf(app, auth)
    const soe = resourceOf(body, 'soe')!
    expect(soe.rate_limited).toBe(1)
    expect(soe.failure).toBe(0)
    expect(soe.calls).toBe(1)
  })
})

describe('一句话 ASR 计量', () => {
  it('成功按音频秒数计费', async () => {
    const { impl } = fakeFetch(() => ({
      Response: { Result: '我读完书了', AudioDuration: 2000, RequestId: 'req-asr' }
    }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'asr-ok@example.com', '识别家庭')
    const auth = await login(app)

    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav(64_000).toString('base64') }
    })
    expect(response.statusCode).toBe(200)

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.calls).toBe(1)
    expect(asr.seconds).toBe(2)
    expect(asr.characters).toBe(0)
    expect(asr.unit).toBe('second')
    expect(asr.success).toBe(1)
  })

  it('上游超时按实际请求和秒数计，结果记为 timeout', async () => {
    const timeoutFetch: FetchLike = async () => {
      const error = new Error('aborted')
      error.name = 'AbortError'
      throw error
    }
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: timeoutFetch } })
    const family = await registerFamily(app, 'asr-timeout@example.com', '识别超时家庭')
    const auth = await login(app)

    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav(96_000).toString('base64') }
    })
    expect(response.statusCode).toBe(502)

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.calls).toBe(1)
    expect(asr.seconds).toBe(3)
    expect(asr.timeout).toBe(1)
  })

  it('取不到时长返回 422 且不可重试：按 1 次调用记，seconds=0 并标记 duration_missing', async () => {
    const { app } = await createApp({ voice: voiceOn() })
    const family = await registerFamily(app, 'asr-noduration@example.com', '缺时长家庭')
    const auth = await login(app)

    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      // 44 字节空 WAV：没有采样数据，算不出时长
      payload: { audio: makeWav(0).toString('base64') }
    })
    expect(response.statusCode).toBe(422)
    const payload = response.json() as {
      retryable: boolean
      duration_missing: boolean
      error: string
    }
    expect(payload.retryable).toBe(false)
    expect(payload.duration_missing).toBe(true)
    expect(payload.error).toContain('没有可用时长')

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.events).toBe(1)
    expect(asr.calls).toBe(1)
    expect(asr.seconds).toBe(0)
    expect(asr.duration_missing).toBe(1)
    // 缺时长金额按 0 秒计：没有单价时也是「—」，不会被伪造成 1 秒
    expect(body.totals.duration_missing).toBe(1)
  })

  it('本地频控也计 1 次调用并单独记 rate_limited，不重复计秒', async () => {
    const { impl } = fakeFetch(() => ({ Response: { Result: '好', AudioDuration: 1000 } }))
    const { app } = await createApp(
      {
        voice: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          asrEngine: '16k_zh',
          asrMaxSeconds: 55,
          ttsVoiceType: 502007,
          ttsSampleRate: 16000,
          ttsSpeed: -0.2,
          ttsVolume: 0,
          ratePerMinute: 1,
          moderation: false
        }
      },
      { voice: { fetchImpl: impl } }
    )
    const family = await registerFamily(app, 'asr-limit@example.com', '识别限流家庭')
    const auth = await login(app)
    const payload = { audio: makeWav().toString('base64') }

    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/voice/asr',
          headers: { authorization: `Bearer ${family.token}` },
          payload
        })
      ).statusCode
    ).toBe(200)
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/v1/voice/asr',
          headers: { authorization: `Bearer ${family.token}` },
          payload
        })
      ).statusCode
    ).toBe(429)

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    // 成功 1 次 + 本地频控拦下 1 次：两次都算上游调用尝试，限流单独归类
    expect(asr.calls).toBe(2)
    expect(asr.rate_limited).toBe(1)
    expect(asr.seconds).toBe(1)
  })

  it('未配置密钥时落 not_configured', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'asr-off@example.com', '识别未配置家庭')
    const auth = await login(app)

    const notConfigured = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav().toString('base64') }
    })
    expect(notConfigured.statusCode).toBe(503)

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.events).toBe(1)
    expect(asr.calls).toBe(0)
    expect(asr.seconds).toBe(0)
    expect(asr.not_configured).toBe(1)
  })

  it('没带录音属于参数校验，不落用量记录', async () => {
    const { app } = await createApp({ voice: voiceOn() })
    const family = await registerFamily(app, 'asr-blank@example.com', '识别空音频家庭')
    const auth = await login(app)

    const invalid = await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: {}
    })
    expect(invalid.statusCode).toBe(400)

    const body = await usageOf(app, auth)
    expect(resourceOf(body, 'asr')!.events).toBe(0)
  })
})

describe('TTS 计量', () => {
  it('成功按字符计费，缓存命中单独计数且不计费', async () => {
    const wav = makeWav(3200)
    const { impl, calls } = fakeFetch(() => ({
      Response: { Audio: wav.toString('base64'), RequestId: 'req-tts' }
    }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'tts-cache@example.com', '合成家庭')
    const auth = await login(app)

    const first = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { text: '打卡成功' }
    })
    expect(first.statusCode).toBe(200)
    expect((first.json() as { cached: boolean }).cached).toBe(false)

    const second = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { text: '打卡成功' }
    })
    expect((second.json() as { cached: boolean }).cached).toBe(true)
    expect(calls).toHaveLength(1)

    const body = await usageOf(app, auth)
    const tts = resourceOf(body, 'tts')!
    expect(tts.calls).toBe(1)
    expect(tts.seconds).toBe(0)
    expect(tts.characters).toBe(4)
    expect(tts.cache_hits).toBe(1)
    expect(tts.success).toBe(2)
  })

  it('多句合成失败时按已经发出的请求与字符累加', async () => {
    let count = 0
    const wav = makeWav(3200)
    const { impl } = fakeFetch(() => {
      count += 1
      if (count === 2) {
        return { Response: { Error: { Code: 'FailedOperation.InsufficientBalance', Message: 'balance' } } }
      }
      return { Response: { Audio: wav.toString('base64'), RequestId: 'req-tts' } }
    })
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'tts-fail@example.com', '合成失败家庭')
    const auth = await login(app)

    const longText = `第一句。${'啊'.repeat(118)}。第二句。`
    const response = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { text: longText }
    })
    expect(response.statusCode).toBe(502)

    const body = await usageOf(app, auth)
    const tts = resourceOf(body, 'tts')!
    // 按 120 字切句：第一句 4 字成功、第二句 119 字失败，按实际发出的请求计 2 次 / 123 字符
    expect(tts.calls).toBe(2)
    expect(tts.characters).toBe(123)
    expect(tts.failure).toBe(1)
  })

  it('未配置密钥时记录 not_configured，空文本不记录', async () => {
    const { app } = await createApp()
    const family = await registerFamily(app, 'tts-off@example.com', '合成未配置家庭')
    const auth = await login(app)

    const notConfigured = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { text: '你好' }
    })
    expect(notConfigured.statusCode).toBe(503)

    const body = await usageOf(app, auth)
    const tts = resourceOf(body, 'tts')!
    expect(tts.events).toBe(1)
    expect(tts.calls).toBe(0)
    expect(tts.characters).toBe(0)
    expect(tts.not_configured).toBe(1)
  })

  it('空文本属于参数校验，不落用量记录', async () => {
    const { app } = await createApp({ voice: voiceOn() })
    const family = await registerFamily(app, 'tts-blank@example.com', '合成空文本家庭')
    const auth = await login(app)

    const invalid = await app.inject({
      method: 'POST',
      url: '/v1/voice/tts',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { text: '   ' }
    })
    expect(invalid.statusCode).toBe(400)

    const body = await usageOf(app, auth)
    expect(resourceOf(body, 'tts')!.events).toBe(0)
  })
})

describe('流式 ASR 计量', () => {
  class FakeUpstream extends EventEmitter {
    readyState = 1
    readonly sent: (Buffer | string)[] = []
    send(data: Buffer | string): void {
      this.sent.push(data)
    }
    close(): void {
      this.readyState = 3
      this.emit('close')
    }
    reply(payload: unknown): void {
      this.emit('message', Buffer.from(JSON.stringify(payload), 'utf8'))
    }
  }

  async function connectStream(app: AppHandle['app'], token: string): Promise<WebSocket> {
    const address = await app.listen({ port: 0, host: '127.0.0.1' })
    const url = `${address.replace('http://', 'ws://')}/v1/voice/asr/stream`
    const client = new WebSocket(url, { headers: { authorization: `Bearer ${token}` } })
    // ready 可能在 open 回调之前就到，先挂监听再等 open
    const ready = new Promise<void>((resolve, reject) => {
      client.once('message', () => resolve())
      client.once('error', reject)
    })
    await new Promise<void>((resolve, reject) => {
      client.once('open', () => resolve())
      client.once('error', reject)
    })
    await ready
    return client
  }

  it('一次会话只计 1 次，成功与失败都不按分片累加', async () => {
    const upstream = new FakeUpstream()
    const { app } = await createApp(
      {
        voice: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          asrEngine: '16k_zh',
          asrMaxSeconds: 55,
          ttsVoiceType: 502007,
          ttsSampleRate: 16000,
          ttsSpeed: -0.2,
          ttsVolume: 0,
          ratePerMinute: 20,
          moderation: false
        }
      },
      { voice: { asrStreamSocketFactory: () => upstream as never } }
    )
    const family = await registerFamily(app, 'stream-ok@example.com', '流式家庭')
    const auth = await login(app)
    const client = await connectStream(app, family.token)

    await new Promise<void>((resolve) => {
      client.once('message', () => resolve())
      upstream.reply({ code: 0, final: 0, result: { voice_text_str: '我', index: 0 } })
      upstream.reply({ code: 0, final: 1, result: { voice_text_str: '我读完了。', index: 1 } })
    })
    client.close()

    const body = await usageOf(app, auth)
    const stream = resourceOf(body, 'asr_stream')!
    expect(stream.calls).toBe(1)
    expect(stream.seconds).toBe(0)
    expect(stream.characters).toBe(0)
    expect(stream.success).toBe(1)
  })

  it('上游错误也只记 1 次会话', async () => {
    const upstream = new FakeUpstream()
    const { app } = await createApp(
      {
        voice: {
          enabled: true,
          secretId: 'AKID',
          secretKey: 'secret',
          appId: '1300000001',
          asrEngine: '16k_zh',
          asrMaxSeconds: 55,
          ttsVoiceType: 502007,
          ttsSampleRate: 16000,
          ttsSpeed: -0.2,
          ttsVolume: 0,
          ratePerMinute: 20,
          moderation: false
        }
      },
      { voice: { asrStreamSocketFactory: () => upstream as never } }
    )
    const family = await registerFamily(app, 'stream-fail@example.com', '流式失败家庭')
    const auth = await login(app)
    const client = await connectStream(app, family.token)

    await new Promise<void>((resolve) => {
      client.once('message', () => resolve())
      upstream.reply({ code: 4002, message: '鉴权失败' })
    })
    client.close()

    const body = await usageOf(app, auth)
    const stream = resourceOf(body, 'asr_stream')!
    expect(stream.calls).toBe(1)
    expect(stream.failure).toBe(1)
  })
})

describe('对账样本', () => {
  it('家庭 A 单日 SOE 10 次 + ASR 120 秒 + 流式 3 会话 + TTS 100 字符（20 缓存）估算 0.29 元', async () => {
    // 产品固定单价（元 / 计费单位）：
    // SOE 0.01 元/次、一句话 ASR 0.001 元/秒、流式 ASR 0.02 元/会话、TTS 0.0001 元/字符
    // 计算：10×0.01 + 120×0.001 + 3×0.02 + (100-20)×0.0001
    //     = 0.10 + 0.12 + 0.06 + 0.008 → 四舍五入到分：0.10 + 0.12 + 0.06 + 0.01 = 0.29 元
    const { app, config } = await createApp()
    const familyA = await registerFamily(app, 'reconcile-a@example.com', '对账家庭 A')
    const familyB = await registerFamily(app, 'reconcile-b@example.com', '对账家庭 B')
    const auth = await login(app)
    const db = openDatabase(config.dbPath)
    const repo = new Repository(db)
    repo.setSetting('usage.price.soe', '10000')
    repo.setSetting('usage.price.asr', '1000')
    repo.setSetting('usage.price.asr_stream', '20000')
    repo.setSetting('usage.price.tts', '100')

    const day = new Date().toISOString().slice(0, 10)
    const meter = new UsageMeter(repo, undefined, () => `${day}T10:00:00.000Z`)
    for (let i = 0; i < 10; i += 1) {
      meter.record({ resource: 'soe', familyId: familyA.familyId, outcome: 'success', calls: 1 })
    }
    meter.record({
      resource: 'asr',
      familyId: familyA.familyId,
      outcome: 'success',
      calls: 1,
      seconds: 120
    })
    for (let i = 0; i < 3; i += 1) {
      meter.record({ resource: 'asr_stream', familyId: familyA.familyId, outcome: 'success', calls: 1 })
    }
    // 100 字符里 20 字符命中缓存：calls / characters 只记实际发到上游的 80 字符
    meter.record({
      resource: 'tts',
      familyId: familyA.familyId,
      outcome: 'success',
      calls: 1,
      characters: 80
    })
    meter.record({
      resource: 'tts',
      familyId: familyA.familyId,
      outcome: 'success',
      cacheHit: true
    })
    db.close()

    const body = await usageOf(app, auth)
    const soe = resourceOf(body, 'soe')!
    const asr = resourceOf(body, 'asr')!
    const stream = resourceOf(body, 'asr_stream')!
    const tts = resourceOf(body, 'tts')!

    expect(soe.calls).toBe(10)
    expect(soe.amountCents).toBe(10)
    expect(asr.calls).toBe(1)
    expect(asr.seconds).toBe(120)
    expect(asr.amountCents).toBe(12)
    expect(stream.calls).toBe(3)
    expect(stream.amountCents).toBe(6)
    expect(tts.calls).toBe(1)
    expect(tts.characters).toBe(80)
    expect(tts.cache_hits).toBe(1)
    // 80×0.0001 = 0.008 元 = 0.8 分，四舍五入到 1 分；显式钉住舍入口径
    expect(tts.amountCents).toBe(1)
    expect(tts.amountCny).toBe('0.01')

    const familyRow = body.families.find((item) => item.familyName === '对账家庭 A')!
    expect(familyRow.amountCents).toBe(29)
    expect(familyRow.amountCny).toBe('0.29')
    // 对账输出：便于 CI 直接看到单价与结果
    console.log(
      `[reconcile] SOE 10×0.01 + ASR 120×0.001 + stream 3×0.02 + TTS 80×0.0001 = 0.10 + 0.12 + 0.06 + 0.01 = ${familyRow.amountCny} CNY`
    )
    expect(familyRow.calls).toBe(15)
    expect(familyRow.seconds).toBe(120)
    expect(familyRow.characters).toBe(80)
    expect(familyRow.cache_hits).toBe(1)

    // 总量 = 家庭行之和，且四类资源金额相加也是 0.29 元
    expect(body.totals.amountCents).toBe(29)
    expect(body.totals.amountCny).toBe('0.29')
    expect(body.totals.amountCents).toBe(body.families.reduce((sum, item) => sum + (item.amountCents ?? 0), 0))
    expect(body.totals.amountCents).toBe(
      body.resources.reduce((sum, item) => sum + (item.amountCents ?? 0), 0)
    )
    expect(body.totals.calls).toBe(15)
    expect(body.totals.seconds).toBe(120)
    expect(body.totals.characters).toBe(80)
    expect(body.totals.cache_hits).toBe(1)
    expect(body.totals.duration_missing).toBe(0)

    // 再加一个家庭 B 的 1 次 SOE：总量 = 家庭行之和，A 行仍是 0.29
    const db2 = openDatabase(config.dbPath)
    new Repository(db2).addUsageEvent({
      id: 'use_reconcile_b',
      resource: 'soe',
      familyId: familyB.familyId,
      outcome: 'success',
      calls: 1,
      at: `${day}T11:00:00.000Z`
    })
    db2.close()
    const withB = await usageOf(app, auth)
    expect(withB.families.find((item) => item.familyName === '对账家庭 A')?.amountCents).toBe(29)
    expect(withB.totals.amountCents).toBe(30)
    expect(withB.totals.amountCents).toBe(
      withB.families.reduce((sum, item) => sum + (item.amountCents ?? 0), 0)
    )
  })
})

describe('后台云资源接口', () => {
  it('未登录一律 401', async () => {
    const { app } = await createApp()
    for (const [method, url] of [
      ['GET', '/admin/api/usage'],
      ['GET', '/admin/api/usage/settings'],
      ['PATCH', '/admin/api/usage/settings'],
      ['GET', '/admin/api/usage/export']
    ] as const) {
      const response = await app.inject({ method, url })
      expect(response.statusCode).toBe(401)
    }
  })

  it('返回总量、家庭明细与排行，且不泄露业务内容', async () => {
    const { impl } = fakeFetch(() => ({
      Response: { Result: '我读完书了', AudioDuration: 1000 }
    }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const familyA = await registerFamily(app, 'family-a@example.com', '小明的家')
    const familyB = await registerFamily(app, 'family-b@example.com', '小红的家')
    const auth = await login(app)

    for (const family of [familyA, familyB]) {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/voice/asr',
        headers: { authorization: `Bearer ${family.token}` },
        payload: { audio: makeWav().toString('base64') }
      })
      expect(response.statusCode).toBe(200)
    }

    const body = await usageOf(app, auth)
    expect(body.totals.calls).toBe(2)
    expect(body.families).toHaveLength(2)
    expect(body.families.map((item) => item.familyName).sort()).toEqual(['小明的家', '小红的家'])
    expect(body.ranking).toHaveLength(2)
    expect(body.unavailable).toContain('LLM')
    expect(body.unavailable).toContain('存储')
    expect(body.unavailable).toContain('带宽')

    const text = JSON.stringify(body)
    expect(text).not.toContain('我读完书了')
    expect(text).not.toContain('family-a@example.com')
    expect(text).not.toContain('token')

    const familyKey = await usageFamilyKeyOf(app, auth, '小明的家')
    const filtered = await usageOf(
      app,
      auth,
      new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(todayRange())), familyKey }).toString()
    )
    expect(filtered.families).toHaveLength(1)
    expect(filtered.families[0].familyName).toBe('小明的家')
    expect(filtered.families[0].familyKey).toBe(familyKey)
    expect(filtered.families[0]).not.toHaveProperty('familyId')

    // 计费字段必须分列，不能只给合并后的用量
    for (const key of [
      'calls',
      'seconds',
      'characters',
      'success',
      'failure',
      'timeout',
      'rate_limited',
      'cache_hits',
      'duration_missing'
    ]) {
      expect(filtered.resources[0]).toHaveProperty(key)
    }
    expect(filtered.resources[0]).not.toHaveProperty('quantity')
    for (const key of ['calls', 'seconds', 'characters', 'success', 'failure', 'timeout', 'rate_limited', 'cache_hits']) {
      expect(filtered.totals).toHaveProperty(key)
    }

    const ttsOnly = await usageOf(
      app,
      auth,
      new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(todayRange())), resource: 'tts' }).toString()
    )
    expect(ttsOnly.resources.map((item) => item.resource)).toEqual(['tts'])
    expect(ttsOnly.totals.calls).toBe(0)
  })

  it('日期与资源参数非法时返回 400', async () => {
    const { app } = await createApp()
    const auth = await login(app)
    const cases = [
      'from=2026-12-31&to=2026-12-01',
      'from=not-a-date',
      'resource=llm',
      'from=2020-01-01&to=2026-12-31'
    ]
    for (const query of cases) {
      const response = await app.inject({ method: 'GET', url: `/admin/api/usage?${query}`, headers: auth })
      expect(response.statusCode).toBe(400)
    }
  })

  it('CSV 固定 9 列、带 BOM、不含 ID 与业务文本', async () => {
    const { impl } = fakeFetch(() => ({ Response: { Result: '秘密内容', AudioDuration: 1000 } }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'csv@example.com', '导出家庭')
    const auth = await login(app)
    await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav().toString('base64') }
    })

    const response = await app.inject({
      method: 'GET',
      url: `/admin/api/usage/export?${todayRange()}`,
      headers: auth
    })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toContain('text/csv')
    expect(response.body.startsWith('\uFEFF')).toBe(true)
    expect(response.body).toContain(
      'date,resource,family_name,calls,seconds,duration_missing,characters,billable,amount_cny'
    )
    const today = new Date().toISOString().slice(0, 10)
    expect(response.body).toContain(`${today},asr,导出家庭,1,1,0,0,1,0.00`)
    expect(response.body).not.toContain(',quantity')
    expect(response.body).not.toContain('秘密内容')
    // 隐私红线：CSV 不出现任何原始家庭 ID
    expect(response.body).not.toContain(family.familyId)
    expect(response.body).not.toMatch(/fam_[a-z0-9]/i)

    // 与 API / 家庭筛选一致：按 hash key 过滤后仍然只有这一行
    const familyKey = await usageFamilyKeyOf(app, auth, '导出家庭')
    const filtered = await app.inject({
      method: 'GET',
      url: `/admin/api/usage/export?${todayRange()}&familyKey=${familyKey}`,
      headers: auth
    })
    expect(filtered.statusCode).toBe(200)
    expect(filtered.body).toContain('导出家庭')
    expect(filtered.body).not.toContain('另一个家庭')
  })

  it('改价与免费额度写审计，金额按整数分返回', async () => {
    const { impl } = fakeFetch(() => ({ Response: { Result: '好', AudioDuration: 2000 } }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'price@example.com', '计费家庭')
    const auth = await login(app)
    await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav(64_000).toString('base64') }
    })

    const patch = await app.inject({
      method: 'PATCH',
      url: '/admin/api/usage/settings',
      headers: auth,
      payload: { prices: { asr: '0.5' }, quotas: { asr: 1 } }
    })
    expect(patch.statusCode).toBe(200)
    const patched = patch.json() as {
      changed: string[]
      resources: Array<{ resource: string; priceCnyPerUnit: string | null; quotaPerMonth: number }>
    }
    expect(patched.changed).toContain('price.asr')
    expect(patched.changed).toContain('quota.asr')
    expect(patched.resources.find((item) => item.resource === 'asr')?.priceCnyPerUnit).toBe('0.5')

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.price.configured).toBe(true)
    expect(asr.quota.freeQuota).toBe(1)
    expect(asr.billableQuantity).toBe(1)
    // 2 秒 - 1 秒免费 = 1 秒 × 0.5 元 = 0.50 元 = 50 分
    expect(asr.amountCents).toBe(50)
    expect(asr.amountCny).toBe('0.50')

    const actions = await app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=update_usage_pricing',
      headers: auth
    })
    expect(actions.statusCode).toBe(200)
    const items = (actions.json() as { items: Array<{ action: string; detail: string }> }).items
    expect(items).toHaveLength(1)
    expect(items[0].action).toBe('update_usage_pricing')
    const detail = JSON.parse(items[0].detail) as {
      changed: string[]
      before: Record<string, unknown>
      after: Record<string, unknown>
    }
    expect(detail.changed).toContain('price.asr')
    expect(detail.after['price.asr']).toBe('0.5')
    expect(detail.after['quota.asr']).toBe(1)

    // 非法单价格式直接 400，不写审计
    const invalid = await app.inject({
      method: 'PATCH',
      url: '/admin/api/usage/settings',
      headers: auth,
      payload: { prices: { asr: '1.2345678' } }
    })
    expect(invalid.statusCode).toBe(400)
  })

  it('从 env 初值改价时审计 before 记录生效值', async () => {
    const { app } = await createApp({
      usage: {
        prices: { ...DEFAULT_USAGE_PRICES },
        quotas: { soe: '0', asr: '0', asr_stream: '0', tts: '0' }
      }
    })
    const auth = await login(app)

    const initial = await app.inject({
      method: 'GET',
      url: '/admin/api/usage/settings',
      headers: auth
    })
    const asrInitial = (
      initial.json() as { resources: Array<{ resource: string; priceCnyPerUnit: string | null; priceSource: string }> }
    ).resources.find((item) => item.resource === 'asr')!
    expect(asrInitial.priceCnyPerUnit).toBe('0.001')
    // env 只作为首次种子，来源标记为 env
    expect(asrInitial.priceSource).toBe('env')

    const patch = await app.inject({
      method: 'PATCH',
      url: '/admin/api/usage/settings',
      headers: auth,
      payload: { prices: { asr: '0.002' } }
    })
    expect(patch.statusCode).toBe(200)

    const actions = await app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=update_usage_pricing',
      headers: auth
    })
    const items = (actions.json() as { items: Array<{ detail: string }> }).items
    const detail = JSON.parse(items[0].detail) as {
      before: Record<string, unknown>
      after: Record<string, unknown>
    }
    expect(detail.before['price.asr']).toBe('0.001')
    expect(detail.after['price.asr']).toBe('0.002')
  })

  it('无 env 首次启动的初始状态：产品价来源 default，免费额度 0 也是 default', async () => {
    const { app } = await createApp()
    const auth = await login(app)
    const response = await app.inject({
      method: 'GET',
      url: '/admin/api/usage/settings',
      headers: auth
    })
    const rows = (
      response.json() as {
        resources: Array<{
          resource: string
          priceCnyPerUnit: string | null
          priceSource: string
          quotaPerMonth: number
          quotaSource: string
        }>
      }
    ).resources
    const expected: Record<string, string> = {
      soe: '0.01',
      asr: '0.001',
      asr_stream: '0.02',
      tts: '0.0001'
    }
    for (const row of rows) {
      expect(row.priceCnyPerUnit).toBe(expected[row.resource])
      expect(row.priceSource).toBe('default')
      expect(row.quotaPerMonth).toBe(0)
      expect(row.quotaSource).toBe('default')
    }
  })

  it('清空后为 null 且页面显示「—」，重启不会被种子重新写回', async () => {
    const config = makeConfig()
    const seedDb = openDatabase(config.dbPath)
    const seedRepo = new Repository(seedDb)
    const { hash, salt } = await hashPassword(ADMIN_PASSWORD)
    seedRepo.createAdmin({ email: ADMIN_EMAIL, passwordHash: hash, passwordSalt: salt })
    seedDb.close()

    const first = await buildApp(config)
    const auth1 = await login(first)
    await clearPrices(first, auth1, ['soe', 'asr', 'asr_stream', 'tts'])
    const cleared = await first.inject({
      method: 'GET',
      url: '/admin/api/usage/settings',
      headers: auth1
    })
    const clearedRows = (
      cleared.json() as {
        resources: Array<{ priceCnyPerUnit: string | null; priceSource: string; quotaPerMonth: number }>
      }
    ).resources
    for (const row of clearedRows) {
      expect(row.priceCnyPerUnit).toBeNull()
      expect(row.priceSource).toBe('none')
    }
    const clearedUsage = await usageOf(first, auth1)
    expect(clearedUsage.resources.every((item) => !item.price.configured)).toBe(true)
    expect(clearedUsage.totals.amountCny).toBeNull()
    await first.close()

    // 同一 DB 重新启动：种子只能补缺失项，不能把清空值重新写回
    const second = await buildApp(config)
    cleanups.push(async () => {
      await second.close()
      rmSync(config.dataDir, { recursive: true, force: true })
    })
    const auth2 = await login(second)
    const restarted = await second.inject({
      method: 'GET',
      url: '/admin/api/usage/settings',
      headers: auth2
    })
    const restartedRows = (
      restarted.json() as {
        resources: Array<{ priceCnyPerUnit: string | null; priceSource: string; quotaPerMonth: number }>
      }
    ).resources
    for (const row of restartedRows) {
      expect(row.priceCnyPerUnit).toBeNull()
      expect(row.priceSource).toBe('none')
    }
    const restartedUsage = await usageOf(second, auth2)
    expect(restartedUsage.resources.every((item) => !item.price.configured)).toBe(true)
    expect(restartedUsage.totals.amountCny).toBeNull()
  })

  it('清空后恢复配置，来源变回 settings', async () => {
    const { app } = await createApp()
    const auth = await login(app)
    await clearPrices(app, auth, ['asr'])
    await app.inject({
      method: 'PATCH',
      url: '/admin/api/usage/settings',
      headers: auth,
      payload: { prices: { asr: '0.001' }, quotas: { asr: 10 } }
    })

    const response = await app.inject({
      method: 'GET',
      url: '/admin/api/usage/settings',
      headers: auth
    })
    const asr = (
      response.json() as {
        resources: Array<{
          resource: string
          priceCnyPerUnit: string | null
          priceSource: string
          quotaPerMonth: number
          quotaSource: string
        }>
      }
    ).resources.find((item) => item.resource === 'asr')!
    expect(asr.priceCnyPerUnit).toBe('0.001')
    expect(asr.priceSource).toBe('settings')
    expect(asr.quotaPerMonth).toBe(10)
    expect(asr.quotaSource).toBe('settings')
  })

  it('清空与恢复的审计原文：after 等于实际生效值，清空记 null', async () => {
    const { app } = await createApp()
    const auth = await login(app)
    await clearPrices(app, auth, ['asr'])
    await app.inject({
      method: 'PATCH',
      url: '/admin/api/usage/settings',
      headers: auth,
      payload: { prices: { asr: '0.001' } }
    })

    const actions = await app.inject({
      method: 'GET',
      url: '/admin/api/actions?action=update_usage_pricing',
      headers: auth
    })
    const details = (
      actions.json() as { items: Array<{ detail: string }> }
    ).items.map(
      (item) =>
        JSON.parse(item.detail) as {
          changed: string[]
          before: Record<string, unknown>
          after: Record<string, unknown>
        }
    )
    const clearDetail = details.find((detail) => detail.after['price.asr'] === null)
    const restoreDetail = details.find((detail) => detail.after['price.asr'] === '0.001')
    expect(clearDetail).toBeTruthy()
    expect(clearDetail!.before['price.asr']).toBe('0.001')
    expect(clearDetail!.after['price.asr']).toBeNull()
    expect(restoreDetail).toBeTruthy()
    expect(restoreDetail!.before['price.asr']).toBeNull()
    expect(restoreDetail!.after['price.asr']).toBe('0.001')
    expect(clearDetail!.changed).toContain('price.asr')
    expect(restoreDetail!.changed).toContain('price.asr')
  })

  it('未配置单价时只显示用量，不显示金额', async () => {
    const { impl } = fakeFetch(() => ({ Response: { Result: '好', AudioDuration: 1000 } }))
    const { app } = await createApp({ voice: voiceOn() }, { voice: { fetchImpl: impl } })
    const family = await registerFamily(app, 'noprice@example.com', '无单价家庭')
    const auth = await login(app)
    await clearPrices(app, auth, ['asr'])
    await app.inject({
      method: 'POST',
      url: '/v1/voice/asr',
      headers: { authorization: `Bearer ${family.token}` },
      payload: { audio: makeWav().toString('base64') }
    })

    const body = await usageOf(app, auth)
    const asr = resourceOf(body, 'asr')!
    expect(asr.calls).toBe(1)
    expect(asr.price.configured).toBe(false)
    expect(asr.amountCents).toBeNull()
    expect(body.totals.amountComplete).toBe(false)
    expect(body.totals.amountCny).toBeNull()

    // CSV 未配置金额显示「—」，不是 0；且不带 familyId
    const csv = await app.inject({
      method: 'GET',
      url: `/admin/api/usage/export?${todayRange()}`,
      headers: auth
    })
    expect(csv.statusCode).toBe(200)
    expect(csv.body).toContain(',—')
    expect(csv.body).not.toContain(family.familyId)
  })
})
