import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { TxLogStore } from './store'
import {
  appendImportRecord,
  appendIntent,
  appendIntentResult,
  appendRestoreRecord,
  appendWritePlan,
  countLogs,
  exportLogs,
  getByDate,
  isPinSet,
  pinStatus,
  planWrite,
  queryLogs,
  recoverUnfinishedIntents,
  setTxLogForTest,
  validatePin,
  type WritePlan
} from './service'

let dir = ''
let store: TxLogStore
let pin = '2468'

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'txlog-service-'))
  pin = '2468'
  store = new TxLogStore({ dir, now: () => new Date() })
  await store.init()
  setTxLogForTest(store, () => pin)
})

afterEach(async () => {
  setTxLogForTest(null)
  await rm(dir, { recursive: true, force: true })
})

function planWith(count: number): WritePlan {
  return {
    changes: Array.from({ length: count }, (_, index) => ({
      op: 'create' as const,
      entity: 'checkins',
      entityId: `k${index}`,
      before: null,
      after: { id: `k${index}`, childId: 'c1' },
      changed: null
    })),
    highRisk: false,
    action: 'create',
    source: 'writeData'
  }
}

describe('txlog 提交语义与 batch 头', () => {
  it('batch 头 + 逐条条目必选，超过 1000 条按 1000 分片', async () => {
    const ok = await appendWritePlan(planWith(1001))
    expect(ok).toBe(true)
    const result = await queryLogs({ pageSize: 200 })
    expect(result.total).toBe(1001 + 2)
    const batches = await queryLogs({ op: 'batch', pageSize: 10 })
    expect(batches.total).toBe(2)
    expect(batches.entries[0].after?.count).toBe(1000)
    expect(batches.entries[1].after?.count).toBe(1)
    const creates = await queryLogs({ op: 'create', pageSize: 1 })
    expect(creates.total).toBe(1001)
  })

  it('intent 写失败必须抛错（高危不执行）', async () => {
    const failing = new TxLogStore({ dir: join(dir, 'fail'), now: () => new Date(), failAppend: () => true })
    await failing.init()
    setTxLogForTest(failing, () => pin)
    await expect(appendIntent(planWith(1), '删孩子')).rejects.toThrow()
  })

  it('result 写失败不回滚业务，写 gap', async () => {
    const intent = await appendIntent(planWith(1), '删孩子')
    const failingResult = new TxLogStore({
      dir: join(dir, 'fail3'),
      now: () => new Date(),
      failAppend: () => true
    })
    await failingResult.init()
    setTxLogForTest(failingResult, () => pin)
    await appendIntentResult(intent, 'ok', 1)
    const gaps = await failingResult.gapRecords()
    expect(gaps).toHaveLength(1)
  })

  it('重启扫描无 result 的 intent 标 unfinished', async () => {
    const intent = await appendIntent(planWith(1), '高危')
    expect(intent.intentId).toBeTruthy()
    const recovered = await recoverUnfinishedIntents()
    expect(recovered).toBe(1)
    const results = await queryLogs({ op: 'result', pageSize: 10 })
    expect(results.entries[0].after?.status).toBe('unfinished')
  })

  it('导入/恢复各写一条批量记录，不逐行复制整库', async () => {
    await appendImportRecord({ source: 'data.json', counts: { children: 1 }, total: 1 })
    await appendRestoreRecord({ source: 'backup', count: 42, backupFolder: 'D:/bak/1' })
    const imported = await queryLogs({ op: 'import', pageSize: 10 })
    expect(imported.entries[0].entity).toBe('*')
    expect(imported.entries[0].after?.count).toBe(1)
    const restored = await queryLogs({ op: 'restore', pageSize: 10 })
    expect(restored.entries[0].after?.count).toBe(42)
  })

  it('commit-only：追加失败返回 false 且不产生业务条目', async () => {
    const failing = new TxLogStore({
      dir: join(dir, 'fail4'),
      now: () => new Date(),
      failAppend: () => true
    })
    await failing.init()
    setTxLogForTest(failing, () => pin)
    const ok = await appendWritePlan(planWith(2))
    expect(ok).toBe(false)
    expect((await failing.query({})).total).toBe(0)
    const gaps = await failing.gapRecords()
    expect(gaps.length).toBe(1)
    expect(gaps[0].count).toBe(2)
  })

  it('11-05：100 条失败 gap.count=100，不含 batch 头', async () => {
    const failing = new TxLogStore({
      dir: join(dir, 'fail100'),
      now: () => new Date(),
      failAppend: () => true
    })
    await failing.init()
    setTxLogForTest(failing, () => pin)
    await appendWritePlan(planWith(100))
    const gaps = await failing.gapRecords()
    expect(gaps[0].count).toBe(100)
  })
})

