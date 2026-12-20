/** 事务日志哈希：SHA-256 小写 hex，输入使用固定字段顺序的规范化 JSON */

import { createHash } from 'node:crypto'
import { canonicalHashPayload, canonicalRecordPayload } from '../../shared/txlog/canonical'
import type { TxLogEntry } from '../../shared/txlog/types'

export function sha256Hex(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex')
}

/** 单条业务日志的哈希输入（不含 hash 自身） */
export function entryHashInput(entry: Omit<TxLogEntry, 'hash'>): string {
  return canonicalHashPayload({
    seq: entry.seq,
    ts: entry.ts,
    chainId: entry.chainId,
    op: entry.op,
    entity: entry.entity,
    entityId: entry.entityId,
    before: entry.before,
    after: entry.after,
    changed: entry.changed,
    prevHash: entry.prevHash
  })
}

export function hashEntry(entry: Omit<TxLogEntry, 'hash'>): string {
  return sha256Hex(entryHashInput(entry))
}

/** gap 独立链：字典序规范化 */
export function hashGap(fields: Record<string, unknown>): string {
  return sha256Hex(canonicalRecordPayload(fields))
}

/** manifest 独立链：字典序规范化 */
export function hashManifest(fields: Record<string, unknown>): string {
  return sha256Hex(canonicalRecordPayload(fields))
}

/** 批哈希：整批实际写入字节的 SHA-256，用于 AppendBatch 单次写校验 */
export function hashBatch(payload: string): string {
  return sha256Hex(payload)
}
