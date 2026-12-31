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

/** 硬件协助与设备证据复用 epic_stage_records.play JSON，避免为新元数据拆列 */
function encodeCollectionEntity(key: string, entity: unknown): Record<string, unknown> {
  const record = asRecord(entity)
  if (key === 'petDex') {
    const childId = String(record.childId ?? '')
    const speciesId = String(record.speciesId ?? '')
    return {
      ...record,
      id: typeof record.id === 'string' && record.id ? record.id : `${childId}::${speciesId}`
    }
  }
  if (key !== 'epicStageRecords') return record
  const play = record.play && typeof record.play === 'object' ? asRecord(record.play) : {}
  return {
    ...record,
    play: {
      ...play,
      ...(record.assist ? { __assist: record.assist } : {}),
      ...(record.hw ? { __hw: record.hw } : {})
    }
  }
}

/** 碎片状态按孩子存一行：id 直接复用 childId，避免重复表与去重逻辑 */
function encodeFragmentState(entity: unknown): Record<string, unknown> {
  const record = asRecord(entity)
  return {
    childId: record.childId,
    themeId: record.themeId,
    owned: record.owned,
    pity: record.pity,
    energyDate: record.energyDate,
    energyEarned: record.energyEarned,
    energySpent: record.energySpent,
    generic: record.generic,
    trialThemeId: record.trialThemeId,
    trialUntil: record.trialUntil,
    trialCooldownUntil: record.trialCooldownUntil,
    parentPreviewThemeId: record.parentPreviewThemeId,
    parentPreviewUntil: record.parentPreviewUntil,
    termMode: record.termMode
  }
}

function decodeCollectionEntity(
  key: string,
  spec: (typeof COLLECTIONS)[number]['spec'],
  row: Record<string, unknown>
): Record<string, unknown> {
  const record = decodeRow(spec, row) as Record<string, unknown>
  if (key === 'petDex') {
    // id 只是为无业务主键的图鉴行生成的数据库复合主键，不回流到渲染层领域对象。
    delete record.id
    return record
  }
  if (key !== 'epicStageRecords' || !record.play || typeof record.play !== 'object') return record
  const play = { ...asRecord(record.play) }
  const assist = play.__assist
  const hw = play.__hw
  delete play.__assist
  delete play.__hw
  return {
    ...record,
    play,
    ...(assist ? { assist } : {}),
    ...(hw && typeof hw === 'object' ? { hw } : {})
  }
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
    data[key] = rows.map((row) => decodeCollectionEntity(key, spec, row))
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
  for (const key of ['hardwareAiUsage', 'hardwareAiAudit']) {
    const raw = meta.get(key)
    if (!raw) continue
    try {
      data[key] = JSON.parse(raw)
    } catch {
      // 损坏的审计元数据不影响其他家庭数据读取
    }
  }
  return data as unknown as AppData
}

/**
 * 写入顺序：孩子 → 钱包 → 账目/零花钱规则/转账。
 * ledger 有 trg_ledger_wallet_insert 触发器，要求 walletId 对应的钱包行已经在表里，
 * 所以导入旧数据（一次全量写入）时钱包必须先落库，否则会报 ledger_wallet_invalid。
 */
const WRITE_ORDER = ['children', 'wallets', 'ledger', 'ledgerAllowances', 'transfers']

function orderedCollections(): typeof COLLECTIONS {
  const rank = (key: string): number => {
    const index = WRITE_ORDER.indexOf(key)
    return index === -1 ? WRITE_ORDER.length : index
  }
  return [...COLLECTIONS].sort((a, b) => rank(a.key) - rank(b.key))
}

/** 全量同步：事务内按实体表 upsert 全部行，并删除本次数据中已不存在的行 */
export async function saveAppData(driver: SqlDriver, data: AppData): Promise<void> {
  const record = asRecord(data)
  await driver.transaction(async () => {
    for (const { key, spec } of orderedCollections()) {
      // 旧数据/旧导入没有新集合字段时不要当成「清空表」，否则会把默认钱包整体删掉
      if ((key === 'wallets' || key === 'transfers') && record[key] === undefined) continue
      const items = Array.isArray(record[key]) ? (record[key] as unknown[]) : []
      const pkColumn = spec.columns.includes('id') ? 'id' : 'childId'
      const existing = await driver.all<Record<string, string>>(`SELECT "${pkColumn}" FROM "${spec.name}"`)
      const existingKeys = existing.map((row) => String(row[pkColumn]))
      const encodedEntities = items.map((item) =>
        key === 'fragmentStates'
          ? encodeFragmentState(item)
          : encodeCollectionEntity(key, item)
      )
      const nextKeys = encodedEntities.map((item) => String(item[pkColumn]))
      const { deletes } = diffIds(existingKeys, nextKeys)

      for (let index = 0; index < deletes.length; index += DELETE_CHUNK) {
        const chunk = deletes.slice(index, index + DELETE_CHUNK)
        const sql = buildDeleteSql(spec, chunk.length)
        if (sql) await driver.run(sql, chunk)
      }

      const upsertSql = buildUpsertSql(spec)
      for (const encodedEntity of encodedEntities) {
        await driver.run(upsertSql, encodeRow(spec, encodedEntity))
      }
    }

    await driver.run(UPSERT_SETTINGS_SQL, [JSON.stringify(data.settings ?? {})])

    const metaEntries: Array<[string, string]> = [
      ['schemaVersion', String(data.schemaVersion ?? 0)],
      ['activeChildId', data.activeChildId ?? ''],
      ['hardwareAiUsage', JSON.stringify(data.hardwareAiUsage ?? { date: '', count: 0 })],
      ['hardwareAiAudit', JSON.stringify((data.hardwareAiAudit ?? []).slice(-200))],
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
