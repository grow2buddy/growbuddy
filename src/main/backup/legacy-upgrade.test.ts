import { SCHEMA_VERSION } from '@shared/db/schema'
import { mkdtemp, readFile, readdir, rm, stat, writeFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData, Checkin } from '@shared/types'
import { normalizeData } from '@renderer/lib/storage'
import { backupDatabaseTo, closeDatabaseAndWait, initDatabase, readData, writeData } from '../db'
import { initBackup, registerBackupIpc, shutdownBackup } from './index'
import { RESTORE_POINT_DIR } from './restore'

/**
 * P0-3 历史库升级与备份恢复演练（E2E 等价方案）。
 *
 * 为什么不用 Playwright 跑 Electron：CI/容器里没有图形会话，Electron 启动会整体跳过；
 * 这里直接加载主进程真实模块（main/db 的 initDatabase、main/backup 的 initBackup /
 * restoreFromBackup），只把三个外部边界替换掉：
 * - electron：提供 app.getPath / dialog / ipcMain / shell 的最小实现；
 * - main/logger：electron-log 依赖 Electron 运行时；
 * - main/db/driver：沙箱缺 make，better-sqlite3 无法编译，改用 Node 内置 node:sqlite。
 * 数据库、迁移、备份、恢复、重启全部走真实代码，只有 SQLite 驱动实现不同。
 */

const nodeRequire = createRequire(import.meta.url)
const { DatabaseSync } = nodeRequire('node:sqlite') as {
  DatabaseSync: new (path: string) => DatabaseSyncType
}

const state = vi.hoisted(() => ({
  userDataDir: '',
  documentsDir: '',
  /** 下一次写入遇到匹配 SQL 时抛错，用于模拟升级中途失败（只触发一次） */
  failSql: null as RegExp | null,
  handlers: new Map<string, (event: unknown, ...args: unknown[]) => unknown>()
}))

vi.mock('electron', () => ({
  app: {
    getPath: (name: string) => (name === 'documents' ? state.documentsDir : state.userDataDir),
    isPackaged: false,
    setPath: () => undefined,
    exit: () => undefined
  },
  dialog: {
    showErrorBox: () => undefined,
    showOpenDialog: async () => ({ canceled: true, filePaths: [] })
  },
  ipcMain: {
    handle: (channel: string, handler: (event: unknown, ...args: unknown[]) => unknown) => {
      state.handlers.set(channel, handler)
    }
  },
  shell: { openPath: async () => '' }
}))

vi.mock('../logger', () => {
  const scoped = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
    debug: () => undefined
  }
  return { default: { scope: () => scoped, ...scoped } }
})

vi.mock('../db/driver', () => {
  const { DatabaseSync: Sync } = (
    process as unknown as { getBuiltinModule: (id: string) => { DatabaseSync: any } }
  ).getBuiltinModule('node:sqlite')

  /** 与 src/main/db/driver.ts 同接口，仅把 better-sqlite3 换成 Node 内置 SQLite */
  class NodeSqliteDriver {
    private readonly db: any
    constructor(private readonly file: string) {
      this.db = new Sync(file)
    }
    async init(): Promise<void> {
      this.db.exec('PRAGMA journal_mode = WAL')
      this.db.exec('PRAGMA synchronous = NORMAL')
      this.db.exec('PRAGMA foreign_keys = ON')
    }
    async all<T>(sql: string, params: unknown[] = []): Promise<T[]> {
      return this.db.prepare(sql).all(...params) as T[]
    }
    async run(sql: string, params: unknown[] = []): Promise<void> {
      if (state.failSql && state.failSql.test(sql)) {
        state.failSql = null
        throw new Error('模拟升级期间写入失败')
      }
      this.db.prepare(sql).run(...params)
    }
    async transaction<T>(work: () => Promise<T>): Promise<T> {
      this.db.exec('BEGIN IMMEDIATE')
      try {
        const result = await work()
        this.db.exec('COMMIT')
        return result
      } catch (error) {
        try {
          this.db.exec('ROLLBACK')
        } catch {
          // 回滚失败时保留原始错误
        }
        throw error
      }
    }
    async close(): Promise<void> {
      this.db.close()
    }
    checkpoint(): void {
      this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)')
    }
    async backupTo(dest: string): Promise<void> {
      this.checkpoint()
      const { copyFile } = await import('node:fs/promises')
      await copyFile(this.file, dest)
    }
  }

  return { BetterSqliteDriver: NodeSqliteDriver }
})

