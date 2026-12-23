import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TxLogStore, localDateKey, type AppendableEntry } from './store'

let dir = ''
let clock = new Date('2026-12-20T10:00:00+08:00')
let store: TxLogStore

function entry(overrides: Partial<AppendableEntry> = {}): AppendableEntry {
  return {
    op: 'create',
    entity: 'checkins',
    entityId: 'k1',
    before: null,
    after: { id: 'k1', childId: 'c1', minutes: 30 },
    changed: null,
    ...overrides
  }
}

async function newStore(options: Partial<ConstructorParameters<typeof TxLogStore>[0]> = {}): Promise<TxLogStore> {
  const instance = new TxLogStore({ dir, now: () => clock, ...options })
  await instance.init()
  return instance
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'txlog-store-'))
  clock = new Date('2026-12-20T10:00:00+08:00')
})

afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('txlog store 轮转与查询', () => {
  it('段日界固定 Asia/Shanghai，ts 仍为 UTC epoch ms', () => {
    const shanghaiMidnight = Date.parse('2025-12-20T16:00:00.000Z')
    expect(localDateKey(shanghaiMidnight)).toBe('2025-12-21')
    expect(localDateKey(shanghaiMidnight - 1)).toBe('2025-12-20')
    expect(Number.isInteger(shanghaiMidnight)).toBe(true)
  })

  it('TZ=America/New_York 下仍按 Asia/Shanghai 切天（TC-05-21）', () => {
    const originalTz = process.env.TZ
    process.env.TZ = 'America/New_York'
    try {
      const ts = Date.parse('2025-12-20T16:00:00.000Z')
      // 宿主时区确实是 12-20（EST 11:00），但日志日界固定上海 12-21
      expect(new Date(ts).getDate()).toBe(20)
      expect(localDateKey(ts)).toBe('2025-12-21')
      expect(localDateKey(ts - 1)).toBe('2025-12-20')
    } finally {
      process.env.TZ = originalTz
    }
  })

  it('按本地日期分天，更新追加新条目且不重写旧 ts', async () => {
    store = await newStore()
    const first = await store.appendBatch([entry()])
    const firstTs = first.entries[0].ts
    clock = new Date('2026-12-21T09:00:00+08:00')
    await store.appendBatch([entry({ op: 'update', after: { id: 'k1', childId: 'c1', minutes: 45 }, changed: ['minutes'] })])

    const day1 = await store.getByDate('2026-12-20')
    const day2 = await store.getByDate('2026-12-21')
    expect(day1).toHaveLength(1)
    expect(day1[0].ts).toBe(firstTs)
    expect(day2).toHaveLength(1)
    expect(day1[0].ts).toBeLessThan(day2[0].ts)
    const rate = store.walkRate([...day1, ...day2])
    expect(rate.days).toEqual([
      { date: '2026-12-20', count: 1 },
      { date: '2026-12-21', count: 1 }
    ])
    expect(rate.cursor).toBe(day2[0].seq)
  })

  it('跨天把旧段压成 .jsonl.gz，查询仍能读到', async () => {
    store = await newStore()
    await store.appendBatch([entry()])
    clock = new Date('2026-12-21T09:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    const names = await readdir(join(dir, 'segments'))
    expect(names.some((name) => name.endsWith('.jsonl.gz'))).toBe(true)
    const all = await store.query({ from: '2026-12-20', to: '2026-12-21' })
    expect(all.total).toBe(2)
  })

  it('ZIP 段 hash 取压缩文件字节，另附 plaintextSha256', async () => {
    store = await newStore()
    await store.appendBatch([entry()])
    clock = new Date('2026-12-21T09:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    const gz = (await readdir(join(dir, 'segments'))).find((name) => name.endsWith('.gz')) as string
    const raw = await readFile(join(dir, 'segments', gz))
    const plain = gunzipSync(raw)
    expect(await store.segmentHash(gz)).toBe(createHash('sha256').update(raw).digest('hex'))
    expect(await store.segmentPlaintextHash(gz)).toBe(createHash('sha256').update(plain).digest('hex'))
    expect(await store.segmentHash(gz)).not.toBe(await store.segmentPlaintextHash(gz))
  })

  it('20MB 切段：超过阈值换新段且序号递增', async () => {
    store = await newStore({ maxSegmentBytes: 240 })
    for (let index = 0; index < 5; index += 1) {
      await store.appendBatch([entry({ entityId: `k${index}` })])
    }
    const names = (await readdir(join(dir, 'segments'))).filter((name) => name.endsWith('.jsonl'))
    expect(names.length).toBeGreaterThan(1)
    const sorted = names.sort()
    expect(sorted[0].endsWith('-0001.jsonl')).toBe(true)
    expect(sorted[1].endsWith('-0002.jsonl')).toBe(true)
  })

  it('保留 90 天：先写 manifest trim 再删段，校验器承认边界', async () => {
    store = await newStore({ retentionDays: 90 })
    await store.appendBatch([entry()])
    clock = new Date('2027-04-10T10:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    const removed = await store.enforceRetention()
    expect(removed.removed).toBeGreaterThan(0)
    const manifest = await store.manifestRecords()
    const trim = manifest.find((record) => record.type === 'trim')
    expect(trim?.data.reason).toBe('retention')
    expect(trim?.data.lastHash).toBeTruthy()
    const verify = await store.verify()
    expect(verify.ok).toBe(true)
    expect(verify.trimmedBoundaries).toBeGreaterThan(0)
  })

  it('256MB 总上限：按最旧段清理并记录 size trim', async () => {
    store = await newStore({ maxSegmentBytes: 200, maxTotalBytes: 400 })
    for (let index = 0; index < 6; index += 1) {
      await store.appendBatch([entry({ entityId: `k${index}`, after: { id: `k${index}` } })])
    }
    await store.enforceRetention()
    const manifest = await store.manifestRecords()
    expect(manifest.some((record) => record.type === 'trim' && record.data.reason === 'size')).toBe(true)
    const bytes = (await store.segmentInfos()).reduce((sum, segment) => sum + segment.bytes, 0)
    expect(bytes).toBeLessThanOrEqual(400)
  })
})

describe('txlog store 独立性', () => {
  it('删业务库不影响日志，删日志不影响业务库', async () => {
    const businessDb = join(dir, 'growup.db')
    await import('node:fs/promises').then((fs) => fs.writeFile(businessDb, 'db', 'utf8'))
    store = await newStore()
    await store.appendBatch([entry()])
    await rm(businessDb, { force: true })
    expect((await store.query({})).total).toBe(1)
    await import('node:fs/promises').then((fs) => fs.writeFile(businessDb, 'db2', 'utf8'))
    await store.clearLogs('parent')
    expect((await import('node:fs/promises').then((fs) => fs.readFile(businessDb, 'utf8')))).toBe('db2')
  })
})

describe('txlog store 清空与缺口', () => {
  it('外部删除 txlog 目录后重新 genesis，seq 从 1 开始', async () => {
    store = await newStore()
    const first = await store.appendBatch([entry()])
    expect(first.entries[0].seq).toBeGreaterThanOrEqual(1)
    await rm(dir, { recursive: true, force: true })
    await import('node:fs/promises').then((fs) => fs.mkdir(dir, { recursive: true }))
    const recreated = await newStore()
    const next = await recreated.appendBatch([entry()])
    expect(next.entries[0].seq).toBe(1)
    expect(next.entries[0].prevHash).toBeNull()
  })

  it('清空先写 manifest clear，换 chainId，seq 继续，clear 不进业务段', async () => {
    store = await newStore()
    const first = await store.appendBatch([entry()])
    const lastSeq = first.entries[0].seq
    const oldChain = store.chainId
    const result = await store.clearLogs('parent')
    const manifest = await store.manifestRecords()
    const clear = manifest.find((record) => record.type === 'clear')
    expect(clear?.data.operator).toBe('parent')
    expect(clear?.data.oldLastSeq).toBe(lastSeq)
    expect(result.newChainId).not.toBe(oldChain)
    expect(store.chainId).toBe(result.newChainId)
    expect(store.lastSeq).toBe(lastSeq)
    expect((await store.query({})).total).toBe(0)

    const next = await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    expect(next.entries[0].chainId).toBe(result.newChainId)
    expect(next.entries[0].seq).toBe(lastSeq + 1)
    expect(next.entries[0].prevHash).toBeNull()
    const all = await store.query({})
    expect(all.entries.map((item) => item.op)).not.toContain('clear')
    expect((await store.verify()).ok).toBe(true)
  })

  it('清空后仍执行 90 天保留（P2 #3）', async () => {
    store = await newStore({ retentionDays: 90 })
    await store.appendBatch([entry()])
    await store.clearLogs('parent')
    clock = new Date('2027-06-01T10:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    clock = new Date('2027-12-01T10:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k3', after: { id: 'k3' } })])
    const removed = await store.enforceRetention()
    expect(removed.removed).toBeGreaterThan(0)
    const manifest = await store.manifestRecords()
    expect(manifest.filter((record) => record.type === 'trim').length).toBeGreaterThan(0)
  })

  it('清空后重启仍执行 90 天保留并清旧段', async () => {
    store = await newStore({ retentionDays: 90 })
    await store.clearLogs('parent')
    await store.appendBatch([entry()])
    clock = new Date('2027-12-01T10:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])

    const restarted = new TxLogStore({ dir, now: () => clock, retentionDays: 90 })
    await restarted.init()
    const dates = (await restarted.segmentInfos()).map((segment) => segment.date)
    expect(dates).toContain('2027-12-01')
    expect(dates).not.toContain('2026-12-20')
    const trim = (await restarted.manifestRecords()).filter(
      (record) => record.type === 'trim' && record.data.reason === 'retention'
    )
    expect(trim.length).toBeGreaterThan(0)
  })

  it('保留截止日按固定 UTC+8 计算，不受宿主时区影响', async () => {
    const originalTz = process.env.TZ
    process.env.TZ = 'America/New_York'
    try {
      clock = new Date('2026-11-30T10:00:00+08:00')
      store = await newStore({ retentionDays: 90 })
      await store.appendBatch([entry()])
      clock = new Date('2027-03-01T10:00:00+08:00')
      const restarted = new TxLogStore({ dir, now: () => clock, retentionDays: 90 })
      await restarted.init()
      // 固定 UTC+8：90 天前为 2026-12-01，2026-11-30 的段应被清
      const dates = (await restarted.segmentInfos()).map((segment) => segment.date)
      expect(dates).not.toContain('2026-11-30')
    } finally {
      process.env.TZ = originalTz
    }
  })

  it('batch-purge 单批有界', async () => {
    store = await newStore({ maxSegmentBytes: 160 })
    for (let index = 0; index < 8; index += 1) {
      await store.appendBatch([entry({ entityId: `k${index}`, after: { id: `k${index}` } })])
    }
    const before = (await store.segmentInfos()).length
    const result = await store.purgeBatch(2)
    expect(result.removed).toBeLessThanOrEqual(2)
    expect((await store.segmentInfos()).length).toBe(before - result.removed)
  })

  it('AppendBatch 失败整批回滚，不落半批；gap 独立链可校验', async () => {
    let fail = true
    store = await newStore({ failAppend: () => fail })
    await expect(store.appendBatch([entry(), entry({ entityId: 'k2' })])).rejects.toThrow()
    const names = (await readdir(join(dir, 'segments'))).filter((name) => name.endsWith('.jsonl'))
    for (const name of names) {
      expect((await readFile(join(dir, 'segments', name), 'utf8')).trim()).toBe('')
    }
    await store.appendGap('txn-1', 'injected', 3)
    const gaps = await store.gapRecords()
    expect(gaps).toHaveLength(1)
    expect(gaps[0].count).toBe(3)
    const manifest = await store.manifestRecords()
    expect(manifest.some((record) => record.type === 'gaps_head')).toBe(true)
    fail = false
    const verify = await store.verify()
    expect(verify.gapsOk).toBe(true)
  })
})

describe('txlog store 链校验', () => {
  it('篡改 after 能发现 hash 不匹配', async () => {
    store = await newStore()
    await store.appendBatch([entry(), entry({ entityId: 'k2', after: { id: 'k2', minutes: 10 } })])
    const names = (await readdir(join(dir, 'segments'))).filter((name) => name.endsWith('.jsonl'))
    const path = join(dir, 'segments', names[0])
    const raw = await readFile(path, 'utf8')
    await rm(path, { force: true })
    await import('node:fs/promises').then((fs) =>
      fs.writeFile(path, raw.replace('"minutes":30', '"minutes":31'), 'utf8')
    )
    const verify = await store.verify()
    expect(verify.ok).toBe(false)
    expect(verify.issues.some((issue) => issue.kind === 'hash_mismatch')).toBe(true)
  })

  it('改 prevHash 能发现断链', async () => {
    store = await newStore()
    await store.appendBatch([entry(), entry({ entityId: 'k2', after: { id: 'k2' } })])
    const names = (await readdir(join(dir, 'segments'))).filter((name) => name.endsWith('.jsonl'))
    const path = join(dir, 'segments', names[0])
    const raw = await readFile(path, 'utf8')
    const lines = raw.trim().split('\n')
    const second = JSON.parse(lines[1]) as Record<string, unknown>
    second.prevHash = 'deadbeef'
    lines[1] = JSON.stringify(second)
    await rm(path, { force: true })
    await import('node:fs/promises').then((fs) => fs.writeFile(path, `${lines.join('\n')}\n`, 'utf8'))
    const verify = await store.verify()
    expect(verify.ok).toBe(false)
    expect(verify.issues.some((issue) => issue.kind === 'chain_break')).toBe(true)
  })

  it('授权 trim 边界不判篡改', async () => {
    store = await newStore({ retentionDays: 90 })
    await store.appendBatch([entry()])
    clock = new Date('2027-05-01T10:00:00+08:00')
    await store.appendBatch([entry({ entityId: 'k2', after: { id: 'k2' } })])
    await store.enforceRetention()
    const verify = await store.verify()
    expect(verify.ok).toBe(true)
    expect(verify.trimmedBoundaries).toBe(1)
  })
})
