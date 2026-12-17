/**
 * 备份清单读取：后台只读展示最近一次备份的时间、大小与路径。
 *
 * 清单由 server/scripts/backup.ts 写入 `DATA_DIR/backups/latest.json`，
 * 这里只读文件、不做恢复，也不返回录音文件名或任何业务内容。
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

export interface BackupManifest {
  version: 1
  createdAt: string
  /** 备份目录绝对路径 */
  path: string
  totalBytes: number
  dbBytes: number
  recordingsBytes: number
  recordingsFiles: number
}

export interface BackupView extends BackupManifest {
  /** 备份目录里账号库文件名，仅用于展示 */
  dbFile: string
}

const BACKUP_PREFIX = 'growbuddy-backup-'
const MAX_ITEMS = 5

export function backupsDirOf(dataDir: string): string {
  return resolve(dataDir, 'backups')
}

function parseManifest(text: string): BackupManifest | null {
  try {
    const value = JSON.parse(text) as Record<string, unknown>
    if (value.version !== 1) return null
    if (typeof value.createdAt !== 'string' || typeof value.path !== 'string') return null
    const totalBytes = Number(value.totalBytes)
    const dbBytes = Number(value.dbBytes)
    const recordingsBytes = Number(value.recordingsBytes)
    const recordingsFiles = Number(value.recordingsFiles)
    if (![totalBytes, dbBytes, recordingsBytes, recordingsFiles].every(Number.isFinite)) return null
    return {
      version: 1,
      createdAt: value.createdAt,
      path: value.path,
      totalBytes,
      dbBytes,
      recordingsBytes,
      recordingsFiles
    }
  } catch {
    return null
  }
}

/** 读最近一次备份清单；没有备份或清单损坏时返回 null */
export function readLatestBackup(dataDir: string): BackupView | null {
  const dir = backupsDirOf(dataDir)
  const latestPath = join(dir, 'latest.json')
  if (!existsSync(latestPath)) return null
  try {
    const manifest = parseManifest(readFileSync(latestPath, 'utf8'))
    if (!manifest) return null
    return { ...manifest, dbFile: 'growup-accounts.db' }
  } catch {
    return null
  }
}

/** 列出最近的几次备份（最多 5 条），按清单时间倒序 */
export function listBackups(dataDir: string): BackupView[] {
  const dir = backupsDirOf(dataDir)
  if (!existsSync(dir)) return []
  let entries: string[] = []
  try {
    entries = readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.startsWith(BACKUP_PREFIX))
      .map((entry) => entry.name)
  } catch {
    return []
  }
  const items: BackupView[] = []
  for (const name of entries) {
    const manifestPath = join(dir, name, 'manifest.json')
    if (!existsSync(manifestPath)) continue
    try {
      const manifest = parseManifest(readFileSync(manifestPath, 'utf8'))
      if (manifest) items.push({ ...manifest, dbFile: 'growup-accounts.db' })
    } catch {
      // 单个清单损坏不影响其他备份展示
    }
  }
  return items
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_ITEMS)
}
