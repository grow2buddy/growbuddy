import { existsSync, readdirSync, statSync } from 'fs'
import { basename, dirname, join } from 'path'

/** 本地数据库快照目录（位于 userData 下） */
export const SNAPSHOT_DIR = 'db-snapshots'
/** 快照文件前缀，只认这个前缀，避免误删用户其它文件 */
export const SNAPSHOT_PREFIX = 'growup-snapshot-'
/** 保留的快照数量 */
export const SNAPSHOT_KEEP = 7

export interface RestoreFile {
  path: string
  mtimeMs: number
}

function statFile(path: string): RestoreFile | null {
  if (!existsSync(path)) return null
  try {
    return { path, mtimeMs: statSync(path).mtimeMs }
  } catch {
    return null
  }
}

/** 列出本地快照，按修改时间从新到旧排列 */
export function listSnapshots(userDataDir: string): RestoreFile[] {
  const dir = join(userDataDir, SNAPSHOT_DIR)
  if (!existsSync(dir)) return []
  try {
    return readdirSync(dir)
      .filter((name) => name.startsWith(SNAPSHOT_PREFIX) && name.endsWith('.db'))
      .map((name) => statFile(join(dir, name)))
      .filter((item): item is RestoreFile => item !== null)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
  } catch {
    return []
  }
}

/** 列出历史数据目录里可用的 growup.db */
export function listLegacyDatabases(
  appDataRoot: string,
  folders: readonly string[]
): RestoreFile[] {
  return folders
    .map((folder) => statFile(join(appDataRoot, folder, 'growup.db')))
    .filter((item): item is RestoreFile => item !== null)
}

/**
 * 选择最新的可恢复数据源：快照和旧目录里取修改时间最新的一份。
 * 这样即使实时库意外丢失，也不会被更旧的遗留目录覆盖。
 */
export function pickRestoreSource(
  snapshots: readonly RestoreFile[],
  legacy: readonly RestoreFile[]
): RestoreFile | null {
  const candidates = [...snapshots, ...legacy]
  if (candidates.length === 0) return null
  return candidates.reduce((newest, item) => (item.mtimeMs > newest.mtimeMs ? item : newest))
}

/** 判断某个恢复源是否属于本地快照目录 */
export function isSnapshotPath(path: string): boolean {
  return basename(dirname(path)) === SNAPSHOT_DIR
}
