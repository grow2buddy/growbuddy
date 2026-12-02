import Database from 'better-sqlite3'
import type { SqlDriver, SqlValue } from '../../shared/db/driver'

/** 桌面端驱动：better-sqlite3 为同步 API，这里包成统一的异步接口 */
export class BetterSqliteDriver implements SqlDriver {
  private readonly db: Database.Database

  constructor(file: string) {
    this.db = new Database(file)
  }

  async init(): Promise<void> {
    this.db.pragma('journal_mode = WAL')
    this.db.pragma('synchronous = NORMAL')
    this.db.pragma('foreign_keys = ON')
  }

  async all<T = Record<string, unknown>>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return this.db.prepare(sql).all(...params) as T[]
  }

  async run(sql: string, params: SqlValue[] = []): Promise<void> {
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
    this.db.pragma('wal_checkpoint(TRUNCATE)')
  }

  /** 用 SQLite 在线备份 API 生成一致性快照，写入过程中应用仍可读写 */
  async backupTo(dest: string): Promise<void> {
    await this.db.backup(dest)
  }
}
