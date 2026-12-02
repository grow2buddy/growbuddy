import { app, dialog } from 'electron'
import { randomUUID } from 'crypto'
import { promises as fs } from 'fs'
import { join } from 'path'
import type { AppData, TokenUsageRecord } from '../../shared/types'
import { reshapeLegacyData, shouldImportLegacy } from '../../shared/db/legacy'
import { countRows, loadAppData, saveAppData } from '../../shared/db/repository'
import { ensureSchema } from '../../shared/db/schema'
import { BetterSqliteDriver } from './driver'
import { backupLegacyFile, dataJsonPath, fileExists } from './legacyFile'
import { SNAPSHOT_DIR, SNAPSHOT_KEEP, SNAPSHOT_PREFIX } from './restore'
import log from '../logger'

const logger = log.scope('db')
let driver: BetterSqliteDriver | null = null
let databasePath = ''
let writeQueue: Promise<unknown> = Promise.resolve()

function timestamp(): string {
  return new Date().toISOString().replace(/[:.]/g, '-')
}

async function openDriver(): Promise<BetterSqliteDriver> {
  let opened: BetterSqliteDriver | null = null
  try {
    opened = new BetterSqliteDriver(databasePath)
    await opened.init()
    await ensureSchema(opened)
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
    const parsed = reshapeLegacyData(JSON.parse(raw) as Record<string, unknown>)
    await saveAppData(active, parsed as unknown as AppData)
    const backup = await backupLegacyFile(jsonPath)
    const counts = await countRows(active)
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0)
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

export async function writeData(data: AppData): Promise<boolean> {
  if (!driver) return false
  const active = driver
  const next = writeQueue.then(() => saveAppData(active, data))
  writeQueue = next.catch(() => undefined)
  await next
  return true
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