const FIXTURE_DIR = join(process.cwd(), 'e2e', 'fixtures', 'legacy-db')

interface FixtureCase {
  file: string
  version: number
  checkins: number
  ledger: number
  firstCheckinNote: string
}

const CASES: FixtureCase[] = [
  { file: 'legacy-v9.sql', version: 9, checkins: 2, ledger: 0, firstCheckinNote: '画了一只小猫' },
  { file: 'legacy-v18.sql', version: 18, checkins: 3, ledger: 2, firstCheckinNote: '画了一只小猫' },
  { file: 'legacy-v26.sql', version: 26, checkins: 3, ledger: 2, firstCheckinNote: '画了一只小猫' }
]

let userDataDir = ''
let backupRoot = ''
let relaunch = vi.fn()

function liveDb(): string {
  return join(userDataDir, 'growup.db')
}

/** 用历史 SQL 生成一份「升级前」的真实 SQLite 数据库 */
async function seedLegacyDatabase(fixture: string): Promise<void> {
  const sql = await readFile(join(FIXTURE_DIR, fixture), 'utf8')
  const db = new DatabaseSync(liveDb())
  try {
    db.exec(sql)
  } finally {
    db.close()
  }
}

function readRows<T>(dbPath: string, sql: string, params: Array<string | number> = []): T[] {
  const db = new DatabaseSync(dbPath)
  try {
    return db.prepare(sql).all(...params) as T[]
  } finally {
    db.close()
  }
}

function tableNames(dbPath: string): string[] {
  return readRows<{ name: string }>(
    dbPath,
    `SELECT "name" FROM sqlite_master WHERE "type" = 'table' AND "name" NOT LIKE 'sqlite_%' ORDER BY "name"`
  ).map((row) => row.name)
}

function columnNames(dbPath: string, table: string): string[] {
  return readRows<{ name: string }>(dbPath, `PRAGMA table_info("${table}")`).map((row) => row.name)
}

function primaryKeyColumns(dbPath: string, table: string): string[] {
  return readRows<{ name: string; pk: number }>(dbPath, `PRAGMA table_info("${table}")`)
    .filter((row) => Number(row.pk) > 0)
    .map((row) => row.name)
}

function checkin(id: string, note: string): Checkin {
  return {
    id,
    childId: 'c1',
    activityId: 'act_read',
    date: '2026-03-05',
    at: '2026-03-05T12:00:00.000Z',
    by: 'child',
    note,
    images: [],
    shared: false
  }
}

function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  const handler = state.handlers.get(channel)
  if (!handler) throw new Error(`IPC ${channel} 未注册`)
  return Promise.resolve(handler({}, ...args) as T)
}

async function startBackupService(): Promise<void> {
  await initBackup({
    userDataDir,
    appVersion: '1.16.53',
    worksDir: join(userDataDir, 'works'),
    childPhotosDir: join(userDataDir, 'child-photos'),
    recordingsDir: join(userDataDir, 'recordings'),
    snapshotDatabase: backupDatabaseTo,
    closeDatabase: closeDatabaseAndWait,
    relaunch,
    notify: () => undefined
  })
}

/** 让备份服务读到现成配置，避免走「挑默认备份盘」的异步逻辑 */
async function writeBackupConfig(root: string): Promise<void> {
  await writeFile(
    join(userDataDir, 'backup-config.json'),
    JSON.stringify({ enabled: false, dir: root, time: '23:00', keep: 3, includeMedia: false }),
    'utf8'
  )
}

beforeAll(() => {
  registerBackupIpc()
})

beforeEach(async () => {
  userDataDir = await mkdtemp(join(tmpdir(), 'gb-upgrade-'))
  state.userDataDir = userDataDir
  state.documentsDir = join(userDataDir, 'Documents')
  state.failSql = null
  await mkdir(state.documentsDir, { recursive: true })
  backupRoot = await mkdtemp(join(tmpdir(), 'gb-backup-root-'))
  relaunch = vi.fn()
  await writeBackupConfig(backupRoot)
})

afterEach(async () => {
  shutdownBackup()
  await closeDatabaseAndWait()
  await rm(userDataDir, { recursive: true, force: true })
  await rm(backupRoot, { recursive: true, force: true })
})

afterAll(() => {
  shutdownBackup()
})

