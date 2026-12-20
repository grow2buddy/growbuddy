/** 业务数据 diff：把一次 saveAppData 的全量快照拆成事务日志条目 */

import { COLLECTIONS } from '../db/schema'
import { canonicalJson } from './canonical'
import {
  changedFields,
  entityIdOf,
  isSensitiveField,
  sanitizeRecord
} from './privacy'

export type TxLogChangeOp = 'create' | 'update' | 'delete' | 'void'

export interface TxLogChangeItem {
  op: TxLogChangeOp
  entity: string
  entityId: string | null
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
  changed: string[] | null
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}
}

function collectionId(entity: string, record: Record<string, unknown>): string {
  return entityIdOf(entity, record) ?? canonicalJson(record)
}

function collectionMap(
  entity: string,
  items: unknown
): Map<string, Record<string, unknown>> {
  const map = new Map<string, Record<string, unknown>>()
  if (!Array.isArray(items)) return map
  for (const item of items) {
    const record = asRecord(item)
    map.set(collectionId(entity, record), record)
  }
  return map
}

function sameValue(left: unknown, right: unknown): boolean {
  if (left === undefined && right === undefined) return true
  return canonicalJson(left ?? null) === canonicalJson(right ?? null)
}

/** 只记录字段名，不落 settings 的值；敏感字段额外带 [redacted] */
function settingsChanged(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  const out: string[] = []
  for (const key of [...keys].sort()) {
    if (sameValue(before[key], after[key])) continue
    out.push(isSensitiveField(key) ? `${key}:[redacted]` : key)
  }
  return out
}

/**
 * 计算一次写入产生的业务变更。
 *
 * 规则：
 * - 新增：after = 白名单裁剪后的整条记录；
 * - 更新：before = 旧值（白名单化，至少含 changed 字段），after = 新值全量 + changed 字段名；
 * - 删除：before = 白名单裁剪后的全量记录；
 * - settings：只记变更字段名，不落任何配置值；
 * - meta/派生计数不参与 diff（activeChildId 属于 UI 导航，不入日志）。
 */
export function diffAppData(
  before: Record<string, unknown> | null | undefined,
  after: Record<string, unknown> | null | undefined
): TxLogChangeItem[] {
  const changes: TxLogChangeItem[] = []
  const beforeData = before ?? {}
  const afterData = after ?? {}

  for (const { key: entity } of COLLECTIONS) {
    const previous = collectionMap(entity, beforeData[entity])
    const next = collectionMap(entity, afterData[entity])

    for (const [id, record] of next) {
      const old = previous.get(id)
      if (!old) {
        changes.push({
          op: 'create',
          entity,
          entityId: entityIdOf(entity, record),
          before: null,
          after: sanitizeRecord(entity, record),
          changed: null
        })
        continue
      }
      if (sameValue(old, record)) continue
      const voided =
        entity === 'transfers' && old.status === 'active' && record.status === 'voided'
      changes.push({
        op: voided ? 'void' : 'update',
        entity,
        entityId: entityIdOf(entity, record),
        // C2：更新必须保留变更字段旧值；after 仍是新值全量
        before: sanitizeRecord(entity, old),
        after: sanitizeRecord(entity, record),
        changed: changedFields(entity, old, record)
      })
    }

    for (const [id, record] of previous) {
      if (next.has(id)) continue
      changes.push({
        op: 'delete',
        entity,
        entityId: entityIdOf(entity, record),
        before: sanitizeRecord(entity, record),
        after: null,
        changed: null
      })
    }
  }

  const oldSettings = asRecord(beforeData.settings)
  const newSettings = asRecord(afterData.settings)
  const changedSettings = settingsChanged(oldSettings, newSettings)
  if (changedSettings.length > 0) {
    changes.push({
      op: 'update',
      entity: 'settings',
      entityId: 'settings',
      before: null,
      after: null,
      changed: changedSettings
    })
  }

  return changes
}

/** 高危写：删孩子/账目，或一次删除过多条目时先写 intent 再动业务库 */
export function isHighRiskChange(changes: TxLogChangeItem[]): boolean {
  const deletes = changes.filter((item) => item.op === 'delete')
  if (deletes.length >= 10) return true
  return deletes.some((item) => item.entity === 'children' || item.entity === 'ledger')
}

/** 一次写入的动作摘要，供 batch 头使用 */
export function summarizeAction(changes: TxLogChangeItem[]): string {
  const ops = new Set(changes.map((item) => item.op))
  if (ops.size === 1) {
    const op = [...ops][0]
    if (op === 'create') return 'create'
    if (op === 'update') return 'update'
    if (op === 'void') return 'void'
    return 'delete'
  }
  return 'mixed'
}

/** 依赖集合顺序与实体顺序的稳定排序，保证同一份数据生成同样的批次 */
export function sortChanges(changes: TxLogChangeItem[]): TxLogChangeItem[] {
  const order = new Map(COLLECTIONS.map((item, index) => [item.key, index]))
  return [...changes].sort((left, right) => {
    const leftOrder = order.get(left.entity) ?? (left.entity === 'settings' ? 9999 : 5000)
    const rightOrder = order.get(right.entity) ?? (right.entity === 'settings' ? 9999 : 5000)
    if (leftOrder !== rightOrder) return leftOrder - rightOrder
    if (left.op !== right.op) return left.op.localeCompare(right.op)
    return String(left.entityId ?? '').localeCompare(String(right.entityId ?? ''))
  })
}
