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

/**
 * 空值等价比较：数据库读回的空字段是「键不存在」，渲染层归一化后是显式 null，
 * 两者业务含义相同，不能算变化（否则每次全量保存都会把整表奖励记成更新）。
 * 其余类型不做宽松转换，数字/字符串/布尔仍按严格相等判断。
 */
function sameValue(left: unknown, right: unknown): boolean {
  if (left === undefined || left === null) return right === undefined || right === null
  if (right === undefined || right === null) return false
  if (typeof left !== typeof right) return false
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false
    if (left.length !== right.length) return false
    return left.every((item, index) => sameValue(item, (right as unknown[])[index]))
  }
  if (typeof left === 'number' && typeof right === 'number') {
    if (Number.isNaN(left) || Number.isNaN(right)) return Number.isNaN(left) && Number.isNaN(right)
    return left === right
  }
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const a = left as Record<string, unknown>
    const b = right as Record<string, unknown>
    const keys = new Set([...Object.keys(a), ...Object.keys(b)])
    for (const key of keys) {
      if (!sameValue(a[key], b[key])) return false
    }
    return true
  }
  return left === right
}

/**
 * 运行态字段：存在 settings 里但只是「上次跑到哪 / 聊天记录 / 每日统计」这类状态，
 * 不是家长改的配置，改了也不该在事务日志里留下一条 settings 更新。
 * 路径写成嵌套形式，命中前缀就整棵跳过（数组/记录一起跳）。
 */
const RUNTIME_SETTING_PATHS = [
  'assistant.lastDigestDate',
  'assistant.lastWeeklyDigest',
  'assistant.lastSchoolReminderDate',
  'assistant.reminderFires',
  'assistant.chatMessages',
  'assistant.coach.lastEvaluateSlot',
  'assistant.coach.lastNotifyDate',
  'assistant.coach.days',
  'assistant.coach.events'
] as const

function isRuntimeSettingPath(path: string): boolean {
  return RUNTIME_SETTING_PATHS.some((item) => path === item || path.startsWith(`${item}.`))
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 只记录字段名，不落 settings 的值；敏感字段额外带 [redacted]。
 * 嵌套对象按 `组.字段` 展开，便于看出到底是哪一项被改了。
 */
function settingsChanged(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  prefix = '',
  out: string[] = []
): string[] {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of [...keys].sort()) {
    const path = prefix ? `${prefix}.${key}` : key
    if (isRuntimeSettingPath(path)) continue
    const left = before[key]
    const right = after[key]
    if (isPlainObject(left) && isPlainObject(right)) {
      settingsChanged(left, right, path, out)
      continue
    }
    if (sameValue(left, right)) continue
    out.push(isSensitiveField(path) ? `${path}:[redacted]` : path)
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
      const changed = changedFields(entity, old, record)
      // 只有被白名单裁掉的自由文本在变（changed 为空）时不落条目，避免出现空更新
      if (changed.length === 0) continue
      changes.push({
        op: voided ? 'void' : 'update',
        entity,
        entityId: entityIdOf(entity, record),
        // C2：更新必须保留变更字段旧值；after 仍是新值全量
        before: sanitizeRecord(entity, old),
        after: sanitizeRecord(entity, record),
        changed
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
