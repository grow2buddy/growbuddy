import type { SqlValue } from './driver'
import type { TableSpec } from './schema'

function quote(identifier: string): string {
  return `"${identifier}"`
}

/** 把实体对象按列顺序编码成 SQL 参数；JSON 列序列化，布尔列转 0/1，缺省值转 NULL */
export function encodeRow(spec: TableSpec, entity: Record<string, unknown>): SqlValue[] {
  return spec.columns.map((column) => {
    const value = entity[column]
    if (value === undefined || value === null) return null
    if (spec.jsonColumns.includes(column)) return JSON.stringify(value)
    if (spec.boolColumns.includes(column)) return value ? 1 : 0
    if (typeof value === 'number') return value
    if (typeof value === 'boolean') return value ? 1 : 0
    return String(value)
  })
}

/** 把数据库行还原成实体；NULL 列直接省略，保持「可选字段」语义 */
export function decodeRow(spec: TableSpec, row: Record<string, unknown>): Record<string, unknown> {
  const entity: Record<string, unknown> = {}
  for (const column of spec.columns) {
    const value = row[column]
    if (value === null || value === undefined) continue
    if (spec.jsonColumns.includes(column)) {
      try {
        entity[column] = JSON.parse(String(value))
      } catch {
        entity[column] = undefined
      }
      continue
    }
    if (spec.boolColumns.includes(column)) {
      entity[column] = value === 1 || value === '1' || value === true
      continue
    }
    entity[column] = value
  }
  return entity
}

/** 生成 INSERT ... ON CONFLICT("id") DO UPDATE，更新集合不含主键 */
export function buildUpsertSql(spec: TableSpec): string {
  const columns = spec.columns.map(quote).join(', ')
  const placeholders = spec.columns.map(() => '?').join(', ')
  const updates = spec.columns
    .filter((column) => column !== 'id')
    .map((column) => `${quote(column)} = excluded.${quote(column)}`)
    .join(', ')
  return `INSERT INTO ${quote(spec.name)} (${columns}) VALUES (${placeholders}) ON CONFLICT("id") DO UPDATE SET ${updates}`
}

/** 生成按 id 批量删除的语句；数量为 0 时返回 null，避免生成非法的 IN () */
export function buildDeleteSql(spec: TableSpec, count: number): string | null {
  if (count <= 0) return null
  const placeholders = new Array(count).fill('?').join(', ')
  return `DELETE FROM ${quote(spec.name)} WHERE "id" IN (${placeholders})`
}

/** 对比库中已有 id 与本次要写入的 id，得出需要删除的 id 与新增 id */
export function diffIds(
  prevIds: readonly string[],
  nextIds: Iterable<string>
): { deletes: string[]; upserts: string[] } {
  const prev = new Set(prevIds)
  const next = new Set<string>()
  for (const id of nextIds) next.add(id)
  const deletes = [...prev].filter((id) => !next.has(id))
  const upserts = [...next].filter((id) => !prev.has(id))
  return { deletes, upserts }
}