describe('txlog PIN 与锁', () => {
  it('默认 1234 视为未设；pinConfigured 可让自设 1234 生效', () => {
    expect(isPinSet('1234')).toBe(false)
    expect(isPinSet('1234', true)).toBe(true)
    expect(isPinSet('2468')).toBe(true)
    expect(isPinSet('123456')).toBe(true)
    expect(isPinSet('123')).toBe(false)
  })

  it('未设 PIN 禁止导出/清空，不写失败记录', async () => {
    pin = '1234'
    const check = await validatePin('export', '1234')
    expect(check.ok).toBe(false)
    expect((await store.manifestRecords()).filter((record) => record.type === 'pin_failed')).toHaveLength(0)
  })

  it('5 次错误锁 5 分钟，pin_failed 只进 manifest', async () => {
    for (let index = 0; index < 5; index += 1) {
      const check = await validatePin('export', '0000')
      expect(check.ok).toBe(false)
    }
    const status = await pinStatus('export')
    expect(status.attempts).toBe(5)
    expect(status.lockedUntil).toBeTruthy()
    const manifest = await store.manifestRecords()
    expect(manifest.filter((record) => record.type === 'pin_failed')).toHaveLength(5)
    expect((await store.query({})).total).toBe(0)
    const locked = await validatePin('export', '2468')
    expect(locked.ok).toBe(false)
  })

  it('export 锁定后 clear 用正确 PIN 仍被拒（B3 共用计数）', async () => {
    for (let index = 0; index < 5; index += 1) await validatePin('export', '0000')
    const clearStatus = await pinStatus('clear')
    expect(clearStatus.attempts).toBe(5)
    expect(clearStatus.lockedUntil).toBeTruthy()
    const cross = await validatePin('clear', '2468')
    expect(cross.ok).toBe(false)
  })

  it('家长中心 enter 连错 5 次后，export/clear 正确 PIN 也被拒', async () => {
    for (let index = 0; index < 5; index += 1) await validatePin('enter', '0000')
    expect((await validatePin('enter', '2468')).ok).toBe(false)
    expect((await validatePin('export', '2468')).ok).toBe(false)
    expect((await validatePin('clear', '2468')).ok).toBe(false)
    const manifest = await store.manifestRecords()
    expect(manifest.filter((record) => record.type === 'pin_failed').every((record) => record.data.action === 'enter')).toBe(true)
  })

  it('自设 1234（pinConfigured=true）可用于导出/清空', async () => {
    pin = '1234'
    setTxLogForTest(store, () => pin, () => true)
    expect(await validatePin('export', '1234')).toEqual({ ok: true })
    expect(await validatePin('clear', '1234')).toEqual({ ok: true })
  })
})

describe('txlog 导出', () => {
  it('JSONL 先写临时文件再 rename，审计进 manifest 不进导出文件', async () => {
    await appendWritePlan(planWith(2))
    const result = await exportLogs({ format: 'jsonl', filter: {}, targetDir: dir, pin })
    expect(result.ok, result.error).toBe(true)
    expect(result.count).toBe(3)
    const content = await readFile(result.path as string, 'utf8')
    expect(content.trim().split('\n')).toHaveLength(3)
    expect(content).not.toContain('"type":"export"')
    const manifest = await store.manifestRecords()
    expect(manifest.some((record) => record.type === 'export')).toBe(true)
  })

  it('CSV 固定列 + UTF-8 BOM', async () => {
    await appendWritePlan(planWith(1))
    const result = await exportLogs({ format: 'csv', filter: {}, targetDir: dir, pin })
    const raw = await readFile(result.path as string)
    expect(raw[0]).toBe(0xef)
    expect(raw[1]).toBe(0xbb)
    expect(raw[2]).toBe(0xbf)
    const text = raw.toString('utf8').replace(/^\ufeff/, '')
    expect(text.split('\r\n')[0]).toBe(
      'seq,ts,chainId,op,entity,entityId,before,after,changed,prevHash,hash'
    )
  })

  it('ZIP 带 manifest.json（段名/文件字节 hash/明文 hash/条数）', async () => {
    await appendWritePlan(planWith(2))
    const result = await exportLogs({ format: 'zip', filter: {}, targetDir: dir, pin })
    const buffer = await readFile(result.path as string)
    const text = buffer.toString('latin1')
    expect(text).toContain('manifest.json')
    expect(text).toContain('entries.jsonl')
    expect(text).toContain('segments')
    expect(text).toContain('plaintextSha256')
  })

  it('导出失败写 export_failed，不产生文件', async () => {
    await appendWritePlan(planWith(1))
    const result = await exportLogs({
      format: 'jsonl',
      filter: {},
      targetDir: join(dir, 'not-exist'),
      pin
    })
    expect(result.ok).toBe(false)
    const manifest = await store.manifestRecords()
    expect(manifest.some((record) => record.type === 'export_failed')).toBe(true)
  })

  it('目标不是目录时拒绝导出，路径不会跑出所选目录', async () => {
    await appendWritePlan(planWith(1))
    const file = join(dir, 'not-a-dir.txt')
    await import('node:fs/promises').then((fs) => fs.writeFile(file, 'x', 'utf8'))
    const result = await exportLogs({ format: 'jsonl', filter: {}, targetDir: file, pin })
    expect(result.ok).toBe(false)
    expect(result.error).toContain('不是目录')
    const names = await import('node:fs/promises').then((fs) => fs.readdir(dir))
    expect(names.some((name) => name.endsWith('.tmp'))).toBe(false)
  })
})

describe('txlog 查询错误归零', () => {
  it('countLogs 异常返回 0（不返回 -1），queryLogs 带 durationMs', async () => {
    setTxLogForTest(null)
    expect(await countLogs({})).toBe(0)
    setTxLogForTest(store, () => pin)
    const result = await queryLogs({})
    expect(typeof result.durationMs).toBe('number')
    expect(result.durationMs).toBeGreaterThanOrEqual(0)
  })

  it('getByDate 同日复写不回溯游标', async () => {
    store = new TxLogStore({ dir: join(dir, 'same-day'), now: () => new Date(2026, 11, 20, 12) })
    await store.init()
    setTxLogForTest(store, () => pin)
    await appendWritePlan(planWith(1))
    await appendWritePlan(planWith(1))
    const entries = await getByDate('2026-12-20')
    expect(entries.length).toBe(4)
    expect(entries[entries.length - 1].seq).toBeGreaterThan(entries[0].seq)
  })

  it('planWrite 生成高危标记', () => {
    const plan = planWrite(
      { children: [{ id: 'c1', name: '小明' }] },
      { children: [] }
    )
    expect(plan.highRisk).toBe(true)
    expect(plan.changes[0].op).toBe('delete')
  })
})
