/**
 * 事务日志服务（主进程单例）。
 *
 * 负责把 writeData 的 diff 落成 batch 头 + 逐条条目，并串起
 * PIN 校验、查询、导出、清空、缺口与 intent 恢复。
 */

import { randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import type {
  TxLogClearResult,
  TxLogEntry,
  TxLogExportFormat,
  TxLogExportResult,
  TxLogPinStatus,
  TxLogQueryFilter,
  TxLogQueryResult,
  TxLogRetentionDays,
  TxLogStats,
  TxLogVerifyResult,
  TxLogWalkRate
} from '../../shared/txlog/types'
import type { AppendableEntry, TxLogStore } from './store'
import { TxLogStore as Store } from './store'
import { localDateKey } from './store'
import {
  diffAppData,
  isHighRiskChange,
  sortChanges,
  summarizeAction,
  type TxLogChangeItem
} from '../../shared/txlog/diff'
import { exportTxLogFile } from './export'

export const TXLOG_BATCH_SIZE = 1000
export const PIN_LOCK_MS = 5 * 60 * 1000
export const PIN_MAX_FAILURES = 5

export interface WritePlan {
  changes: TxLogChangeItem[]
  highRisk: boolean
  action: string
  source: string
}

export interface IntentHandle {
  intentId: string
  entry: AppendableEntry
}

export interface ExportRequest {
  format: TxLogExportFormat
  filter: TxLogQueryFilter
  targetDir: string
  operator?: string
  pin?: unknown
}

interface TxLogRuntimeOptions {
  userDataDir: string
  getParentPin: () => string
  /** 显式标志：区分默认 1234 与用户自设 1234；缺省时按旧规则推断 */
  getPinConfigured?: () => boolean
  now?: () => Date
  failAppend?: () => boolean
  onError?: (message: string, error?: unknown) => void
}

let store: TxLogStore | null = null
let getParentPin: () => string = () => ''
let getPinConfigured: (() => boolean) | null = null
let lastVerify: TxLogVerifyResult | null = null
let initializing: Promise<TxLogStore> | null = null

/** 4–6 位数字；configured 显式区分默认 1234 与用户自设 1234 */
export function isPinSet(pin: string, configured?: boolean): boolean {
  if (!/^\d{4,6}$/.test(pin)) return false
  return configured ?? pin !== '1234'
}

function hasConfiguredPin(): boolean {
  if (getPinConfigured) return getPinConfigured()
  return isPinSet(getParentPin())
}

export function txLogDir(userDataDir: string): string {
  return join(userDataDir, 'txlog')
}

export async function initTxLog(options: TxLogRuntimeOptions): Promise<TxLogStore> {
  if (store) return store
  if (initializing) return initializing
  const dir = txLogDir(options.userDataDir)
  const instance = new Store({
    dir,
    now: options.now,
    failAppend: options.failAppend,
    onError: options.onError
  })
  getParentPin = options.getParentPin
  getPinConfigured = options.getPinConfigured ?? null
  initializing = (async () => {
    await instance.init()
    store = instance
    return instance
  })()
  try {
    return await initializing
  } finally {
    initializing = null
  }
}

export function getTxLog(): TxLogStore | null {
  return store
}

/** 仅测试使用：换掉单例 */
export function setTxLogForTest(
  instance: TxLogStore | null,
  pinGetter?: () => string,
  configuredGetter?: () => boolean
): void {
  store = instance
  if (pinGetter) getParentPin = pinGetter
  getPinConfigured = configuredGetter ?? null
}

export function planWrite(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined,
  source = 'writeData'
): WritePlan {
  const changes = sortChanges(diffAppData(before, after))
  return {
    changes,
    highRisk: isHighRiskChange(changes),
    action: summarizeAction(changes),
    source
  }
}

function chunkChanges(changes: TxLogChangeItem[], size = TXLOG_BATCH_SIZE): TxLogChangeItem[][] {
  const chunks: TxLogChangeItem[][] = []
  for (let index = 0; index < changes.length; index += size) {
    chunks.push(changes.slice(index, index + size))
  }
  return chunks
}

function itemToEntry(item: TxLogChangeItem): AppendableEntry {
  return {
    op: item.op,
    entity: item.entity,
    entityId: item.entityId,
    before: item.before,
    after: item.after,
    changed: item.changed
  }
}

/**
 * 高危操作前写 intent；写失败必须抛错，让业务事务不执行。
 */
export async function appendIntent(plan: WritePlan, summary: string): Promise<IntentHandle> {
  if (!store) throw new Error('事务日志未初始化')
  const intentId = randomUUID()
  const first = plan.changes[0]
  const entry: AppendableEntry = {
    op: 'intent',
    entity: first?.entity ?? '*',
    entityId: first?.entityId ?? null,
    before: null,
    after: {
      intentId,
      action: plan.action,
      source: plan.source,
      count: plan.changes.length,
      summary
    },
    changed: null
  }
  // 高危无 intent 不执行：这里的异常由 writeData 向上抛
  await store.appendBatch([entry])
  return { intentId, entry }
}

/** 业务事务失败时补一条 result（不写 gap）；写失败只记错误 */
export async function appendIntentResult(
  intent: IntentHandle,
  status: 'ok' | 'failed' | 'unfinished',
  count: number,
  error?: string
): Promise<void> {
  if (!store) return
  const entry: AppendableEntry = {
    op: 'result',
    entity: intent.entry.entity,
    entityId: intent.entry.entityId,
    before: null,
    after: {
      intentId: intent.intentId,
      status,
      count,
      ...(error ? { error: error.slice(0, 300) } : {})
    },
    changed: null
  }
  try {
    await store.appendBatch([entry])
  } catch (failure) {
    await store.appendGap(intent.intentId, `result 写入失败：${String(failure)}`, 1)
  }
}

/**
 * 提交后追加业务日志。
 *
 * - 同一事务的条目按 1000 条一个 batch 头，全部条目一次性写入；
 * - 写失败不回滚业务，写 gaps 并返回 false；
 * - 不允许部分条目落盘（AppendBatch 内部单次写 + 截断回滚）。
 */
export async function appendWritePlan(
  plan: WritePlan,
  intent?: IntentHandle | null
): Promise<boolean> {
  if (!store || plan.changes.length === 0) {
    if (intent) await appendIntentResult(intent, 'ok', 0)
    return true
  }
  const entries: AppendableEntry[] = []
  const chunks = chunkChanges(plan.changes)
  for (const chunk of chunks) {
    const batchId = randomUUID()
    entries.push({
      op: 'batch',
      entity: '*',
      entityId: batchId,
      before: null,
      after: {
        batchId,
        action: plan.action,
        source: plan.source,
        count: chunk.length,
        ...(intent ? { intentId: intent.intentId } : {})
      },
      changed: null
    })
    for (const item of chunk) entries.push(itemToEntry(item))
  }
  if (intent) {
    entries.push({
      op: 'result',
      entity: intent.entry.entity,
      entityId: intent.entry.entityId,
      before: null,
      after: {
        intentId: intent.intentId,
        status: 'ok',
        count: plan.changes.length
      },
      changed: null
    })
  }
  try {
    await store.appendBatch(entries)
    return true
  } catch (failure) {
    await store.appendGap(
      intent?.intentId ?? randomUUID(),
      `业务日志追加失败：${failure instanceof Error ? failure.message : String(failure)}`,
      // 11-05：只计实际未落的业务条目，不含 batch 头/result
      plan.changes.length
    )
    return false
  }
}

/** 启动扫描：没有 result 的 intent 标 unfinished，不猜成功/失败 */
export async function recoverUnfinishedIntents(): Promise<number> {
  if (!store) return 0
  const intents = new Map<string, TxLogEntry>()
  const results = new Set<string>()
  await store.scan((entry) => {
    const intentId =
      entry.after && typeof entry.after.intentId === 'string' ? entry.after.intentId : null
    if (!intentId) return
    if (entry.op === 'intent') intents.set(intentId, entry)
    if (entry.op === 'result') results.add(intentId)
  })
  let recovered = 0
  for (const [intentId, entry] of intents) {
    if (results.has(intentId)) continue
    try {
      await store.appendBatch([
        {
          op: 'result',
          entity: entry.entity,
          entityId: entry.entityId,
          before: null,
          after: { intentId, status: 'unfinished', count: 0 },
          changed: null
        }
      ])
      recovered += 1
    } catch (failure) {
      await store.appendGap(intentId, `unfinished 标记失败：${String(failure)}`, 1)
    }
  }
  return recovered
}

/** 导入 data.json / 迁移回填：写一条 import 批量记录，不逐行复制整库 */
export async function appendImportRecord(input: {
  source: string
  counts: Record<string, number>
  total: number
}): Promise<boolean> {
  if (!store) return false
  try {
    await store.appendBatch([
      {
        op: 'import',
        entity: '*',
        entityId: null,
        before: null,
        after: {
          source: input.source,
          count: input.total,
          counts: input.counts
        },
        changed: null
      }
    ])
    return true
  } catch (failure) {
    await store.appendGap('import', `导入日志写入失败：${String(failure)}`, 1)
    return false
  }
}

/** 数据迁移（如 v1.23 钱包回填）：只记一条 migrate 批量计数，不逐行复制 */
export async function appendMigrateRecord(input: {
  fromVersion: number
  toVersion: number
  counts: Record<string, number>
}): Promise<boolean> {
  if (!store) return false
  const total = Object.values(input.counts).reduce((sum, value) => sum + Number(value || 0), 0)
  try {
    await store.appendBatch([
      {
        op: 'migrate',
        entity: '*',
        entityId: null,
        before: null,
        after: {
          fromVersion: input.fromVersion,
          toVersion: input.toVersion,
          count: total,
          counts: input.counts
        },
        changed: null
      }
    ])
    return true
  } catch (failure) {
    await store.appendGap('migrate', `迁移日志写入失败：${String(failure)}`, 1)
    return false
  }
}

/** 恢复整库的高危 intent：写失败必须中止恢复 */
export async function appendRestoreIntent(source: string): Promise<IntentHandle> {
  if (!store) throw new Error('事务日志未初始化')
  const intentId = randomUUID()
  const entry: AppendableEntry = {
    op: 'intent',
    entity: '*',
    entityId: null,
    before: null,
    after: { intentId, action: 'restore', source, count: 0 },
    changed: null
  }
  await store.appendBatch([entry])
  return { intentId, entry }
}

/** 恢复整库：只写一条 restore 批量记录，链继续，不重置 txlog */
export async function appendRestoreRecord(input: {
  source: string
  count: number
  backupFolder?: string
}): Promise<boolean> {
  if (!store) return false
  try {
    await store.appendBatch([
      {
        op: 'restore',
        entity: '*',
        entityId: null,
        before: null,
        after: {
          source: input.source,
          count: input.count,
          ...(input.backupFolder ? { backupFolder: input.backupFolder } : {})
        },
        changed: null
      }
    ])
    return true
  } catch (failure) {
    await store.appendGap('restore', `恢复日志写入失败：${String(failure)}`, 1)
    return false
  }
}

export async function pinStatus(action = 'export'): Promise<TxLogPinStatus> {
  if (!store) return { hasPin: hasConfiguredPin(), lockedUntil: null, attempts: 0 }
  const records = await store.manifestRecords()
  const now = Date.now()
  // B3：家长中心入口/导出/清空共用同一计数，action 只用于审计，不参与过滤
  const failures = records.filter(
    (record) =>
      record.type === 'pin_failed' &&
      now - Number(record.data.ts ?? record.ts) < PIN_LOCK_MS
  )
  const attempts = failures.length
  const last = failures[failures.length - 1]
  const lockedUntil =
    attempts >= PIN_MAX_FAILURES && last
      ? Number(last.data.lockedUntil ?? last.ts + PIN_LOCK_MS)
      : null
  void action
  return {
    hasPin: hasConfiguredPin(),
    lockedUntil: lockedUntil && lockedUntil > now ? lockedUntil : null,
    attempts
  }
}

export interface PinCheck {
  ok: boolean
  error?: string
  lockedUntil?: number | null
}

/**
 * PIN 校验：失败写 manifest pin_failed(action=enter/export/clear)，
 * 家长中心入口与导出/清空共用 5 次/5 分钟锁定。
 */
export async function validatePin(action: string, pin: unknown): Promise<PinCheck> {
  const actual = getParentPin()
  const isEnter = action === 'enter'
  if (!isEnter && !hasConfiguredPin()) {
    return { ok: false, error: '未设置家长 PIN，导出/清空已禁用' }
  }
  if (!isEnter && !/^\d{4,6}$/.test(actual)) {
    return { ok: false, error: '未设置家长 PIN，导出/清空已禁用' }
  }
  const status = await pinStatus(action)
  if (status.lockedUntil) {
    return { ok: false, error: 'PIN 失败次数过多，请 5 分钟后再试', lockedUntil: status.lockedUntil }
  }
  if (typeof pin === 'string' && pin === actual) return { ok: true }
  const attempts = status.attempts + 1
  const lockedUntil = attempts >= PIN_MAX_FAILURES ? Date.now() + PIN_LOCK_MS : null
  if (store) {
    await store
      .appendManifest('pin_failed', {
        action,
        attempts,
        lockedUntil,
        ts: Date.now(),
        operator: 'parent'
      })
      .catch(() => undefined)
  }
  return {
    ok: false,
    error: lockedUntil ? 'PIN 失败次数过多，已锁定 5 分钟' : 'PIN 不正确',
    lockedUntil
  }
}

/** 家长中心入口校验：未设 PIN 时仍允许默认 1234，但同样计入全局锁定 */
export async function validateParentPin(pin: unknown): Promise<PinCheck> {
  return validatePin('enter', pin)
}

export async function countLogs(filter: TxLogQueryFilter): Promise<number> {
  if (!store) return 0
  try {
    const result = await store.query({ ...filter, page: 1, pageSize: 1 })
    return result.total
  } catch {
    // 500 归零，绝不返回 -1
    return 0
  }
}

export async function queryLogs(filter: TxLogQueryFilter): Promise<TxLogQueryResult> {
  if (!store) return { entries: [], total: 0, durationMs: 0, nextCursor: null }
  const started = Date.now()
  try {
    const result = await store.query(filter)
    return {
      entries: result.entries,
      total: result.total,
      durationMs: result.durationMs || Date.now() - started,
      nextCursor: result.nextCursor,
      days: result.days
    }
  } catch (error) {
    return {
      entries: [],
      total: 0,
      durationMs: Date.now() - started,
      nextCursor: null,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export async function getByDate(date: string): Promise<TxLogEntry[]> {
  if (!store) return []
  try {
    return await store.getByDate(date)
  } catch {
    return []
  }
}

export async function walkRate(entries: TxLogEntry[]): Promise<TxLogWalkRate> {
  if (!store) return { days: [], entries: 0, maxTs: 0, cursor: 0, durationMs: 0, segments: 0 }
  return store.walkRate(entries)
}

export async function txLogStats(): Promise<TxLogStats | null> {
  if (!store) return null
  const segments = await store.segmentInfos()
  const gaps = await store.gapRecords()
  const manifest = await store.manifestRecords()
  const lastGap = gaps[gaps.length - 1]
  const lastClear = [...manifest].reverse().find((record) => record.type === 'clear')
  const manifestBytes = await store.manifestBytes()
  const gapsBytes = await store.gapsBytes()
  const pin = await pinStatus('export')
  const lockedUntil = pin.lockedUntil
  return {
    dir: store.rootDir,
    chainId: store.chainId,
    lastSeq: store.lastSeq,
    retentionDays: store.retentionDays,
    totalBytes: segments.reduce((sum, segment) => sum + segment.bytes, 0),
    maxTotalBytes: 256 * 1024 * 1024,
    maxSegmentBytes: 20 * 1024 * 1024,
    segmentCount: segments.length,
    segments,
    manifestBytes,
    manifestWarning: manifestBytes > 10 * 1024 * 1024,
    gapsBytes,
    gapsWarning: gapsBytes > 10 * 1024 * 1024,
    gapCount: gaps.length,
    lastGapAt: lastGap?.ts ?? null,
    lastGapError: lastGap?.error ?? null,
    hasPin: hasConfiguredPin(),
    pinConfigured: hasConfiguredPin(),
    pinLockedUntil: lockedUntil,
    lastClearAt: lastClear ? lastClear.ts : null,
    lastClearOperator:
      lastClear && typeof lastClear.data.operator === 'string' ? lastClear.data.operator : null,
    lastClearRange:
      lastClear && (lastClear.data.rangeFrom || lastClear.data.rangeTo)
        ? `${String(lastClear.data.rangeFrom ?? '?')} ~ ${String(lastClear.data.rangeTo ?? '?')}`
        : null,
    lastVerify
  }
}

export async function verifyTxLog(): Promise<TxLogVerifyResult | null> {
  if (!store) return null
  lastVerify = await store.verify()
  return lastVerify
}

export async function setRetention(days: unknown): Promise<TxLogRetentionDays | null> {
  if (!store) return null
  return store.setRetention(days)
}

export async function clearLogs(pin: unknown, operator = 'parent'): Promise<TxLogClearResult> {
  if (!store) return { ok: false, error: '事务日志未初始化' }
  const check = await validatePin('clear', pin)
  if (!check.ok) return { ok: false, error: check.error }
  try {
    const result = await store.clearLogs(operator)
    return {
      ok: true,
      removedSegments: result.removedSegments,
      removedEntries: result.removedEntries,
      newChainId: result.newChainId
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export async function purgeBatch(limit: number): Promise<{ removed: number; entries: number }> {
  if (!store) return { removed: 0, entries: 0 }
  try {
    return await store.purgeBatch(limit)
  } catch {
    return { removed: 0, entries: 0 }
  }
}

/**
 * 导出：PIN → 查询 → 临时文件写入成功 → rename → 追加 manifest export 审计。
 * 导出文件不含本次 export 条目（审计只进 manifest）。
 */
export async function exportLogs(request: ExportRequest): Promise<TxLogExportResult> {
  if (!store) return { ok: false, error: '事务日志未初始化' }
  const check = await validatePin('export', request.pin)
  if (!check.ok) return { ok: false, error: check.error }
  const operator = request.operator ?? 'parent'
  try {
    const result = await exportTxLogFile({
      store,
      format: request.format,
      filter: request.filter,
      targetDir: request.targetDir
    })
    if (!result.ok) {
      await store
        .appendManifest('export_failed', {
          format: request.format,
          filter: request.filter,
          operator,
          error: result.error ?? 'export failed',
          ts: Date.now()
        })
        .catch(() => undefined)
      return result
    }
    try {
      await store.appendManifest('export', {
        format: request.format,
        filter: request.filter,
        count: result.count ?? 0,
        fileName: result.path ? result.path.split(/[\\/]/).pop() : '',
        sha256: result.sha256 ?? '',
        bytes: result.bytes ?? 0,
        operator,
        ts: Date.now()
      })
    } catch (auditError) {
      // 文件已成功写出，不伪报 export_failed；审计失败归 gap 并提示
      await store.appendGap(`export:${result.path ?? ''}`, `导出审计写入失败：${String(auditError)}`, 1)
      return { ...result, error: '导出文件已生成，但审计记录写入失败（已记日志缺口）' }
    }
    return result
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    await store
      .appendManifest('export_failed', {
        format: request.format,
        filter: request.filter,
        operator,
        error: message,
        ts: Date.now()
      })
      .catch(() => undefined)
    return { ok: false, error: message }
  }
}

/** 供测试与页面统计用：最近一次清空/失败记录 */
export async function manifestRecords(): Promise<Awaited<ReturnType<TxLogStore['manifestRecords']>>> {
  return store ? store.manifestRecords() : []
}

export async function ensureTxLogDir(userDataDir: string): Promise<string> {
  const dir = txLogDir(userDataDir)
  await fs.mkdir(join(dir, 'segments'), { recursive: true })
  return dir
}
