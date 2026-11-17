import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { createRequire } from 'node:module'
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import { normalizeData } from '@renderer/lib/storage'
import type { SqlDriver, SqlValue } from '@shared/db/driver'
import { SCHEMA_STATEMENTS } from '@shared/db/schema'
import { loadAppData, saveAppData } from '@shared/db/repository'
import { legacyBackupName, reshapeLegacyData, shouldImportLegacy } from '@shared/db/legacy'
import { backupLegacyFile } from './legacyFile'

const nodeRequire = createRequire(import.meta.url)
const { DatabaseSync } = nodeRequire('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncType
}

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
}

const fixturePath = join(process.cwd(), 'e2e', 'fixtures', 'legacy-data.json')
let fixtureRaw: Record<string, unknown> = {}

beforeAll(async () => {
  fixtureRaw = JSON.parse(await fs.readFile(fixturePath, 'utf8')) as Record<string, unknown>
})

describe('旧 data.json 导入', () => {
  it('结构迁移后所有历史数据都能落库', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    await saveAppData(driver, reshapeLegacyData(fixtureRaw) as unknown as AppData)

    const loaded = await loadAppData(driver)
    expect(loaded).not.toBeNull()
    expect(loaded?.children).toHaveLength(1)
    expect(loaded?.checkins).toHaveLength(2)
    // 单图打卡升级为 images 数组
    expect(loaded?.checkins?.[0].images?.[0]?.path).toBe('works/legacy.jpg')
    // 旧 screenSessions 迁移为 timers
    expect(loaded?.timers).toHaveLength(1)
    expect(loaded?.timers?.[0].minutes).toBe(20)
    // 旧 screenTimer 迁移为 settings.timer
    expect(loaded?.settings.timer.warnMinutes).toBe(5)
    expect(loaded?.settings).not.toHaveProperty('screenTimer')
    expect(loaded).not.toHaveProperty('screenSessions')
    expect(loaded?.ledger?.[0].note).toBe('买铅笔')
  })

  it('从数据库读回后 normalizeData 能把数据升级到当前版本', async () => {
    const driver = new NodeSqliteDriver()
    await driver.init()
    await saveAppData(driver, reshapeLegacyData(fixtureRaw) as unknown as AppData)
    const loaded = await loadAppData(driver)
    const normalized = normalizeData(loaded as AppData)

    expect(normalized.schemaVersion).toBe(13)
    expect(normalized.checkins[0].images?.[0]?.path).toBe('works/legacy.jpg')
    expect(normalized.timers[0].title).toBe('看动画片')
    expect(normalized.timers[0].childId).toBe('c1')
    expect(normalized.activeChildId).toBe('c1')
    expect(normalized).not.toHaveProperty('screenSessions')
    expect(normalized.settings.timer.warnMinutes).toBe(5)
  })

  it('导入判定的真值表', () => {
    expect(shouldImportLegacy(false, true)).toBe(true)
    expect(shouldImportLegacy(true, true)).toBe(false)
    expect(shouldImportLegacy(false, false)).toBe(false)
    expect(shouldImportLegacy(true, false)).toBe(false)
  })

  it('备份文件名带时间戳且不重复', () => {
    const first = legacyBackupName(new Date(2026, 0, 2, 3, 4, 5))
    const second = legacyBackupName(new Date(2026, 0, 2, 3, 4, 6))
    expect(first).toBe('data.json.bak-20260102030405')
    expect(second).toBe('data.json.bak-20260102030406')
  })

  it('导入后把原文件改名备份，内容保持不变', async () => {
    const dir = await fs.mkdtemp(join(tmpdir(), 'bkhzd-legacy-'))
    const source = join(dir, 'data.json')
    const content = JSON.stringify({ hello: 'world' })
    await fs.writeFile(source, content, 'utf8')

    const backup = await backupLegacyFile(source, new Date(2026, 0, 2, 3, 4, 5))
    expect(backup.endsWith('data.json.bak-20260102030405')).toBe(true)
    await expect(fs.access(source)).rejects.toThrow()
    expect(await fs.readFile(backup, 'utf8')).toBe(content)
    await fs.rm(dir, { recursive: true, force: true })
  })
})

afterAll(() => {
  // 测试使用内存库，无残留文件
})
