import { app, dialog } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AppData, TokenUsageRecord } from '../../shared/types'
import { reshapeLegacyData, shouldImportLegacy } from '../../shared/db/legacy'
import { countRows, loadAppData, saveAppData } from '../../shared/db/repository'
import { ensureSchema, SCHEMA_VERSION } from '../../shared/db/schema'
import { assertWalletData, normalizeWalletData } from '../../shared/wallets'
import { BetterSqliteDriver } from './driver'
import { backupLegacyFile, dataJsonPath, fileExists } from './legacyFile'
import { SNAPSHOT_DIR, SNAPSHOT_KEEP, SNAPSHOT_PREFIX } from './restore'
import {
  appendImportRecord,
  appendIntent,
  appendIntentResult,
  appendMigrateRecord,
  appendWritePlan,
  getTxLog,
  planWrite,
  type IntentHandle
} from '../txlog/service'
import log from '../logger'

const logger = log.scope('db')
let driver: BetterSqliteDriver | null = null
let databasePath = ''
let writeQueue: Promise<unknown> = Promise.resolve()

/** 兜底快照目录与保留份数：写库彻底失败时至少把这次的数据留在磁盘上 */
const RESCUE_DIR = 'rescue'
const RESCUE_KEEP = 5

/**
 * 表结构与 upsert 不匹配的特征错误（GB-001）。
 * 这类错误在 prepare 阶段就抛出，会让整份数据都写不进库，必须修表后重试。
 */
const SCHEMA_MISMATCH_PATTERN =
  /ON CONFLICT clause|has no column named|no such column|no such table|no column named/i

function isSchemaMismatch(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return SCHEMA_MISMATCH_PATTERN.test(message)
}

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

async function openDriver(): Promise<BetterSqliteDriver> {
  let opened: BetterSqliteDriver | null = null
  try {
    opened = new BetterSqliteDriver(databasePath)
    await opened.init()
    const schema = await ensureSchema(opened)
    if (schema.walletMigration) {
      logger.info(
        `[db] 已迁移到 schemaVersion ${SCHEMA_VERSION}`,
        `从 ${schema.walletMigration.fromVersion}`,
        schema.walletMigration.counts
      )
      // 迁移只记一条批量计数，避免逐行刷满事务日志
      await appendMigrateRecord({
        fromVersion: schema.walletMigration.fromVersion,
        toVersion: schema.walletMigration.toVersion,
        counts: schema.walletMigration.counts
      })
    }
    if (schema.rebuilt.length > 0) {
      logger.warn('[db] 表结构缺少主键，已重建并保留原有数据', schema.rebuilt.join(', '))
    }
    if (schema.failed.length > 0) {
      logger.error('[db] 以下表结构修复失败，写入会走兜底快照', schema.failed.join(', '))
    }
    return opened
  } catch (error) {
    // 初始化失败时及时释放文件句柄，Windows 下才能成功改名隔离坏库
    if (opened) await opened.close().catch(() => undefined)
    throw error
  }
}

/** 数据库损坏时改名隔离，随后重建空库 */
async function quarantineDatabase(): Promise<void> {
  const stamp = timestamp()
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      await fs.rename(`${databasePath}${suffix}`, `${databasePath}.broken-${stamp}${suffix}`)
    } catch {
      // 文件不存在时忽略
    }
  }
  logger.warn('损坏数据库已隔离', databasePath)
}

async function importLegacyJson(active: BetterSqliteDriver): Promise<void> {
  const jsonPath = dataJsonPath(app.getPath('userData'))
  const jsonExists = await fileExists(jsonPath)
  const existing = await loadAppData(active)
  if (!shouldImportLegacy(existing !== null, jsonExists)) return

  try {
    const raw = await fs.readFile(jsonPath, 'utf8')
    const parsed = normalizeWalletData(
      reshapeLegacyData(JSON.parse(raw) as Record<string, unknown>) as unknown as AppData
    ).data
    await saveAppData(active, parsed as unknown as AppData)
    const backup = await backupLegacyFile(jsonPath)
    const counts = await countRows(active)
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
    await appendImportRecord({ source: 'data.json', counts, total })
    logger.info(`[db] 已从 data.json 导入 ${total} 条记录，原文件备份为 ${backup}`)
  } catch (error) {
    logger.error('[db] 迁移 data.json 失败', error)
    dialog.showErrorBox(
      '数据迁移失败',
      '原 data.json 已保留。请先备份该文件，再重新启动应用重试。'
    )
    app.exit(1)
  }
}

