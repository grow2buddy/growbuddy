/**
 * 事务日志存储（v1.22 P1）。
 *
 * 目录：userData/txlog/
 *   segments/tx-YYYY-MM-DD-0001.jsonl[.gz]
 *   manifest.jsonl   只追加的 trim/clear/pin_failed/export/gaps_head 审计链
 *   gaps.jsonl       业务日志追加失败缺口，独立哈希链
 *   state.json       当前 chainId / 全局 seq / 各链 head
 *   config.json      保留天数（90 / 180）
 *
 * 约束：
 * - 只写本地文件，不碰 SQLite、不参与同步分区；
 * - 段按本地日期 + 20MB 切分；跨天把旧段压成 .jsonl.gz；
 * - 256MB 只统计业务段；manifest / gaps 各 10MB 只告警、不删除；
 * - 先写 manifest trim/clear，再删段；清空换 chainId，seq 继续全局递增。
 */

import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { promises as fs } from 'node:fs'
import { createGunzip, createGzip } from 'node:zlib'
import { pipeline } from 'node:stream/promises'
import type { Readable } from 'node:stream'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { createWriteStream } from 'node:fs'
import type {
  TxLogEntry,
  TxLogGap,
  TxLogManifestRecord,
  TxLogManifestType,
  TxLogQueryFilter,
  TxLogRetentionDays,
  TxLogSegmentInfo,
  TxLogVerifyIssue,
  TxLogVerifyResult,
  TxLogWalkRate
} from '../../shared/txlog/types'
import { hashEntry, hashGap, hashManifest } from './hash'

export const SEGMENT_DIR = 'segments'
export const MANIFEST_FILE = 'manifest.jsonl'
export const GAPS_FILE = 'gaps.jsonl'
export const STATE_FILE = 'state.json'
export const CONFIG_FILE = 'config.json'

export const MAX_SEGMENT_BYTES = 20 * 1024 * 1024
export const MAX_TOTAL_BYTES = 256 * 1024 * 1024
export const MAX_META_BYTES = 10 * 1024 * 1024
export const DEFAULT_RETENTION_DAYS: TxLogRetentionDays = 90

const SEGMENT_PATTERN = /^tx-(\d{4})-(\d{2})-(\d{2})-(\d{4})\.jsonl(\.gz)?$/

export interface TxLogState {
  version: 1
  chainId: string
  lastSeq: number
  headHash: string | null
  manifestSeq: number
  manifestHead: string | null
  gapsSeq: number
  gapsHead: string | null
  gapsCount: number
  currentSegment: string | null
}

export interface TxLogConfig {
  retentionDays: TxLogRetentionDays
}

export interface TxLogStoreOptions {
  dir: string
  now?: () => Date
  maxSegmentBytes?: number
  maxTotalBytes?: number
  retentionDays?: TxLogRetentionDays
  /** 供测试注入 append 失败 */
  failAppend?: () => boolean
  onError?: (message: string, error?: unknown) => void
}

export interface AppendableEntry {
  op: TxLogEntry['op']
  entity: string
  entityId: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  changed: string[] | null
}

export interface AppendResult {
  entries: TxLogEntry[]
  batchHash: string
  bytes: number
  segment: string
}

export interface TrimPlan {
  segments: TxLogSegmentInfo[]
  lastHash: string | null
  lastSeq: number
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 段日界固定 Asia/Shanghai（UTC+8，无夏令时）；ts 仍是 UTC epoch ms */
export const TXLOG_TIMEZONE = 'Asia/Shanghai'
const TXLOG_UTC_OFFSET_MS = 8 * 60 * 60 * 1000

export function localDateKey(ts: number): string {
  const date = new Date(ts + TXLOG_UTC_OFFSET_MS)
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

/** Asia/Shanghai 某日 00:00 对应的 UTC epoch ms */
export function localDayStart(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number)
  return Date.UTC(year, (month ?? 1) - 1, day ?? 1, 0, 0, 0, 0) - TXLOG_UTC_OFFSET_MS
}

function validDateKey(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null
  }
  return value
}

function safeJsonParse<T>(line: string): T | null {
  try {
    return JSON.parse(line) as T
  } catch {
    return null
  }
}