describe('历史版本数据库升级', () => {
  it.each(CASES)(
    '$file 升级到 v33 表结构且数据不丢',
    async (fixture) => {
      await seedLegacyDatabase(fixture.file)

      // 先确认 fixture 确实停留在历史结构（否则「升级」断言没有意义）
      const legacyTables = tableNames(liveDb())
      expect(legacyTables.length).toBeLessThan(40)
      expect(legacyTables).not.toContain('habit_rules')

      await initDatabase()
      const data = await readData()
      expect(data).not.toBeNull()

      // 升级后应为当前全量表（含小芽相关表），并包含历史库没有的新表
      const tables = tableNames(liveDb())
      expect(tables).toHaveLength(47)
      for (const table of [
        'habit_rules',
        'habit_observations',
        'fragment_states',
        'pets',
        'study_homework',
        'assistant_tasks',
        'growth_measurements',
        'star_energy_states',
        'star_energy_logs',
        'wallets',
        'transfers'
      ]) {
        expect(tables).toContain(table)
      }

      // v10–v33 的补列都要落到历史库里
      for (const [table, column] of [
        ['children', 'stage'],
        ['children', 'photo'],
        ['children', 'birthday'],
        ['children', 'grade'],
        ['children', 'channels'],
        ['activities', 'required'],
        ['activities', 'requiredDays'],
        ['activities', 'penalty'],
        ['activities', 'requiredSince'],
        ['checkins', 'repair'],
        ['checkins', 'minutes'],
        ['ledger', 'allowanceId'],
        ['ledger_allowances', 'minRecords'],
        ['rewards', 'stockLimit'],
        ['rewards', 'allowedMonths'],
        ['rewards', 'allowedDays'],
        ['rewards', 'gameId'],
        ['rewards', 'playMode'],
        ['rewards', 'plays'],
        ['redemptions', 'gameId'],
        ['redemptions', 'playMode'],
        ['redemptions', 'plays'],
        ['redemptions', 'playsUsed'],
        ['redemptions', 'speciesId'],
        ['epic_stage_records', 'tell'],
        ['epic_stage_records', 'recite'],
        ['assistant_tasks', 'sourceInsightId'],
        ['insights', 'adoptedTaskId'],
        ['ledger', 'walletId'],
        ['ledger', 'category'],
        ['ledger_allowances', 'walletId']
      ] as const) {
        expect(columnNames(liveDb(), table)).toContain(column)
      }

      // 老库缺主键的 checkins 升级后要能继续 upsert
      if (fixture.version === 9) {
        expect(primaryKeyColumns(liveDb(), 'checkins')).toEqual(['id'])
      }

      // 原数据原样保留，数据库版本在 ensureSchema 阶段抬升
      expect(data?.schemaVersion).toBe(SCHEMA_VERSION)
      expect(data?.children.map((child) => child.name)).toEqual(['小满', '小禾'])
      expect(data?.checkins).toHaveLength(fixture.checkins)
      expect(data?.checkins[0].note).toBe(fixture.firstCheckinNote)
      expect(data?.checkins[0].images?.[0]?.path).toBe('works/k1.jpg')
      expect(data?.ledger).toHaveLength(fixture.ledger)
      if (fixture.version >= 18) {
        expect(data?.ledger.find((entry) => entry.id === 'l2')?.note).toBe('本周零花钱')
        expect(data?.ledgerAllowances?.[0]?.amount).toBe(500)
        expect(data?.goals[0].progress).toBeGreaterThan(0)
      }
      if (fixture.version === 26) {
        expect(data?.checkins.find((item) => item.id === 'k3')?.repair).toBe(true)
        expect(data?.pets?.[0]?.name).toBe('小狐狸')
        expect(data?.studyHomework?.[0]?.title).toBe('口算 20 题')
      }

      // 渲染层归一化 + 回写：走真实 upsert，验证补列后整份数据仍能写入
      const normalized = normalizeData(data as AppData)
      expect(normalized.schemaVersion).toBeGreaterThanOrEqual(fixture.version)
      await writeData(normalized)

      // 重启后数据与版本号都要还在
      await closeDatabaseAndWait()
      await initDatabase()
      const restarted = await readData()
      expect(restarted?.schemaVersion).toBe(normalized.schemaVersion)
      expect(restarted?.children.map((child) => child.name)).toEqual(['小满', '小禾'])
      expect(restarted?.checkins).toHaveLength(fixture.checkins)
      expect(restarted?.checkins[0].images?.[0]?.path).toBe('works/k1.jpg')
    },
    30_000
  )
})

