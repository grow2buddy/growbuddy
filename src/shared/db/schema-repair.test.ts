import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite'
import type { AppData, Child } from '../types'
import type { SqlDriver, SqlValue } from './driver'
import { SCHEMA_STATEMENTS, ensureSchema } from './schema'
import { saveAppData } from './repository'

// vitest 的 vite 版本不认识 node:sqlite 内置模块，这里用 require 直接加载
const nodeRequire = createRequire(import.meta.url)
const { DatabaseSync } = nodeRequire('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncType
}

/** 用 Node 内置 node:sqlite 跑真实 SQL，复现老库「表没有主键」的现场 */
class NodeSqliteDriver implements SqlDriver {
  readonly db = new DatabaseSync(':memory:')

  async init(): Promise<void> {
    for (const statement of SCHEMA_STATEMENTS) this.db.exec(statement)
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

  /** 把某张表换成老版本「没有主键」的形态，模拟升级前的库 */
  makeLegacyTable(table: string, createSql: string): void {
    this.db.exec(`DROP TABLE "${table}"`)
    this.db.exec(createSql)
  }

  columns(table: string): string[] {
    const rows = this.db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{
      name: string
      pk: number
    }>
    return rows.filter((row) => Number(row.pk) > 0).map((row) => row.name)
  }

  count(table: string): number {
    const rows = this.db.prepare(`SELECT COUNT(*) AS "count" FROM "${table}"`).all() as Array<{
      count: number
    }>
    return Number(rows[0]?.count ?? 0)
  }
}

function makeChild(id: string, name: string): Child {
  return {
    id,
    name,
    avatar: '🦊',
    color: '#f4a261',
    createdAt: '2026-01-01T00:00:00.000Z',
    channels: { phone: true, tv: true, cast: true, desktop: true }
  }
}

function makeData(children: Child[]): AppData {
  return { children, settings: {}, schemaVersion: 30 } as unknown as AppData
}

const LEGACY_CHILDREN_SQL = `CREATE TABLE "children" (
  "id" TEXT, "name" TEXT, "avatar" TEXT, "photo" TEXT, "color" TEXT,
  "createdAt" TEXT, "stage" TEXT, "birthday" TEXT, "grade" INTEGER, "channels" TEXT
)`

describe('ensureSchema 主键自愈（GB-001）', () => {
  it('给缺少主键的老表补回主键，并保留原有数据', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    driver.makeLegacyTable('children', LEGACY_CHILDREN_SQL)
    driver.db.exec(
      `INSERT INTO "children" ("id", "name") VALUES ('c1', '老大'), ('c2', '老二')`
    )

    const { rebuilt, failed } = await ensureSchema(driver)

    expect(failed).toEqual([])
    expect(rebuilt).toContain('children')
    expect(driver.columns('children')).toEqual(['id'])
    expect(driver.count('children')).toBe(2)
  })

  it('重建后 upsert 可正常写入，且能按 id 覆盖更新', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    driver.makeLegacyTable('children', LEGACY_CHILDREN_SQL)
    driver.db.exec(`INSERT INTO "children" ("id", "name") VALUES ('c1', '老大')`)
    await ensureSchema(driver)

    // 修复前这里会抛 ON CONFLICT clause does not match any PRIMARY KEY...
    await saveAppData(driver, makeData([makeChild('c1', '老大改名'), makeChild('c2', '老二')]))

    const rows = driver.db
      .prepare(`SELECT "id", "name" FROM "children" ORDER BY "id"`)
      .all() as Array<{ id: string; name: string }>
    expect(rows.map((row) => `${row.id}:${row.name}`)).toEqual(['c1:老大改名', 'c2:老二'])
  })

  it('老表里主键重复时只保留最后一条，重建后不产生重复行', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    driver.makeLegacyTable('children', LEGACY_CHILDREN_SQL)
    driver.db.exec(
      `INSERT INTO "children" ("id", "name") VALUES ('c1', '旧名字'), ('c1', '新名字')`
    )

    await ensureSchema(driver)

    const rows = driver.db
      .prepare(`SELECT "name" FROM "children"`)
      .all() as Array<{ name: string }>
    expect(rows).toHaveLength(1)
    expect(rows[0]?.name).toBe('新名字')
  })

  it('结构正常的库不会被重建', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()

    const { rebuilt, failed } = await ensureSchema(driver)

    expect(failed).toEqual([])
    expect(rebuilt).toEqual([])
    expect(driver.columns('children')).toEqual(['id'])
    expect(driver.columns('fragment_states')).toEqual(['childId'])
  })
})
