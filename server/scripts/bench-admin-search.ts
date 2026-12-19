/**
 * 管理后台搜索性能基准（可复跑）：
 *   npx tsx scripts/bench-admin-search.ts --families 10000 --devices 30000
 *   npx tsx scripts/bench-admin-search.ts --json /tmp/admin-search-perf.json
 *
 * 做法：在临时目录造 1 万家庭 / 3 万设备，然后通过真实 HTTP 注入
 * 反复请求 GET /admin/api/devices?q=...，按查询类别统计 P50 / P95 / P99。
 * 默认 P95 阈值 500ms，超过时进程退出码为 1。临时库结束后删除，不碰 DATA_DIR。
 */
import { createHash } from 'node:crypto'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { performance } from 'node:perf_hooks'
import Database from 'better-sqlite3'
import { buildApp } from '../src/app.js'
import type { ServerConfig } from '../src/config.js'
import { openDatabase } from '../src/db/index.js'
import { Repository } from '../src/db/repository.js'
import { hashPassword } from '../src/auth/password.js'

const ADMIN_EMAIL = 'bench-admin@example.com'
const ADMIN_PASSWORD = 'bench-admin-password'

interface Args {
  families: number
  devices: number
  diagnostics: number
  samples: number
  runs: number
  warmup: number
  thresholdMs: number
  json?: string
  keepData: boolean
}

function parseArgs(argv: string[]): Args {
  const value = (name: string, fallback: number): number => {
    const index = argv.indexOf(name)
    if (index < 0) return fallback
    const parsed = Number(argv[index + 1])
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
  }
  const jsonIndex = argv.indexOf('--json')
  return {
    families: value('--families', 10000),
    devices: value('--devices', 30000),
    diagnostics: value('--diagnostics', 100000),
    samples: value('--samples', 3000),
    runs: value('--runs', 3),
    warmup: value('--warmup', 100),
    thresholdMs: value('--threshold-ms', 500),
    json: jsonIndex >= 0 ? argv[jsonIndex + 1] : undefined,
    keepData: argv.includes('--keep-data')
  }
}

function hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function seed(db: Database.Database, families: number, devices: number, diagnostics: number): void {
  const now = Date.UTC(2026, 0, 1)
  const insertFamily = db.prepare('INSERT INTO families (id, name, created_at, primary_desktop_id) VALUES (?, ?, ?, ?)')
  const insertUser = db.prepare(
    'INSERT INTO users (id, family_id, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  )
  const insertDevice = db.prepare(
    `INSERT INTO devices (id, family_id, user_id, kind, name, token_hash, created_at, last_seen_at, revoked, app_version, platform, last_ip)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
  const insertLog = db.prepare(
    `INSERT INTO diagnostic_logs (id, family_id, device_id, device_name, app_version, platform, level, topic, message, extra, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`
  )
  const desktopCount = Math.min(families, devices)
  const perFamily = Math.max(1, Math.ceil(devices / Math.max(1, families)))
  const tx = db.transaction(() => {
    for (let i = 0; i < families; i += 1) {
      const familyId = `fam_${String(i).padStart(6, '0')}`
      const userId = `usr_${String(i).padStart(6, '0')}`
      const createdAt = new Date(now + i * 60_000).toISOString()
      insertFamily.run(familyId, `第${i}号家庭`, createdAt, i < desktopCount ? `dev_${String(i).padStart(6, '0')}_0` : null)
      insertUser.run(
        userId,
        familyId,
        `parent${String(i).padStart(6, '0')}@example.com`,
        hex(`password-${i}`),
        hex(`salt-${i}`),
        createdAt
      )
      for (let slot = 0; slot < perFamily; slot += 1) {
        const index = i * perFamily + slot
        if (index >= devices) break
        const deviceId = `dev_${String(i).padStart(6, '0')}_${slot}`
        // 约 70% 电脑、30% 手机；每 20 台吊销 1 台
        const isDesktop = slot < 2
        insertDevice.run(
          deviceId,
          familyId,
          slot === 0 ? userId : null,
          isDesktop ? 'desktop' : 'mobile',
          isDesktop ? `客厅电脑 ${i}-${slot}` : `宝贝手机 ${i}-${slot}`,
          hex(deviceId),
          createdAt,
          new Date(now + i * 60_000 + 30_000).toISOString(),
          index % 20 === 0 ? 1 : 0,
          '1.20.0',
          isDesktop ? 'windows' : 'android',
          `10.${(i >> 8) & 255}.${i & 255}.${slot + 10}`
        )
      }
    }
    for (let i = 0; i < diagnostics; i += 1) {
      const familyIndex = i % families
      const slot = i % 3
      const level = i % 50 === 0 ? 'error' : i % 10 === 0 ? 'warn' : 'info'
      const topic = ['sync', 'redeem', 'app'][i % 3]
      insertLog.run(
        `log_${String(i).padStart(7, '0')}`,
        `fam_${String(familyIndex).padStart(6, '0')}`,
        `dev_${String(familyIndex).padStart(6, '0')}_${slot}`,
        slot < 2 ? `客厅电脑 ${familyIndex}-${slot}` : `宝贝手机 ${familyIndex}-${slot}`,
        '1.20.0',
        slot < 2 ? 'windows' : 'android',
        level,
        topic,
        `诊断日志 ${i} ${topic} 完成`,
        new Date(now + i * 60_000).toISOString()
      )
    }
  })
  tx()
}

function percentile(values: number[], p: number): number {
  if (!values.length) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))
  return Math.round(sorted[index] * 100) / 100
}

interface QueryResult {
  name: string
  q: string
  samples: number
  p50Ms: number
  p95Ms: number
  p99Ms: number
  maxMs: number
  lastTotal: number
  lastStatus: number
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  if (args.devices < args.families) {
    throw new Error('--devices 不能小于 --families')
  }
  const dataDir = mkdtempSync(join(tmpdir(), 'growbuddy-bench-'))
  const config: ServerConfig = {
    port: 0,
    host: '127.0.0.1',
    dataDir,
    dbPath: join(dataDir, 'bench.db'),
    sessionSecret: 'bench-secret-bench-secret-bench-secret',
    allowRegistration: false,
    registrationInviteCode: '',
    allowedOrigins: [],
    adminUiDir: join(dataDir, 'admin-ui'),
    logger: false,
    speech: {
      enabled: false,
      secretId: '',
      secretKey: '',
      appId: '',
      scoreCoeff: 1.4,
      passScore: 90,
      maxSeconds: 55
    }
  }

  const db = openDatabase(config.dbPath)
  seed(db, args.families, args.devices, args.diagnostics)
  const count = (table: string) =>
    (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n
  const dataset = {
    families: count('families'),
    users: count('users'),
    devices: count('devices'),
    revokedDevices: (db.prepare('SELECT COUNT(*) AS n FROM devices WHERE revoked = 1').get() as { n: number }).n,
    diagnosticLogs: count('diagnostic_logs')
  }
  const repo = new Repository(db)
  const { hash, salt } = await hashPassword(ADMIN_PASSWORD)
  repo.createAdmin({ email: ADMIN_EMAIL, passwordHash: hash, passwordSalt: salt })
  db.close()

  const app = await buildApp(config)
  try {
    const login = await app.inject({
      method: 'POST',
      url: '/admin/api/login',
      payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD }
    })
    if (login.statusCode !== 200) throw new Error(`登录失败：${login.statusCode}`)
    const token = (login.json() as { token: string }).token
    const auth = { authorization: `Bearer ${token}` }

    const midFamilyIndex = Math.floor(args.families / 2)
    const midFamily = `fam_${String(midFamilyIndex).padStart(6, '0')}`
    const midDevice = `dev_${String(midFamilyIndex).padStart(6, '0')}_0`
    const queries = [
      { name: 'device-id', q: midDevice },
      { name: 'device-name', q: '客厅电脑' },
      { name: 'token-prefix', q: hex(midDevice).slice(0, 8) },
      { name: 'ip', q: `10.${(midFamilyIndex >> 8) & 255}.${midFamilyIndex & 255}.` },
      { name: 'family-id', q: midFamily },
      { name: 'no-match', q: '不存在的设备关键词' }
    ]

    let requestSeq = 0
    const request = async (query: { name: string; q: string }) => {
      requestSeq += 1
      const started = performance.now()
      const response = await app.inject({
        method: 'GET',
        url: `/admin/api/devices?q=${encodeURIComponent(query.q)}&page=1&pageSize=20`,
        headers: auth,
        // 轮换来源 IP，避免触发「每 IP 300 次 / 分钟」的限流；不发送 x-forwarded-for
        remoteAddress: `10.${(requestSeq >> 8) & 255}.${requestSeq & 255}.1`
      })
      const elapsed = performance.now() - started
      if (response.statusCode !== 200) {
        throw new Error(`${query.name} 返回 ${response.statusCode}：${response.body.slice(0, 200)}`)
      }
      return {
        elapsed,
        total: (response.json() as { total: number }).total,
        status: response.statusCode
      }
    }

    // 预热，避免首次 JIT / 语句编译混入样本
    for (let i = 0; i < args.warmup; i += 1) {
      await request(queries[i % queries.length])
    }

    const pooled = new Map<string, number[]>()
    const last = new Map<string, { total: number; status: number }>()
    const runs: Array<{
      run: number
      samples: number
      statusCounts: Record<string, number>
      p50Ms: number
      p95Ms: number
      p99Ms: number
      maxMs: number
    }> = []

    for (let run = 1; run <= args.runs; run += 1) {
      const runAll: number[] = []
      const statusCounts: Record<string, number> = {}
      for (let i = 0; i < args.samples; i += 1) {
        const query = queries[i % queries.length]
        const result = await request(query)
        runAll.push(result.elapsed)
        statusCounts[String(result.status)] = (statusCounts[String(result.status)] ?? 0) + 1
        pooled.set(query.name, [...(pooled.get(query.name) ?? []), result.elapsed])
        last.set(query.name, { total: result.total, status: result.status })
      }
      runs.push({
        run,
        samples: runAll.length,
        statusCounts,
        p50Ms: percentile(runAll, 50),
        p95Ms: percentile(runAll, 95),
        p99Ms: percentile(runAll, 99),
        maxMs: Math.round(Math.max(...runAll) * 100) / 100
      })
    }

    const results: QueryResult[] = queries.map((query) => {
      const list = pooled.get(query.name) ?? []
      const info = last.get(query.name) ?? { total: 0, status: 0 }
      return {
        name: query.name,
        q: query.q,
        samples: list.length,
        p50Ms: percentile(list, 50),
        p95Ms: percentile(list, 95),
        p99Ms: percentile(list, 99),
        maxMs: Math.round(Math.max(...list) * 100) / 100,
        lastTotal: info.total,
        lastStatus: info.status
      }
    })
    // 取 3 次独立运行里最差的一次 P95，避免只报最好成绩
    const worst = runs.reduce((best, current) => (current.p95Ms > best.p95Ms ? current : best), runs[0])
    const overall = {
      runs: runs.length,
      samplesPerRun: args.samples,
      worstRun: worst.run,
      p50Ms: worst.p50Ms,
      p95Ms: worst.p95Ms,
      p99Ms: worst.p99Ms,
      maxMs: worst.maxMs
    }
    const report = {
      generatedAt: new Date().toISOString(),
      node: process.version,
      families: args.families,
      devices: args.devices,
      diagnostics: args.diagnostics,
      dataset,
      pageSize: 20,
      thresholdMs: args.thresholdMs,
      passed: overall.p95Ms < args.thresholdMs,
      overall,
      runs,
      queries: results
    }
    const text = JSON.stringify(report, null, 2)
    console.log(text)
    if (args.json) writeFileSync(resolve(args.json), `${text}\n`)
    if (!report.passed) process.exitCode = 1
  } finally {
    await app.close()
    if (!args.keepData) rmSync(dataDir, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