describe('备份 → 恢复 → 重启', () => {
  it('备份历史库升级后的现场，恢复后重启数据与版本都回到备份时', async () => {
    await seedLegacyDatabase('legacy-v18.sql')
    await initDatabase()

    const beforeBackup = normalizeData((await readData()) as AppData)
    beforeBackup.children[0].name = '小满·备份前'
    beforeBackup.checkins.push(checkin('kBak', '备份前的记录'))
    await writeData(beforeBackup)

    await startBackupService()

    // 配置走真实 IPC 校验：备份目录必须是绝对路径，且不能落在应用数据目录里
    await expect(
      invoke('backup:update-config', { dir: 'relative/backups' })
    ).rejects.toThrow('备份目录必须是绝对路径')
    await expect(
      invoke('backup:update-config', { dir: join(userDataDir, 'backups') })
    ).rejects.toThrow('备份目录不能放在应用数据目录里')
    const configured = await invoke<{ config: { dir: string } }>('backup:update-config', {
      dir: backupRoot,
      enabled: false,
      includeMedia: false
    })
    expect(configured.config.dir).toBe(backupRoot)

    const run = await invoke<{ ok: boolean; path: string; message: string }>('backup:run')
    expect(run.ok).toBe(true)
    expect(run.path.startsWith(backupRoot)).toBe(true)
    expect(/GrowBuddy-Backup-\d{8}-\d{6}$/.test(run.path)).toBe(true)

    const backupDb = join(run.path, 'growup.db')
    expect((await stat(backupDb)).size).toBeGreaterThan(0)
    const manifest = JSON.parse(await readFile(join(run.path, 'manifest.json'), 'utf8')) as {
      app: string
      mode: string
      database: string
      bytes: number
    }
    expect(manifest).toMatchObject({ app: 'GrowBuddy', mode: 'manual', database: 'growup.db' })
    expect(manifest.bytes).toBeGreaterThan(0)

    const history = await invoke<Array<{ path: string; mode: string }>>('backup:history')
    expect(history).toHaveLength(1)
    expect(history[0]).toMatchObject({ path: run.path, mode: 'manual' })

    const backedUp = readRows<{ name: string; note: string }>(
      backupDb,
      `SELECT "children"."name" AS "name", "checkins"."note" AS "note"
       FROM "children" JOIN "checkins" ON "checkins"."childId" = "children"."id"
       WHERE "checkins"."id" = 'kBak'`
    )
    expect(backedUp).toEqual([{ name: '小满·备份前', note: '备份前的记录' }])

    // 备份之后继续使用，产生「备份时还没有」的数据
    const afterBackup = normalizeData((await readData()) as AppData)
    afterBackup.children[0].name = '小满·备份后'
    afterBackup.checkins.push(checkin('kAfter', '备份后的记录'))
    await writeData(afterBackup)

    const restored = await invoke<{
      ok: boolean
      closedDatabase: boolean
      safetyPath?: string
      message: string
    }>('backup:restore', run.path)
    expect(restored.ok).toBe(true)
    expect(restored.closedDatabase).toBe(true)
    expect(relaunch).toHaveBeenCalledTimes(1)
    // 恢复会换掉库文件并清掉 WAL，避免旧日志缠住新库
    await expect(stat(`${liveDb()}-wal`)).rejects.toThrow()

    // 现场已回到备份时刻：备份后的数据不存在
    const liveAfterRestore = readRows<{ name: string }>(
      liveDb(),
      `SELECT "name" FROM "children" WHERE "id" = 'c1'`
    )
    expect(liveAfterRestore[0]?.name).toBe('小满·备份前')
    expect(
      readRows(liveDb(), `SELECT "id" FROM "checkins" WHERE "id" = 'kBak'`)
    ).toHaveLength(1)
    expect(
      readRows(liveDb(), `SELECT "id" FROM "checkins" WHERE "id" = 'kAfter'`)
    ).toHaveLength(0)

    // 恢复前的现场留在 restore-points 里，可以再回退
    const restorePoints = await readdir(join(userDataDir, RESTORE_POINT_DIR))
    expect(restorePoints).toHaveLength(1)
    const safety = join(userDataDir, RESTORE_POINT_DIR, restorePoints[0], 'growup.db')
    expect(
      readRows<{ name: string }>(safety, `SELECT "name" FROM "children" WHERE "id" = 'c1'`)[0]?.name
    ).toBe('小满·备份后')
    expect(readRows(safety, `SELECT "id" FROM "checkins" WHERE "id" = 'kAfter'`)).toHaveLength(1)

    // 重启：走真实启动流程再次迁移/建表，数据保持备份时刻的样子
    await initDatabase()
    const restarted = await readData()
    expect(restarted?.children[0].name).toBe('小满·备份前')
    expect(restarted?.checkins.map((item) => item.id)).toContain('kBak')
    expect(restarted?.checkins.map((item) => item.id)).not.toContain('kAfter')
    expect(restarted?.schemaVersion).toBe(beforeBackup.schemaVersion)
    expect(tableNames(liveDb())).toHaveLength(47)
    // 历史库恢复后重启仍然会被补齐 v33 的列
    expect(columnNames(liveDb(), 'checkins')).toContain('minutes')
  }, 30_000)
})

