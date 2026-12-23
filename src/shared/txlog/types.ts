/**
 * v1.22 事务日志（P1）公共类型。
 *
 * 日志只落在 userData/txlog 下的 JSONL，不写 SQLite、不进同步分区；
 * 这里只定义可序列化结构，读写与哈希实现放在主进程。
 */

/** 单条业务日志的操作类型 */
export type TxLogOp =
  | 'create'
  | 'update'
  | 'delete'
  /** v1.23：转账作废（transfer.void），与 update 区分，字符串向后兼容 */
  | 'void'
  | 'batch'
  | 'restore'
  | 'import'
  | 'migrate'
  | 'sync'
  | 'intent'
  | 'result'

/** 日志条目哈希字段（除 hash 外 10 字段；哈希输入按字典序规范化） */
export const TXLOG_HASH_FIELDS = [
  'after',
  'before',
  'chainId',
  'changed',
  'entity',
  'entityId',
  'op',
  'prevHash',
  'seq',
  'ts'
] as const

export interface TxLogEntry {
  /** 全局单调序号：跨段、跨清空都不重置 */
  seq: number
  /** 写入时刻，UTC epoch 毫秒 */
  ts: number
  /** 清空后换新链，正常情况下同一段内不变 */
  chainId: string
  op: TxLogOp
  /** 集合名（与 AppData 字段一致），批量/恢复类为 '*' 或 'settings' */
  entity: string
  /** 本地业务原始 ID；无单条主键时为 null */
  entityId: string | null
  /** 删除时存全量 before；更新时为 null */
  before: Record<string, unknown> | null
  /** 新增/更新时存 after；删除时为 null */
  after: Record<string, unknown> | null
  /** 更新时的变更字段名；永久敏感字段只留字段名并配 [redacted] */
  changed: string[] | null
  /** 同链上一条的 hash；首条为 null 或 trim checkpoint 的 lastHash */
  prevHash: string | null
  hash: string
}

export interface TxLogGap {
  gseq: number
  ts: number
  /** 一次业务事务的标识（由调用方传入或自动生成） */
  txnId: string
  error: string
  /** 本应写入但失败的条目数 */
  count: number
  prevHash: string | null
  hash: string
}

export type TxLogManifestType =
  | 'trim'
  | 'clear'
  | 'pin_failed'
  | 'export'
  | 'export_failed'
  | 'gaps_head'
  | 'compress'

export interface TxLogSegmentRange {
  name: string
  from: string | null
  to: string | null
  count: number
}

export interface TxLogManifestRecord {
  mseq: number
  ts: number
  type: TxLogManifestType
  data: Record<string, unknown>
  prevHash: string | null
  hash: string
}

export interface TxLogQueryFilter {
  /** 本地日期 YYYY-MM-DD（含） */
  from?: string
  /** 本地日期 YYYY-MM-DD（含） */
  to?: string
  entity?: string
  op?: TxLogOp | ''
  /** 游标分页：返回 seq > cursor 的条目，单调不回退 */
  cursor?: number
  /** 兼容页码分页：1 起 */
  page?: number
  pageSize?: number
}

export interface TxLogDayBucket {
  date: string
  count: number
}

/** 走日志的速率/按天分布：游标取条目自身 ts 与 seq，单调不回退 */
export interface TxLogWalkRate {
  days: TxLogDayBucket[]
  entries: number
  maxTs: number
  cursor: number
  durationMs: number
  segments: number
}

export interface TxLogQueryResult {
  entries: TxLogEntry[]
  total: number
  durationMs: number
  /** 下一页游标；没有更多时为 null */
  nextCursor: number | null
  days?: TxLogDayBucket[]
  /** 接口异常时归零并带错误；不返回 -1 */
  error?: string
}

export interface TxLogSegmentInfo {
  name: string
  date: string
  bytes: number
  compressed: boolean
  count: number
}

export interface TxLogStats {
  dir: string
  chainId: string
  lastSeq: number
  retentionDays: number
  totalBytes: number
  maxTotalBytes: number
  maxSegmentBytes: number
  segmentCount: number
  segments: TxLogSegmentInfo[]
  manifestBytes: number
  manifestWarning: boolean
  gapsBytes: number
  gapsWarning: boolean
  gapCount: number
  lastGapAt: number | null
  lastGapError: string | null
  hasPin: boolean
  /** 用户是否显式设置过 PIN（默认 1234 为 false；自设 1234 为 true） */
  pinConfigured: boolean
  pinLockedUntil: number | null
  /** 最近一次清空元记录（时间/操作者/范围），来自 manifest clear */
  lastClearAt: number | null
  lastClearOperator: string | null
  lastClearRange: string | null
  lastVerify: TxLogVerifyResult | null
}

export interface TxLogVerifyIssue {
  kind:
    | 'hash_mismatch'
    | 'chain_break'
    | 'seq_regression'
    | 'chain_change'
    | 'manifest_chain'
    | 'gaps_chain'
    | 'gaps_head'
  detail: string
  seq?: number
  segment?: string
}

export interface TxLogVerifyResult {
  ok: boolean
  checkedEntries: number
  checkedSegments: number
  manifestOk: boolean
  gapsOk: boolean
  trimmedBoundaries: number
  issues: TxLogVerifyIssue[]
  durationMs: number
  checkedAt: number
}

export type TxLogExportFormat = 'jsonl' | 'csv' | 'zip'

export interface TxLogExportResult {
  ok: boolean
  path?: string
  count?: number
  bytes?: number
  sha256?: string
  error?: string
}

export interface TxLogClearResult {
  ok: boolean
  removedSegments?: number
  removedEntries?: number
  newChainId?: string
  error?: string
}

export interface TxLogPinStatus {
  hasPin: boolean
  lockedUntil: number | null
  attempts: number
}

/** 允许的保留天数：默认 90，可配 180 */
export type TxLogRetentionDays = 90 | 180

/** 页面/接口共用的空结果，任何异常都归零而不是 -1 */
export const EMPTY_TXLOG_QUERY: TxLogQueryResult = {
  entries: [],
  total: 0,
  durationMs: 0,
  nextCursor: null
}
