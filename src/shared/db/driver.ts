/** SQLite 驱动统一接口：桌面端用 better-sqlite3，Android 端用 Capacitor SQLite */
export type SqlValue = string | number | null

export interface SqlDriver {
  /** 建表 / 设置 PRAGMA 等初始化动作，可重复调用 */
  init(): Promise<void>
  all<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>
  run(sql: string, params?: SqlValue[]): Promise<void>
  transaction<T>(work: () => Promise<T>): Promise<T>
  close(): Promise<void>
}