describe('升级失败可回退', () => {
  it('升级中途失败时隔离坏库、自动重建，并能从升级前备份恢复全部数据', async () => {
    await seedLegacyDatabase('legacy-v26.sql')
    await initDatabase()

    const preUpgrade = normalizeData((await readData()) as AppData)
    preUpgrade.children[0].name = '小满·升级前'
    preUpgrade.checkins.push(checkin('kPreUpgrade', '升级前的记录'))
    await writeData(preUpgrade)

    // 升级前先备份（真实备份链路），作为回退来源
    await startBackupService()
    const backupRun = await invoke<{ ok: boolean; path: string }>('backup:run')
    expect(backupRun.ok).toBe(true)
    const backupDb = join(backupRun.path, 'growup.db')
    expect(
      readRows(backupDb, `SELECT "id" FROM "checkins" WHERE "id" = 'kPreUpgrade'`)
    ).toHaveLength(1)

    // 模拟下一次启动时升级在补索引阶段失败（磁盘/权限类错误的等价注入）
    // 注意：失败点必须选「每次 ensureSchema 都会执行」的语句，否则老库已升级过就注入不到
    await closeDatabaseAndWait()
    state.failSql = /CREATE INDEX IF NOT EXISTS "idx_habit_obs_batch"/

    await initDatabase()

    // 升级失败：原库被隔离命名保存，数据一条不少
    const broken = (await readdir(userDataDir)).filter((name) =>
      name.startsWith('growup.db.broken-')
    )
    expect(broken).toHaveLength(1)
    const brokenDb = join(userDataDir, broken[0])
    expect(
      readRows<{ name: string }>(brokenDb, `SELECT "name" FROM "children" WHERE "id" = 'c1'`)[0]
        ?.name
    ).toBe('小满·升级前')
    expect(
      readRows(brokenDb, `SELECT "id" FROM "checkins" WHERE "id" = 'kPreUpgrade'`)
    ).toHaveLength(1)

    // 自动重建出来的是空库，不会把「迁移失败」伪装成成功
    expect(await readData()).toBeNull()

    // 从升级前备份恢复，重启后数据完整回来，且重新补齐 v33 表结构
    const restored = await invoke<{ ok: boolean; closedDatabase: boolean }>(
      'backup:restore',
      backupRun.path
    )
    expect(restored.ok).toBe(true)
    expect(relaunch).toHaveBeenCalled()

    await initDatabase()
    const recovered = await readData()
    expect(recovered?.children[0].name).toBe('小满·升级前')
    expect(recovered?.checkins.map((item) => item.id)).toContain('kPreUpgrade')
    expect(recovered?.schemaVersion).toBe(preUpgrade.schemaVersion)
    expect(tableNames(liveDb())).toHaveLength(47)
    expect(columnNames(liveDb(), 'checkins')).toContain('minutes')
    expect(columnNames(liveDb(), 'ledger_allowances')).toContain('minRecords')

    // 备份本身没有被恢复流程破坏，仍可再次回退
    expect(
      readRows(backupDb, `SELECT "id" FROM "checkins" WHERE "id" = 'kPreUpgrade'`)
    ).toHaveLength(1)
    expect((await stat(join(backupRun.path, 'manifest.json'))).size).toBeGreaterThan(0)
  }, 30_000)
})