export async function initDatabase(): Promise<void> {
  databasePath = join(app.getPath('userData'), 'growup.db')
  await fs.mkdir(app.getPath('userData'), { recursive: true })

  try {
    driver = await openDriver()
  } catch (error) {
    logger.error('[db] 打开数据库失败，尝试重建', error)
    await quarantineDatabase()
    try {
      driver = await openDriver()
    } catch (retryError) {
      logger.error('[db] 重建数据库失败', retryError)
      dialog.showErrorBox(
        '数据库初始化失败',
        '无法创建本地数据库，请检查磁盘空间或联系开发者。'
      )
      throw retryError
    }
  }

  logger.info('[db] ready', databasePath)
  await importLegacyJson(driver)
  await snapshotDatabase()
}

export async function readData(): Promise<AppData | null> {
  if (!driver) return null
  try {
    return await loadAppData(driver)
  } catch (error) {
    logger.error('[db] 读取数据失败', error)
    return null
  }
}

export interface DatabaseDiagnostics {
  available: boolean
  schemaVersion: number | null
  quickCheck: string
  journalMode: string
  pageSize: number | null
  pageCount: number | null
  freelistCount: number | null
  sizeBytes: number
  walBytes: number
  shmBytes: number
  tableNames: string[]
  error?: string
}

async function fileSize(path: string): Promise<number> {
  try {
    const info = await fs.stat(path)
    return info.isFile() ? info.size : 0
  } catch {
    return 0
  }
}

/**
 * 诊断包使用的数据库健康信息。
 *
 * 只读取结构 / 完整性 / 文件大小，不读取任何业务表内容，
 * 也不返回每张表的行数，避免把「家里有几个孩子」这类信息带出去。
 */
