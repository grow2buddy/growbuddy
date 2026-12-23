import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite'
import type { SqlDriver, SqlValue } from './driver'
import { SCHEMA_STATEMENTS, ensureSchema, SCHEMA_VERSION } from './schema'

const nodeRequire = createRequire(import.meta.url)
const { DatabaseSync } = nodeRequire('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncType
}

class NodeSqliteDriver implements SqlDriver {
  readonly db = new DatabaseSync(':memory:')

  async init(): Promise<void> {
    this.db.exec('PRAGMA foreign_keys = ON')
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[]
  }

  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    this.db.prepare(sql).run(...params)
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    this.db.exec('BEGIN')
    try {
      const result = await work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  async close(): Promise<void> {
    this.db.close()
  }

  value(key: string): unknown {
    const rows = this.db
      .prepare(`SELECT "value" FROM "meta" WHERE "key" = ?`)
      .all(key) as Array<{ value: string }>
    return rows[0]?.value ?? null
  }

  count(table: string): number {
    const rows = this.db.prepare(`SELECT COUNT(*) AS "count" FROM "${table}"`).all() as Array<{
      count: number
    }>
    return Number(rows[0]?.count ?? 0)
  }
}

/** 造一个 v29/v30 老库：ledger / ledger_allowances 没有 walletId 列 */
async function legacyDb(version: number): Promise<NodeSqliteDriver> {
  const driver = new NodeSqliteDriver()
  await driver.init()
  driver.db.exec(`CREATE TABLE "meta" ("key" TEXT PRIMARY KEY, "value" TEXT)`)
  driver.db.exec(`INSERT INTO "meta" ("key", "value") VALUES ('schemaVersion', '${version}')`)
  driver.db.exec(`CREATE TABLE "settings" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "data" TEXT)`)
  driver.db.exec(`CREATE TABLE "children" (
    "id" TEXT PRIMARY KEY, "name" TEXT, "avatar" TEXT, "photo" TEXT, "color" TEXT,
    "createdAt" TEXT, "stage" TEXT, "birthday" TEXT, "grade" INTEGER, "channels" TEXT
  )`)
  driver.db.exec(
    `INSERT INTO "children" ("id", "name", "createdAt") VALUES ('c1', '小星', '2026-01-01T00:00:00.000Z')`
  )
  driver.db.exec(`CREATE TABLE "ledger" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "direction" TEXT, "amount" INTEGER, "note" TEXT,
    "date" TEXT, "at" TEXT, "by" TEXT, "activityId" TEXT, "checkinId" TEXT, "allowanceId" TEXT
  )`)
  driver.db.exec(
    `INSERT INTO "ledger" ("id", "childId", "direction", "amount", "note", "date", "at", "by")
     VALUES ('l1', 'c1', 'income', 500, '压岁钱', '2026-06-01', '2026-06-01T10:00:00.000Z', 'parent')`
  )
  driver.db.exec(`CREATE TABLE "ledger_allowances" (
    "id" TEXT PRIMARY KEY, "childId" TEXT, "enabled" INTEGER, "period" TEXT, "amount" INTEGER,
    "requireStreak" INTEGER, "minRecords" INTEGER, "startDate" TEXT, "lastSettledPeriod" TEXT,
    "lastEntryId" TEXT, "updatedAt" TEXT
  )`)
  driver.db.exec(
    `INSERT INTO "ledger_allowances" ("id", "childId", "enabled", "period", "amount", "startDate", "updatedAt")
     VALUES ('a1', 'c1', 1, 'weekly', 100, '2026-06-01', '2026-06-01T00:00:00.000Z')`
  )
  return driver
}

describe('ensureSchema v33 钱包迁移（v29—v32 夹具）', () => {
  for (const version of [29, 30, 31, 32]) {
    it(`v${version}：按表/列/数据回填，且重复执行幂等`, async () => {
      const driver = await legacyDb(version)
      const first = await ensureSchema(driver)
      expect(first.failed).toEqual([])
      expect(first.walletMigration?.fromVersion).toBe(version)
      expect(first.walletMigration?.toVersion).toBe(SCHEMA_VERSION)
      expect(String(driver.value('schemaVersion'))).toBe(String(SCHEMA_VERSION))

      const wallet = await driver.all<Record<string, unknown>>(
        `SELECT * FROM "wallets" WHERE "id" = 'wallet_default_c1'`
      )
      expect(wallet).toHaveLength(1)
      expect(Number(wallet[0]?.isDefault)).toBe(1)
      const ledger = await driver.all<Record<string, unknown>>(
        `SELECT "walletId", "category" FROM "ledger" WHERE "id" = 'l1'`
      )
      expect(ledger[0]?.walletId).toBe('wallet_default_c1')
      expect(ledger[0]?.category).toBe('other')
      const allowance = await driver.all<Record<string, unknown>>(
        `SELECT "walletId" FROM "ledger_allowances" WHERE "id" = 'a1'`
      )
      expect(allowance[0]?.walletId).toBe('wallet_default_c1')

      // 再跑一次：不新增钱包、不改数据、不再报迁移
      const second = await ensureSchema(driver)
      expect(second.walletMigration).toBeUndefined()
      expect(driver.count('wallets')).toBe(1)
      const again = await driver.all<Record<string, unknown>>(
        `SELECT "walletId", "category" FROM "ledger" WHERE "id" = 'l1'`
      )
      expect(again[0]?.walletId).toBe('wallet_default_c1')
    })
  }

  it('全新库不写入 schemaVersion（交给种子/渲染层初始化）', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    for (const statement of SCHEMA_STATEMENTS) await driver.run(statement)
    await ensureSchema(driver)
    expect(driver.value('schemaVersion')).toBeNull()
  })
})

