import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { SQLiteDBConnection } from '@capacitor-community/sqlite'
import type { AppData } from '@shared/types'
import type { SqlDriver, SqlValue } from '@shared/db/driver'
import { ensureSchema } from '@shared/db/schema'
import { loadAppData, saveAppData } from '@shared/db/repository'
import { reshapeLegacyData, shouldImportLegacy } from '@shared/db/legacy'

const DB_NAME = 'growup'
const LEGACY_JSON = 'data.json'
const LEGACY_BACKUP = 'data.json.bak'

/** Android 驱动：@capacitor-community/sqlite 为异步 API，直接实现统一接口 */
class CapacitorSqlDriver implements SqlDriver {
  constructor(private readonly db: SQLiteDBConnection) {}

  async init(): Promise<void> {
    await ensureSchema(this)
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    const result = await this.db.query(sql, params as unknown[])
    return (result.values ?? []) as T[]
  }

  async run(sql: string, params: SqlValue[] = []): Promise<void> {
    // 无参数的语句（建表 / PRAGMA）走 execute，避免插件把 DDL 当预处理语句
    if (params.length === 0) {
      await this.db.execute(sql)
      return
    }
    await this.db.run(sql, params as unknown[])
  }

  async transaction<T>(work: () => Promise<T>): Promise<T> {
    await this.db.beginTransaction()
    try {
      const result = await work()
      await this.db.commitTransaction()
      return result
    } catch (error) {
      try {
        await this.db.rollbackTransaction()
      } catch {
        // 回滚失败时保留原始错误
      }
      throw error
    }
  }

  async close(): Promise<void> {
    try {
      await this.db.close()
    } catch {
      // 连接可能已经被插件关闭
    }
  }
}

let driver: CapacitorSqlDriver | null = null
let initializing: Promise<void> | null = null
let writeQueue: Promise<unknown> = Promise.resolve()

async function legacyJsonExists(): Promise<boolean> {
  try {
    await Filesystem.stat({ path: LEGACY_JSON, directory: Directory.Data })
    return true
  } catch {
    return false
  }
}

async function importLegacyJson(active: CapacitorSqlDriver): Promise<void> {
  const exists = await legacyJsonExists()
  const existing = await loadAppData(active)
  if (!shouldImportLegacy(existing !== null, exists)) return

  const { data } = await Filesystem.readFile({
    path: LEGACY_JSON,
    directory: Directory.Data,
    encoding: Encoding.UTF8
  })
  const parsed = reshapeLegacyData(JSON.parse(String(data)) as Record<string, unknown>)
  await saveAppData(active, parsed as unknown as AppData)
  try {
    await Filesystem.deleteFile({ path: LEGACY_BACKUP, directory: Directory.Data })
  } catch {
    // 没有旧的备份文件
  }
  await Filesystem.rename({
    from: LEGACY_JSON,
    to: LEGACY_BACKUP,
    directory: Directory.Data,
    toDirectory: Directory.Data
  })
  console.info('[db] Android 已从 data.json 导入数据库，原文件备份为 data.json.bak')
}

async function openDriver(): Promise<CapacitorSqlDriver> {
  const { CapacitorSQLite, SQLiteConnection } = await import('@capacitor-community/sqlite')
  const sqlite = new SQLiteConnection(CapacitorSQLite)
  try {
    await sqlite.checkConnectionsConsistency()
  } catch {
    // 插件首次加载时可能没有历史连接，忽略
  }
  const { result } = await sqlite.isConnection(DB_NAME, false)
  const connection = result
    ? await sqlite.retrieveConnection(DB_NAME, false)
    : await sqlite.createConnection(DB_NAME, false, 'no-encryption', 1, false)
  await connection.open()
  const created = new CapacitorSqlDriver(connection)
  await created.init()
  return created
}

/** 首次调用时建立连接、建表并导入旧 data.json；重复调用复用同一连接 */
export async function initAndroidDatabase(): Promise<void> {
  if (driver) return
  if (!initializing) {
    initializing = (async () => {
      const created = await openDriver()
      await importLegacyJson(created)
      driver = created
    })().finally(() => {
      initializing = null
    })
  }
  await initializing
}

export async function androidLoadData(): Promise<AppData | null> {
  if (!driver) return null
  try {
    return await loadAppData(driver)
  } catch (error) {
    console.error('[db] Android 读取数据失败', error)
    return null
  }
}

export async function androidSaveData(data: AppData): Promise<boolean> {
  if (!driver) return false
  const active = driver
  const next = writeQueue.then(() => saveAppData(active, data))
  writeQueue = next.catch(() => undefined)
  try {
    await next
    return true
  } catch (error) {
    console.error('[db] Android 保存数据失败', error)
    return false
  }
}
