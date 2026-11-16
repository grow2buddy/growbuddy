import type { AppData } from '../types'
import type { SqlDriver } from './driver'
import { buildDeleteSql, buildUpsertSql, decodeRow, diffIds, encodeRow } from './mappers'
import { COLLECTIONS } from './schema'

/** 单批删除的 id 数量，避免 SQLite 变量数上限 */
const DELETE_CHUNK = 500

const UPSERT_META_SQL = `INSERT INTO "meta" ("key", "value") VALUES (?, ?) ON CONFLICT("key") DO UPDATE SET "value" = excluded."value"`
const UPSERT_SETTINGS_SQL = `INSERT INTO "settings" ("id", "data") VALUES (1, ?) ON CONFLICT("id") DO UPDATE SET "data" = excluded."data"`

function asRecord(entity: unknown): Record<string, unknown> {
  return entity as Record<string, unknown>
}

/** 读取整份数据；库内还没有任何数据时返回 null，由渲染层决定是否写入种子数据 */
export async function loadAppData(driver: SqlDriver): Promise<AppData | null> {
  const metaRows = await driver.all<{ key: string; value: string | null }>(
    `SELECT "key", "value" FROM "meta"`
  )
  const meta = new Map(metaRows.map((row) => [row.key, row.value ?? '']))
  if (!meta.has('schemaVersion')) return null

  const data: Record<string, unknown> = {}
  for (const { key, spec } of COLLECTIONS) {
    const rows = await driver.all<Record<string, unknown>>(`SELECT * FROM "${spec.name}"`)
    data[key] = rows.map((row) => decodeRow(spec, row))
  }

  const settingsRow = await driver.all<{ data: string }>(
    `SELECT "data" FROM "settings" WHERE "id" = 1`
  )
  if (settingsRow.length > 0) {
    try {
      data.settings = JSON.parse(settingsRow[0].data)
    } catch {
      data.settings = undefined
    }
  }

  data.schemaVersion = Number(meta.get('schemaVersion') ?? 0)
  data.activeChildId = meta.get('activeChildId') || null
  return data as unknown as AppData
}

/** 全量同步：事务内按实体表 upsert 全部行，并删除本次数据中已不存在的行 */
export async function saveAppData(driver: SqlDriver, data: AppData): Promise<void> {
  const record = asRecord(data)
  await driver.transaction(async () => {
    for (const { key, spec } of COLLECTIONS) {
      const items = Array.isArray(record[key]) ? (record[key] as unknown[]) : []
      const existing = await driver.all<{ id: string }>(`SELECT "id" FROM "${spec.name}"`)
      const { deletes } = diffIds(
        existing.map((row) => String(row.id)),
        items.map((item) => String(asRecord(item).id))
      )

      for (let index = 0; index < deletes.length; index += DELETE_CHUNK) {
        const chunk = deletes.slice(index, index + DELETE_CHUNK)
        const sql = buildDeleteSql(spec, chunk.length)
        if (sql) await driver.run(sql, chunk)
      }

      const upsertSql = buildUpsertSql(spec)
      for (const item of items) {
        await driver.run(upsertSql, encodeRow(spec, asRecord(item)))
      }
    }

    await driver.run(UPSERT_SETTINGS_SQL, [JSON.stringify(data.settings ?? {})])

    const metaEntries: Array<[string, string]> = [
      ['schemaVersion', String(data.schemaVersion ?? 0)],
      ['activeChildId', data.activeChildId ?? ''],
      ['initialized', '1']
    ]
    for (const [metaKey, metaValue] of metaEntries) {
      await driver.run(UPSERT_META_SQL, [metaKey, metaValue])
    }
  })
}

/** 统计各表行数，用于启动日志与测试 */
export async function countRows(driver: SqlDriver): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  for (const { key, spec } of COLLECTIONS) {
    const rows = await driver.all<{ count: number }>(`SELECT COUNT(*) AS "count" FROM "${spec.name}"`)
    counts[key] = Number(rows[0]?.count ?? 0)
  }
  return counts
}