describe('DB 层钱包约束（负余额 / 转账 / 归档 / 上限）', () => {
  async function ready(): Promise<NodeSqliteDriver> {
    const driver = await legacyDb(30)
    await ensureSchema(driver)
    return driver
  }

  it('支出导致负余额时 DB 直接 ABORT', async () => {
    const driver = await ready()
    driver.db.exec(
      `INSERT INTO "ledger" ("id","childId","direction","amount","note","date","at","by","walletId","category")
       VALUES ('l2','c1','expense',400,'买玩具','2026-06-02','2026-06-02T10:00:00.000Z','child','wallet_default_c1','toy')`
    )
    expect(() =>
      driver.db.exec(
        `INSERT INTO "ledger" ("id","childId","direction","amount","note","date","at","by","walletId","category")
         VALUES ('l3','c1','expense',200,'再买','2026-06-03','2026-06-03T10:00:00.000Z','child','wallet_default_c1','toy')`
      )
    ).toThrow(/wallet_negative_balance/)
    expect(driver.count('ledger')).toBe(2)
  })

  it('转账一条 A→B 只写 transfers，余额不足拒绝，作废后余额恢复', async () => {
    const driver = await ready()
    driver.db.exec(
      `INSERT INTO "wallets" ("id","childId","name","isDefault","archived","sort","createdAt","updatedAt")
       VALUES ('w_save','c1','储蓄罐',0,0,1,'2026-06-01T00:00:00.000Z','2026-06-01T00:00:00.000Z')`
    )
    driver.db.exec(
      `INSERT INTO "transfers" ("id","fromWalletId","toWalletId","fromChildId","toChildId","amount","note","date","at","status","by","createdAt")
       VALUES ('t1','wallet_default_c1','w_save','c1','c1',200,'存钱','2026-06-02','2026-06-02T10:00:00.000Z','active','parent','2026-06-02T10:00:00.000Z')`
    )
    expect(driver.count('ledger')).toBe(1)
    expect(() =>
      driver.db.exec(
        `INSERT INTO "transfers" ("id","fromWalletId","toWalletId","fromChildId","toChildId","amount","note","date","at","status","by","createdAt")
         VALUES ('t2','wallet_default_c1','w_save','c1','c1',400,'再存','2026-06-03','2026-06-03T10:00:00.000Z','active','parent','2026-06-03T10:00:00.000Z')`
      )
    ).toThrow(/transfer_invalid/)
    driver.db.exec(
      `UPDATE "transfers" SET "status" = 'voided', "voidedAt" = '2026-06-04T10:00:00.000Z', "voidedBy" = 'parent' WHERE "id" = 't1'`
    )
    expect(driver.count('transfers')).toBe(1)
    expect(() => driver.db.exec(`DELETE FROM "transfers" WHERE "id" = 't1'`)).toThrow(
      /transfer_not_deletable/
    )
  })

  it('有余额的钱包不能归档；默认钱包不能归档', async () => {
    const driver = await ready()
    driver.db.exec(
      `INSERT INTO "wallets" ("id","childId","name","isDefault","archived","sort","createdAt","updatedAt")
       VALUES ('w_save','c1','储蓄罐',0,0,1,'2026-06-01T00:00:00.000Z','2026-06-01T00:00:00.000Z')`
    )
    driver.db.exec(
      `INSERT INTO "ledger" ("id","childId","direction","amount","note","date","at","by","walletId","category")
       VALUES ('l2','c1','income',100,'存钱','2026-06-02','2026-06-02T10:00:00.000Z','parent','w_save','gift')`
    )
    expect(() =>
      driver.db.exec(`UPDATE "wallets" SET "archived" = 1 WHERE "id" = 'w_save'`)
    ).toThrow(/wallet_not_empty/)
    expect(() =>
      driver.db.exec(`UPDATE "wallets" SET "archived" = 1 WHERE "id" = 'wallet_default_c1'`)
    ).toThrow(/wallet_default_protected/)
  })

  it('第 11 个活跃钱包被 DB 上限拦截', async () => {
    const driver = await ready()
    for (let index = 0; index < 9; index += 1) {
      driver.db.exec(
        `INSERT INTO "wallets" ("id","childId","name","isDefault","archived","sort","createdAt","updatedAt")
         VALUES ('w${index}','c1','钱包${index}',0,0,${index + 1},'2026-06-01T00:00:00.000Z','2026-06-01T00:00:00.000Z')`
      )
    }
    expect(() =>
      driver.db.exec(
        `INSERT INTO "wallets" ("id","childId","name","isDefault","archived","sort","createdAt","updatedAt")
         VALUES ('w10','c1','第 11 个',0,0,11,'2026-06-01T00:00:00.000Z','2026-06-01T00:00:00.000Z')`
      )
    ).toThrow(/wallet_cap_reached/)
  })
})