/** gap 错误中的绝对路径占位化，避免把用户目录写进日志 */
function scrubPath(text: string): string {
  return text.replace(/(?:[A-Za-z]:[\\/]|\/)[^\s"'():]+/g, '<path>')
}

function emptyState(): TxLogState {
  return {
    version: 1,
    chainId: randomUUID(),
    lastSeq: 0,
    headHash: null,
    manifestSeq: 0,
    manifestHead: null,
    gapsSeq: 0,
    gapsHead: null,
    gapsCount: 0,
    currentSegment: null
  }
}

export class TxLogStore {
  private readonly dir: string
  private readonly segmentsDir: string
  private readonly now: () => Date
  private readonly maxSegmentBytes: number
  private readonly maxTotalBytes: number
  private readonly failAppend?: () => boolean
  private readonly onError: (message: string, error?: unknown) => void
  private state: TxLogState = emptyState()
  private config: TxLogConfig = { retentionDays: DEFAULT_RETENTION_DAYS }
  private currentSegment: string | null = null
  private currentSize = 0
  private ready = false
  private lastMaintenanceAt = 0

  constructor(options: TxLogStoreOptions) {
    this.dir = options.dir
    this.segmentsDir = join(options.dir, SEGMENT_DIR)
    this.now = options.now ?? (() => new Date())
    this.maxSegmentBytes = options.maxSegmentBytes ?? MAX_SEGMENT_BYTES
    this.maxTotalBytes = options.maxTotalBytes ?? MAX_TOTAL_BYTES
    this.failAppend = options.failAppend
    this.onError = options.onError ?? (() => undefined)
    if (options.retentionDays) this.config.retentionDays = options.retentionDays
  }

  get rootDir(): string {
    return this.dir
  }

  get segmentDirectory(): string {
    return this.segmentsDir
  }

  get chainId(): string {
    return this.state.chainId
  }

  get lastSeq(): number {
    return this.state.lastSeq
  }

  get retentionDays(): TxLogRetentionDays {
    return this.config.retentionDays
  }

  async init(): Promise<void> {
    if (this.ready) return
    await fs.mkdir(this.segmentsDir, { recursive: true })
    await this.dropCompressedSources()
    await this.loadConfig()
    await this.loadState()
    await this.refreshCurrentSegment()
    await this.compressOldSegments()
    this.ready = true
    await this.enforceRetention()
  }

  /** 崩溃可能留下 .jsonl 与 .jsonl.gz 同时存在；gz 已完整，删掉明文源避免重复读 */
  private async dropCompressedSources(): Promise<void> {
    let names: string[] = []
    try {
      names = await fs.readdir(this.segmentsDir)
    } catch {
      return
    }
    const existing = new Set(names)
    for (const name of names) {
      if (!name.endsWith('.jsonl') || !existing.has(`${name}.gz`)) continue
      await fs.unlink(join(this.segmentsDir, name)).catch(() => undefined)
    }
  }

  private async loadConfig(): Promise<void> {
    try {
      const raw = JSON.parse(await fs.readFile(join(this.dir, CONFIG_FILE), 'utf8')) as Partial<TxLogConfig>
      if (raw.retentionDays === 180 || raw.retentionDays === 90) {
        this.config.retentionDays = raw.retentionDays
      }
    } catch {
      // 没有配置就用默认 90 天
    }
  }

  async setRetention(days: unknown): Promise<TxLogRetentionDays> {
    const next: TxLogRetentionDays = Number(days) === 180 ? 180 : 90
    this.config.retentionDays = next
    await this.writeAtomic(join(this.dir, CONFIG_FILE), `${JSON.stringify(this.config, null, 2)}\n`)
    await this.enforceRetention()
    return next
  }

  private async loadState(): Promise<void> {
    let saved: Partial<TxLogState> | null = null
    try {
      saved = JSON.parse(await fs.readFile(join(this.dir, STATE_FILE), 'utf8')) as Partial<TxLogState>
    } catch {
      saved = null
    }
    if (saved) {
      this.state = {
        ...emptyState(),
        ...saved,
        version: 1,
        lastSeq: Number(saved.lastSeq) || 0,
        manifestSeq: Number(saved.manifestSeq) || 0,
        gapsSeq: Number(saved.gapsSeq) || 0,
        gapsCount: Number(saved.gapsCount) || 0
      }
    }
    const segments = await this.listSegments()
    const latest = segments[segments.length - 1]
    if (!saved || !saved.chainId) {
      this.state.chainId = latest?.lastEntry?.chainId ?? randomUUID()
    }
    if (latest?.lastEntry) {
      this.state.lastSeq = Math.max(this.state.lastSeq, latest.lastEntry.seq)
      this.state.headHash = latest.lastEntry.hash
      if (!saved?.chainId) this.state.chainId = latest.lastEntry.chainId
    }
    await this.loadMetaChains()
  }

  private async loadMetaChains(): Promise<void> {
    const manifest = await this.readLastRecord<TxLogManifestRecord>(join(this.dir, MANIFEST_FILE))
    if (manifest) {
      this.state.manifestSeq = Math.max(this.state.manifestSeq, manifest.mseq)
      this.state.manifestHead = manifest.hash
    }
    const gap = await this.readLastRecord<TxLogGap>(join(this.dir, GAPS_FILE))
    if (gap) {
      this.state.gapsSeq = Math.max(this.state.gapsSeq, gap.gseq)
      this.state.gapsHead = gap.hash
      this.state.gapsCount = Math.max(this.state.gapsCount, gap.gseq)
    }
  }

  private async refreshCurrentSegment(): Promise<void> {
    const today = localDateKey(this.now().getTime())
    const segments = await this.listSegments()
    const candidates = segments.filter((segment) => segment.date === today && !segment.compressed)
    const latest = candidates[candidates.length - 1]
    if (latest && latest.bytes < this.maxSegmentBytes) {
      this.currentSegment = latest.name
      this.currentSize = latest.bytes
      return
    }
    this.currentSegment = null
    this.currentSize = 0
  }

  private async persistState(): Promise<void> {
    await this.writeAtomic(join(this.dir, STATE_FILE), `${JSON.stringify(this.state, null, 2)}\n`)
  }

  private async writeAtomic(path: string, content: string): Promise<void> {
    const tmp = `${path}.tmp`
    await fs.writeFile(tmp, content, 'utf8')
    await fs.rename(tmp, path)
  }

  private async readLastRecord<T>(path: string): Promise<T | null> {
    let last: T | null = null
    try {
      const stream = createReadStream(path, { encoding: 'utf8' })
      const lines = createInterface({ input: stream, crlfDelay: Infinity })
      for await (const line of lines) {
        if (!line.trim()) continue
        const parsed = safeJsonParse<T>(line)
        if (parsed) last = parsed
      }
    } catch {
      return null
    }
    return last
  }

  /** 段文件元数据（只 stat，不读内容），查询/压缩/导出都用它 */
  private async listSegmentFiles(): Promise<TxLogSegmentInfo[]> {
    let names: string[]
    try {
      names = (await fs.readdir(this.segmentsDir)).filter((name) => SEGMENT_PATTERN.test(name))
    } catch {
      return []
    }
    const out: TxLogSegmentInfo[] = []
    for (const name of names.sort()) {
      const match = SEGMENT_PATTERN.exec(name)
      if (!match) continue
      const date = `${match[1]}-${match[2]}-${match[3]}`
      const compressed = Boolean(match[5])
      let bytes = 0
      try {
        bytes = (await fs.stat(join(this.segmentsDir, name))).size
      } catch {
        continue
      }
      out.push({ name, date, bytes, compressed, count: 0 })
    }
    return out
  }

  /** 段元数据 + 条数 + 最后一条；用于初始化对齐、保留与清空 */
  private async listSegments(): Promise<
    Array<TxLogSegmentInfo & { lastEntry: TxLogEntry | null }>
  > {
    const files = await this.listSegmentFiles()
    const out: Array<TxLogSegmentInfo & { lastEntry: TxLogEntry | null }> = []
    for (const file of files) {
      let lastEntry: TxLogEntry | null = null
      let count = 0
      await this.forEachEntryInSegment(file.name, (entry) => {
        lastEntry = entry
        count += 1
      })
      out.push({ ...file, count, lastEntry })
    }
    return out
  }

  async segmentInfos(): Promise<TxLogSegmentInfo[]> {
    return this.listSegments()
  }

  private async segmentNameForToday(): Promise<string> {
    const date = localDateKey(this.now().getTime())
    const prefix = `tx-${date}-`
    const names: string[] = []
    try {
      for (const name of await fs.readdir(this.segmentsDir)) {
        if (name.startsWith(prefix) && !name.endsWith('.gz') && SEGMENT_PATTERN.test(name)) {
          names.push(name)
        }
      }
    } catch {
      // 目录不可读时直接落到 0001
    }
    const index =
      names
        .map((name) => Number(/-(\d{4})\.jsonl$/.exec(name)?.[1] ?? 0))
        .reduce((max, value) => Math.max(max, value), 0) + 1
    return `tx-${date}-${String(index).padStart(4, '0')}.jsonl`
  }

  private async ensureSegment(nextBytes: number): Promise<string> {
    const today = localDateKey(this.now().getTime())
    const currentDate = this.currentSegment ? this.currentSegment.slice(3, 13) : null
    const needsRotate =
      !this.currentSegment ||
      currentDate !== today ||
      this.currentSize + nextBytes > this.maxSegmentBytes
    if (needsRotate) {
      if (currentDate && currentDate !== today) await this.compressOldSegments()
      await fs.mkdir(this.segmentsDir, { recursive: true })
      const name = await this.segmentNameForToday()
      this.currentSegment = name
      this.currentSize = 0
      await fs.writeFile(join(this.segmentsDir, name), '', 'utf8')
    }
    const path = join(this.segmentsDir, this.currentSegment as string)
    return path
  }

  /**
   * AppendBatch：先算好整批 seq/hash，再一次性写入；失败截断回原大小，绝不落半批。
   */
  async appendBatch(items: AppendableEntry[]): Promise<AppendResult> {
    await this.init()
    if (items.length === 0) return { entries: [], batchHash: hashEntryEmpty(), bytes: 0, segment: '' }
    const now = this.now().getTime()
    const entries: TxLogEntry[] = []
    let prevHash = this.state.headHash
    let seq = this.state.lastSeq
    for (const item of items) {
      seq += 1
      const base: Omit<TxLogEntry, 'hash'> = {
        seq,
        ts: now,
        chainId: this.state.chainId,
        op: item.op,
        entity: item.entity,
        entityId: item.entityId,
        before: item.before,
        after: item.after,
        changed: item.changed,
        prevHash
      }
      const entry: TxLogEntry = { ...base, hash: hashEntry(base) }
      entries.push(entry)
      prevHash = entry.hash
    }
    const payload = `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`
    const bytes = Buffer.byteLength(payload, 'utf8')
    const path = await this.ensureSegment(bytes)
    const beforeSize = this.currentSize
    if (this.failAppend?.()) {
      const error = new Error('injected txlog append failure')
      throw error
    }
    const handle = await fs.open(path, 'a')
    try {
      await handle.write(Buffer.from(payload, 'utf8'))
    } catch (error) {
      await handle.truncate(beforeSize).catch(() => undefined)
      await handle.close().catch(() => undefined)
      throw error
    }
    await handle.close()
    this.currentSize = beforeSize + bytes
    this.state.lastSeq = seq
    this.state.headHash = prevHash
    await this.persistState()
    await this.maybeMaintain()
    return {
      entries,
      batchHash: createHash('sha256').update(payload, 'utf8').digest('hex'),
      bytes,
      segment: this.currentSegment ?? ''
    }
  }

  private async maybeMaintain(): Promise<void> {
    const now = this.now().getTime()
    if (now - this.lastMaintenanceAt < 60 * 60 * 1000) return
    this.lastMaintenanceAt = now
    const bytes = await this.totalBusinessBytes()
    if (bytes > this.maxTotalBytes) await this.enforceRetention()
  }

  private async totalBusinessBytes(): Promise<number> {
    const segments = await this.listSegments()
    return segments.reduce((sum, segment) => sum + segment.bytes, 0)
  }

  /** 跨天压缩：旧日期的 .jsonl -> .jsonl.gz，当前段保持明文便于追加 */
  async compressOldSegments(): Promise<number> {
    const today = localDateKey(this.now().getTime())
    const segments = await this.listSegmentFiles()
    let compressed = 0
    for (const segment of segments) {
      if (segment.compressed || segment.date >= today) continue
      const source = join(this.segmentsDir, segment.name)
      const target = `${source}.gz`
      try {
        await pipeline(
          createReadStream(source),
          createGzip({ level: 6 }),
          createWriteStream(`${target}.tmp`)
        )
        await fs.rename(`${target}.tmp`, target)
        await fs.unlink(source)
        compressed += 1
      } catch (error) {
        this.onError(`[txlog] 压缩旧段失败 ${segment.name}`, error)
        await fs.rm(`${target}.tmp`, { force: true }).catch(() => undefined)
      }
    }
    if (compressed > 0 && this.currentSegment && !this.currentSegment.endsWith('.gz')) {
      try {
        const info = await fs.stat(join(this.segmentsDir, this.currentSegment))
        this.currentSize = info.size
      } catch {
        this.currentSegment = null
      }
    }
    return compressed
  }

  /**
   * 保留与总大小治理。
   * - 先按保留天数（本地日界）挑旧段；
   * - 再按 256MB 总上限从最旧段删到不超限；
   * - 每批删除前先写 manifest trim，记录被删段信息与最后 hash/seq。
   */
  async enforceRetention(operator = 'system'): Promise<{ removed: number; entries: number }> {
    await this.init()
    const segments = await this.listSegments()
    if (segments.length === 0) return { removed: 0, entries: 0 }
    const today = localDateKey(this.now().getTime())
    // 保留天数按固定 UTC+8 日界回推，避免宿主时区/夏令时改变截止日
    const cutoffKey = localDateKey(
      localDayStart(today) - this.config.retentionDays * 24 * 60 * 60 * 1000
    )

    const retention: typeof segments = []
    const size: typeof segments = []
    let total = segments.reduce((sum, segment) => sum + segment.bytes, 0)
    for (const segment of segments) {
      if (segment.date < cutoffKey && segment.name !== this.currentSegment) {
        retention.push(segment)
        total -= segment.bytes
      }
    }
    const remaining = segments.filter((segment) => !retention.includes(segment))
    while (total > this.maxTotalBytes && remaining.length > 1) {
      const oldest = remaining.shift()
      if (!oldest || oldest.name === this.currentSegment) break
      size.push(oldest)
      total -= oldest.bytes
    }

    let removed = 0
    let entries = 0
    if (retention.length > 0) {
      const result = await this.trimSegments(retention, 'retention', operator)
      removed += result.removed
      entries += result.entries
    }
    if (size.length > 0) {
      const result = await this.trimSegments(size, 'size', operator)
      removed += result.removed
      entries += result.entries
    }
    return { removed, entries }
  }

  /** 有界批删：单批最多 limit 个段，供 batch-purge 使用 */
  async purgeBatch(limit: number, operator = 'parent'): Promise<{ removed: number; entries: number }> {
    await this.init()
    const safeLimit = Math.max(1, Math.min(50, Math.floor(limit) || 10))
    const segments = (await this.listSegments())
      .filter((segment) => segment.name !== this.currentSegment)
      .slice(0, safeLimit)
    if (segments.length === 0) return { removed: 0, entries: 0 }
    return this.trimSegments(segments, 'size', operator)
  }

  private async trimSegments(
    segments: Array<TxLogSegmentInfo & { lastEntry: TxLogEntry | null }>,
    reason: 'retention' | 'size' | 'clear',
    operator: string
  ): Promise<{ removed: number; entries: number }> {
    const last = segments[segments.length - 1]
    const lastEntry = last?.lastEntry ?? null
    const chainId = lastEntry?.chainId ?? this.state.chainId
    const record = {
      reason,
      operator,
      chainId,
      segments: segments.map((segment) => ({
        name: segment.name,
        from: segment.date,
        to: segment.date,
        count: segment.count
      })),
      lastHash: lastEntry?.hash ?? null,
      lastSeq: lastEntry?.seq ?? 0,
      from: segments[0]?.date ?? null,
      to: last?.date ?? null,
      count: segments.reduce((sum, segment) => sum + segment.count, 0)
    }
    await this.appendManifest('trim', record)
    let removed = 0
    let entries = 0
    for (const segment of segments) {
      try {
        await fs.unlink(join(this.segmentsDir, segment.name))
        removed += 1
        entries += segment.count
      } catch (error) {
        this.onError(`[txlog] 删除段失败 ${segment.name}`, error)
      }
    }
    if (this.currentSegment && segments.some((segment) => segment.name === this.currentSegment)) {
      this.currentSegment = null
      this.currentSize = 0
    }
    return { removed, entries }
  }

  /** manifest 只追加：trim/clear/pin_failed/export/export_failed/gaps_head 永不因容量删除 */
  async appendManifest(type: TxLogManifestType, data: Record<string, unknown>): Promise<TxLogManifestRecord> {
    const base = {
      mseq: this.state.manifestSeq + 1,
      ts: this.now().getTime(),
      type,
      data,
      prevHash: this.state.manifestHead
    }
    const record: TxLogManifestRecord = { ...base, hash: hashManifest(base) }
    const payload = `${JSON.stringify(record)}\n`
    await fs.appendFile(join(this.dir, MANIFEST_FILE), payload, 'utf8')
    this.state.manifestSeq = record.mseq
    this.state.manifestHead = record.hash
    await this.persistState()
    return record
  }

  /** 缺口独立哈希链；manifest 同步记录 gaps head/hash */
  async appendGap(txnId: string, error: string, count: number): Promise<TxLogGap | null> {
    const base = {
      gseq: this.state.gapsSeq + 1,
      ts: this.now().getTime(),
      txnId,
      error: scrubPath(error).slice(0, 500),
      count: Math.max(0, Math.floor(count)),
      prevHash: this.state.gapsHead
    }
    const record: TxLogGap = { ...base, hash: hashGap(base) }
    try {
      await fs.appendFile(join(this.dir, GAPS_FILE), `${JSON.stringify(record)}\n`, 'utf8')
    } catch (failure) {
      this.onError('[txlog] 写 gap 失败', failure)
      return null
    }
    this.state.gapsSeq = record.gseq
    this.state.gapsHead = record.hash
    this.state.gapsCount = record.gseq
    await this.persistState().catch((failure) => {
      this.onError('[txlog] 保存 gap 状态失败', failure)
    })
    try {
      await this.appendManifest('gaps_head', {
        head: record.hash,
        lastSeq: record.gseq,
        count: record.gseq,
        at: record.ts
      })
    } catch (failure) {
      this.onError('[txlog] manifest 记录 gaps head 失败', failure)
    }
    return record
  }

  private async forEachEntryInSegment(
    name: string,
    visitor: (entry: TxLogEntry) => void,
    onBadLine?: (line: string) => void
  ): Promise<void> {
    const path = join(this.segmentsDir, name)
    let stream: Readable
    if (name.endsWith('.gz')) {
      stream = createReadStream(path).pipe(createGunzip())
      stream.setEncoding('utf8')
    } else {
      stream = createReadStream(path, { encoding: 'utf8' })
    }
    const lines = createInterface({ input: stream, crlfDelay: Infinity })
    for await (const line of lines) {
      if (!line.trim()) continue
      const parsed = safeJsonParse<TxLogEntry>(line)
      if (!parsed) {
        onBadLine?.(line)
        continue
      }
      visitor(parsed)
    }
  }

  /** 按时间/实体/操作筛选；游标分页按条目自身 ts 对应的本地日期与 seq 单调前进 */
  async query(filter: TxLogQueryFilter = {}): Promise<{
    entries: TxLogEntry[]
    total: number
    days: Array<{ date: string; count: number }>
    cursor: number
    nextCursor: number | null
    segments: number
    durationMs: number
  }> {
    const started = Date.now()
    await this.init()
    const from = validDateKey(filter.from)
    const to = validDateKey(filter.to)
    const entity = typeof filter.entity === 'string' && filter.entity ? filter.entity : null
    const op = typeof filter.op === 'string' && filter.op ? filter.op : null
    const cursor = Number.isFinite(filter.cursor) ? Number(filter.cursor) : 0
    const limit = Math.max(1, Math.min(200, Number(filter.pageSize) || 50))
    const page = Math.max(1, Number(filter.page) || 1)
    const segments = await this.listSegmentFiles()
    const matches: TxLogEntry[] = []
    const dayCounts = new Map<string, number>()
    for (const segment of segments) {
      await this.forEachEntryInSegment(segment.name, (entry) => {
        const date = localDateKey(entry.ts)
        if (from && date < from) return
        if (to && date > to) return
        if (entity && entry.entity !== entity) return
        if (op && entry.op !== op) return
        if (cursor && entry.seq <= cursor) return
        matches.push(entry)
        dayCounts.set(date, (dayCounts.get(date) ?? 0) + 1)
      })
    }
    matches.sort((left, right) => left.seq - right.seq)
    const total = matches.length
    const start = filter.cursor ? 0 : (page - 1) * limit
    const slice = matches.slice(start, start + limit)
    const nextCursor = slice.length > 0 ? slice[slice.length - 1].seq : null
    return {
      entries: slice,
      total,
      days: [...dayCounts.entries()]
        .map(([date, count]) => ({ date, count }))
        .sort((left, right) => left.date.localeCompare(right.date)),
      cursor: nextCursor ?? cursor,
      nextCursor,
      segments: segments.length,
      durationMs: Date.now() - started
    }
  }

  /** 按本地日期取日志（页面/API 同一口径：条目自身 ts，不用扫描时刻） */
  async getByDate(dateKey: string): Promise<TxLogEntry[]> {
    const all: TxLogEntry[] = []
    let cursor = 0
    for (let guard = 0; guard < 1000; guard += 1) {
      const result = await this.query({ from: dateKey, to: dateKey, cursor, pageSize: 200 })
      if (result.entries.length === 0) break
      all.push(...result.entries)
      cursor = result.cursor
      if (result.entries.length < 200) break
    }
    return all
  }

  /** 按天分布 + 单调游标；供页面/诊断复用 */
  walkRate(entries: TxLogEntry[], durationMs = 0, segments = 0): TxLogWalkRate {
    const days = new Map<string, number>()
    let maxTs = 0
    let cursor = 0
    for (const entry of entries) {
      const date = localDateKey(entry.ts)
      days.set(date, (days.get(date) ?? 0) + 1)
      maxTs = Math.max(maxTs, entry.ts)
      cursor = Math.max(cursor, entry.seq)
    }
    return {
      days: [...days.entries()]
        .map(([date, count]) => ({ date, count }))
        .sort((left, right) => left.date.localeCompare(right.date)),
      entries: entries.length,
      maxTs,
      cursor,
      durationMs,
      segments
    }
  }

  /** 校验业务链、manifest 链与 gaps 链 */
  async verify(): Promise<TxLogVerifyResult> {
    const started = Date.now()
    const segments = await this.listSegments()
    const manifest = await this.readManifest()
    const trimHashes = new Map<string, Set<string>>()
    for (const record of manifest) {
      if (record.type !== 'trim' || typeof record.data.lastHash !== 'string') continue
      const chainId = typeof record.data.chainId === 'string' ? record.data.chainId : ''
      if (!chainId) continue
      const set = trimHashes.get(chainId) ?? new Set<string>()
      set.add(record.data.lastHash)
      trimHashes.set(chainId, set)
    }
    const issues: TxLogVerifyIssue[] = []
    let checked = 0
    let previous: TxLogEntry | null = null
    let first = true
    let boundaries = 0
    for (const segment of segments) {
      await this.forEachEntryInSegment(
        segment.name,
        (entry) => {
          checked += 1
          const { hash: actualHash, ...rest } = entry
          if (hashEntry(rest) !== actualHash) {
            issues.push({
              kind: 'hash_mismatch',
              detail: `第 ${entry.seq} 条 hash 不匹配`,
              seq: entry.seq,
              segment: segment.name
            })
          }
          if (first) {
            first = false
            if (entry.prevHash && !trimHashes.get(entry.chainId)?.has(entry.prevHash)) {
              issues.push({
                kind: 'chain_break',
                detail: `首个保留条目 prevHash 不在同 chainId 的 manifest trim 边界内`,
                seq: entry.seq,
                segment: segment.name
              })
            } else if (entry.prevHash) {
              boundaries += 1
            }
          } else if (previous) {
            if (entry.prevHash !== previous.hash) {
              issues.push({
                kind: 'chain_break',
                detail: `第 ${entry.seq} 条 prevHash 与上一条 hash 不一致`,
                seq: entry.seq,
                segment: segment.name
              })
            }
            if (entry.seq <= previous.seq) {
              issues.push({
                kind: 'seq_regression',
                detail: `seq 未单调递增：${previous.seq} -> ${entry.seq}`,
                seq: entry.seq,
                segment: segment.name
              })
            }
            if (entry.chainId !== previous.chainId) {
              issues.push({
                kind: 'chain_change',
                detail: `保留段内 chainId 变化：${previous.chainId} -> ${entry.chainId}`,
                seq: entry.seq,
                segment: segment.name
              })
            }
          }
          previous = entry
        },
        (line) => {
          issues.push({
            kind: 'hash_mismatch',
            detail: `段 ${segment.name} 存在无法解析的行（${line.slice(0, 40)}…）`,
            segment: segment.name
          })
        }
      )
    }

    const manifestResult = verifyManifestChain(manifest, issues)
    const gaps = await this.readGaps()
    const gapsResult = verifyGapChain(gaps, issues)
    if (gaps.length > 0) {
      const latestHead = [...manifest].reverse().find((record) => record.type === 'gaps_head')
      if (latestHead) {
        const latestGap = gaps[gaps.length - 1]
        if (latestHead.data.head !== latestGap.hash || Number(latestHead.data.lastSeq) !== latestGap.gseq) {
          issues.push({
            kind: 'gaps_head',
            detail: 'manifest 记录的 gaps head 与 gaps.jsonl 实际末条不一致'
          })
        }
      }
    }
    return {
      ok: issues.length === 0,
      checkedEntries: checked,
      checkedSegments: segments.length,
      manifestOk: manifestResult,
      gapsOk: gapsResult,
      trimmedBoundaries: boundaries,
      issues,
      durationMs: Date.now() - started,
      checkedAt: Date.now()
    }
  }

  private async readManifest(): Promise<TxLogManifestRecord[]> {
    return this.readLines<TxLogManifestRecord>(join(this.dir, MANIFEST_FILE))
  }

  private async readGaps(): Promise<TxLogGap[]> {
    return this.readLines<TxLogGap>(join(this.dir, GAPS_FILE))
  }

  private async readLines<T>(path: string): Promise<T[]> {
    const out: T[] = []
    try {
      const stream = createReadStream(path, { encoding: 'utf8' })
      const lines = createInterface({ input: stream, crlfDelay: Infinity })
      for await (const line of lines) {
        if (!line.trim()) continue
        const parsed = safeJsonParse<T>(line)
        if (parsed) out.push(parsed)
      }
    } catch {
      return []
    }
    return out
  }

  async manifestRecords(): Promise<TxLogManifestRecord[]> {
    return this.readManifest()
  }

  async gapRecords(): Promise<TxLogGap[]> {
    return this.readGaps()
  }

  async manifestBytes(): Promise<number> {
    return this.fileSize(join(this.dir, MANIFEST_FILE))
  }

  async gapsBytes(): Promise<number> {
    return this.fileSize(join(this.dir, GAPS_FILE))
  }

  private async fileSize(path: string): Promise<number> {
    try {
      return (await fs.stat(path)).size
    } catch {
      return 0
    }
  }

  /** 清空：先 manifest clear，再删段；chainId 换新，seq 继续 */
  async clearLogs(operator: string): Promise<{
    removedSegments: number
    removedEntries: number
    newChainId: string
  }> {
    await this.init()
    const segments = await this.listSegments()
    const last = segments[segments.length - 1]
    const newChainId = randomUUID()
    await this.appendManifest('clear', {
      rangeFrom: segments[0]?.date ?? null,
      rangeTo: last?.date ?? null,
      segments: segments.map((segment) => segment.name),
      count: segments.reduce((sum, segment) => sum + segment.count, 0),
      oldChainId: this.state.chainId,
      oldLastHash: this.state.headHash,
      oldLastSeq: this.state.lastSeq,
      newChainId,
      operator
    })
    let removedSegments = 0
    let removedEntries = 0
    for (const segment of segments) {
      try {
        await fs.unlink(join(this.segmentsDir, segment.name))
        removedSegments += 1
        removedEntries += segment.count
      } catch (error) {
        this.onError(`[txlog] 清空删除段失败 ${segment.name}`, error)
      }
    }
    this.state.chainId = newChainId
    this.state.headHash = null
    this.currentSegment = null
    this.currentSize = 0
    await this.persistState()
    // 清空后仍执行保留策略：旧段已删，但后续仍按 90/180 天与 256MB 治理
    await this.enforceRetention(operator)
    return { removedSegments, removedEntries, newChainId }
  }

  /** 读取某个段的原始文件哈希（压缩段即 .gz 字节），供 ZIP 导出 manifest.json 使用 */
  async segmentHash(name: string): Promise<string> {
    const hash = createHash('sha256')
    await pipeline(createReadStream(join(this.segmentsDir, name)), hash)
    return hash.digest('hex')
  }

  /** 压缩段的明文字节哈希；未压缩段与 segmentHash 相同 */
  async segmentPlaintextHash(name: string): Promise<string> {
    const hash = createHash('sha256')
    const source = createReadStream(join(this.segmentsDir, name))
    if (name.endsWith('.gz')) {
      await pipeline(source, createGunzip(), hash)
    } else {
      await pipeline(source, hash)
    }
    return hash.digest('hex')
  }

  /** 遍历所有段（导出用），按 seq 升序 */
  async scan(visitor: (entry: TxLogEntry, segment: string) => void): Promise<void> {
    await this.init()
    const segments = await this.listSegmentFiles()
    for (const segment of segments) {
      await this.forEachEntryInSegment(segment.name, (entry) => visitor(entry, segment.name))
    }
  }
}

function hashEntryEmpty(): string {
  return createHash('sha256').update('', 'utf8').digest('hex')
}

function verifyManifestChain(
  records: TxLogManifestRecord[],
  issues: TxLogVerifyIssue[]
): boolean {
  let previous: TxLogManifestRecord | null = null
  let ok = true
  for (const record of records) {
    const { hash: _hash, ...rest } = record
    if (hashManifest(rest) !== record.hash) {
      issues.push({
        kind: 'manifest_chain',
        detail: `manifest 第 ${record.mseq} 条 hash 不匹配`
      })
      ok = false
    }
    const expected = previous ? previous.hash : null
    if (record.prevHash !== expected) {
      issues.push({
        kind: 'manifest_chain',
        detail: `manifest 第 ${record.mseq} 条 prevHash 断链`
      })
      ok = false
    }
    if (record.mseq <= (previous?.mseq ?? 0)) {
      issues.push({
        kind: 'manifest_chain',
        detail: `manifest mseq 未递增：${record.mseq}`
      })
      ok = false
    }
    previous = record
  }
  return ok
}

function verifyGapChain(gaps: TxLogGap[], issues: TxLogVerifyIssue[]): boolean {
  let previous: TxLogGap | null = null
  let ok = true
  for (const gap of gaps) {
    const { hash: _hash, ...rest } = gap
    if (hashGap(rest) !== gap.hash) {
      issues.push({ kind: 'gaps_chain', detail: `gap 第 ${gap.gseq} 条 hash 不匹配` })
      ok = false
    }
    const expected = previous ? previous.hash : null
    if (gap.prevHash !== expected) {
      issues.push({ kind: 'gaps_chain', detail: `gap 第 ${gap.gseq} 条 prevHash 断链` })
      ok = false
    }
    if (gap.gseq <= (previous?.gseq ?? 0)) {
      issues.push({ kind: 'gaps_chain', detail: `gap gseq 未递增：${gap.gseq}` })
      ok = false
    }
    previous = gap
  }
  return ok
}