export async function getDatabaseDiagnostics(): Promise<DatabaseDiagnostics | null> {
  if (!driver || !databasePath) return null
  try {
    const quickRows = await driver.all<Record<string, string>>('PRAGMA quick_check(1)')
    const quickCheck = Object.values(quickRows[0] ?? {})[0] ?? 'unknown'
    const journal = await driver.all<{ journal_mode?: string }>('PRAGMA journal_mode')
    const pageSize = await driver.all<{ page_size?: number }>('PRAGMA page_size')
    const pageCount = await driver.all<{ page_count?: number }>('PRAGMA page_count')
    const freelist = await driver.all<{ freelist_count?: number }>('PRAGMA freelist_count')
    const meta = await driver.all<{ value?: string }>(
      'SELECT "value" FROM "meta" WHERE "key" = ?',
      ['schemaVersion']
    )
    const tables = await driver.all<{ name: string }>(
      `SELECT "name" FROM "sqlite_master" WHERE "type" = 'table' AND "name" NOT LIKE 'sqlite_%' ORDER BY "name"`
    )
    return {
      available: true,
      schemaVersion: meta[0]?.value ? Number(meta[0].value) : null,
      quickCheck,
      journalMode: journal[0]?.journal_mode ?? 'unknown',
      pageSize: pageSize[0]?.page_size ?? null,
      pageCount: pageCount[0]?.page_count ?? null,
      freelistCount: freelist[0]?.freelist_count ?? null,
      sizeBytes: await fileSize(databasePath),
      walBytes: await fileSize(`${databasePath}-wal`),
      shmBytes: await fileSize(`${databasePath}-shm`),
      tableNames: tables.map((row) => row.name)
    }
  } catch (error) {
    return {
      available: false,
      schemaVersion: null,
      quickCheck: 'error',
      journalMode: 'unknown',
      pageSize: null,
      pageCount: null,
      freelistCount: null,
      sizeBytes: await fileSize(databasePath),
      walBytes: 0,
      shmBytes: 0,
      tableNames: [],
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

/**
 * 写库失败时先尝试自愈：重新执行建表/补列/主键检查，再原样重试一次。
 * 覆盖两类现场问题：老库表缺主键、运行期新增列没补上。
 */
async function saveWithRepair(active: BetterSqliteDriver, data: AppData): Promise<void> {
  try {
    await saveAppData(active, data)
    return
  } catch (error) {
    if (!isSchemaMismatch(error)) throw error
    logger.warn('[db] 写入报表结构不匹配，尝试修复后重试', error)
    const repaired = await ensureSchema(active)
    logger.warn(
      '[db] 表结构修复完成，重试写入',
      `重建：${repaired.rebuilt.join(', ') || '无'}`,
      `失败：${repaired.failed.join(', ') || '无'}`
    )
    await saveAppData(active, data)
  }
}

export async function writeData(data: AppData): Promise<boolean> {
  if (!driver) return false
  const active = driver
  // 历史库可能已有负余额，整库回写必须保留；新增/修改造成的透支仍由 DB 触发器拒绝
  const prepared = normalizeWalletData(data).data
  assertWalletData(prepared, { allowNegativeBalance: true })
  const next = writeQueue.then(async () => {
    // 事务日志：先读旧快照算 diff；未初始化 txlog 时完全跳过，不影响原有写入
    const txlogActive = getTxLog() !== null
    const before = txlogActive ? await loadAppData(active).catch(() => null) : null
    const plan = txlogActive
      ? planWrite(
          before as unknown as Record<string, unknown> | null,
          prepared as unknown as Record<string, unknown>,
          'writeData'
        )
      : null
    // 高危无 intent 不执行：intent 写失败会抛错，让本次业务写中止
    let intent: IntentHandle | null = null
    if (plan && plan.highRisk && plan.changes.length > 0) {
      intent = await appendIntent(plan, `${plan.action} ${plan.changes.length} 条`)
    }
    try {
      await saveWithRepair(active, prepared)
    } catch (error) {
      if (intent) await appendIntentResult(intent, 'failed', plan?.changes.length ?? 0, String(error))
      throw error
    }
    if (plan && plan.changes.length > 0) {
      const logged = await appendWritePlan(plan, intent)
      if (!logged) logger.warn('[db] 业务已提交，但事务日志追加失败，已记日志缺口')
    } else if (intent) {
      await appendIntentResult(intent, 'ok', 0)
    }
  })
  writeQueue = next.catch(() => undefined)
  await next
  return true
}

/**
 * 保底快照：写库彻底失败时把这次的数据整体落到 rescue 目录，
 * 避免渲染层改了一大堆却因为一次写库异常全部丢掉。
 */
export async function saveRescueSnapshot(data: AppData): Promise<string | null> {
  try {
    const dir = join(app.getPath('userData'), RESCUE_DIR)
    await fs.mkdir(dir, { recursive: true })
    const dest = join(dir, `data-${timestamp()}.json`)
    await fs.writeFile(dest, JSON.stringify(data), 'utf8')
    const names = (await fs.readdir(dir))
      .filter((name) => name.startsWith('data-') && name.endsWith('.json'))
      .sort()
    while (names.length > RESCUE_KEEP) {
      const name = names.shift()
      if (!name) break
      await fs.unlink(join(dir, name)).catch(() => undefined)
    }
    return dest
  } catch (error) {
    logger.error('[db] 写保底快照失败', error)
    return null
  }
}

/** 生成数据库一致性快照到目标文件，供自动备份使用 */
export async function backupDatabaseTo(dest: string): Promise<boolean> {
  if (!driver) return false
  const active = driver
  const next = writeQueue.then(() => active.backupTo(dest))
  writeQueue = next.catch(() => undefined)
  await next
  return true
}

async function pruneSnapshots(dir: string): Promise<void> {
  const names = (await fs.readdir(dir))
    .filter((name) => name.startsWith(SNAPSHOT_PREFIX) && name.endsWith('.db'))
    .sort()
  while (names.length > SNAPSHOT_KEEP) {
    const name = names.shift()
    if (!name) break
    await fs.unlink(join(dir, name)).catch(() => undefined)
  }
}

/**
 * 启动时留存一份数据库快照，实时库意外丢失时可从最近快照恢复。
 * 空库不生成快照，避免把有价值的旧快照挤掉。
 */
async function snapshotDatabase(): Promise<void> {
  if (!driver) return
  try {
    const counts = await countRows(driver)
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
    if (total === 0) return
    const dir = join(app.getPath('userData'), SNAPSHOT_DIR)
    await fs.mkdir(dir, { recursive: true })
    const dest = join(dir, `${SNAPSHOT_PREFIX}${timestamp()}.db`)
    if (await backupDatabaseTo(dest)) {
      await pruneSnapshots(dir)
      logger.info('[db] 已生成本地快照', dest)
    }
  } catch (error) {
    logger.warn('[db] 生成本地快照失败', error)
  }
}

export function closeDatabase(): void {
  if (!driver) return
  try {
    driver.checkpoint()
  } catch (error) {
    logger.error('[db] WAL checkpoint 失败', error)
  }
  void driver.close()
  driver = null
}

/**
 * 恢复备份前用：checkpoint 后等文件句柄真正关掉。
 * closeDatabase 是「发了就走」，Windows 下紧接着改库文件会撞上占用，所以另开一个可等待的版本。
 */
export async function closeDatabaseAndWait(): Promise<void> {
  if (!driver) return
  const active = driver
  driver = null
  try {
    active.checkpoint()
  } catch (error) {
    logger.error('[db] WAL checkpoint 失败', error)
  }
  try {
    await active.close()
  } catch (error) {
    logger.error('[db] 关闭数据库失败', error)
  }
}

/** Token 用量保留天数，避免记录长期累积 */
const TOKEN_USAGE_RETENTION_DAYS = 90

/** 记录一次模型调用的 Token 消耗 */
export async function appendTokenUsage(
  input: Omit<TokenUsageRecord, 'id'> & { id?: string }
): Promise<void> {
  if (!driver) return
  const active = driver
  const record: TokenUsageRecord = { ...input, id: input.id ?? randomUUID() }
  const next = writeQueue.then(async () => {
    await active.run(
      `INSERT OR REPLACE INTO "token_usage" ("id", "at", "providerId", "model", "inputTokens", "outputTokens", "totalTokens") VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        record.id,
        record.at,
        record.providerId,
        record.model,
        record.inputTokens,
        record.outputTokens,
        record.totalTokens
      ]
    )
    const cutoff = new Date(
      Date.now() - TOKEN_USAGE_RETENTION_DAYS * 24 * 60 * 60 * 1000
    ).toISOString()
    await active.run(`DELETE FROM "token_usage" WHERE "at" < ?`, [cutoff])
  })
  writeQueue = next.catch(() => undefined)
  await next.catch(() => undefined)
}

/** 读取指定时间之后的 Token 用量记录 */
export async function listTokenUsage(since: string): Promise<TokenUsageRecord[]> {
  if (!driver) return []
  try {
    const rows = await driver.all<Record<string, unknown>>(
      `SELECT * FROM "token_usage" WHERE "at" >= ? ORDER BY "at" ASC`,
      [since]
    )
    return rows.map((row) => ({
      id: String(row.id ?? ''),
      at: String(row.at ?? ''),
      providerId: String(row.providerId ?? ''),
      model: String(row.model ?? ''),
      inputTokens: Number(row.inputTokens) || 0,
      outputTokens: Number(row.outputTokens) || 0,
      totalTokens: Number(row.totalTokens) || 0
    }))
  } catch (error) {
    logger.error('[db] 读取 Token 用量失败', error)
    return []
  }
}
