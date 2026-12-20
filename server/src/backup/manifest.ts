/**
 * 备份清单读取：后台只读展示最近一次备份的时间、大小与路径。
 *
 * 清单由 server/scripts/backup.ts 写入 `DATA_DIR/backups/latest.json`，
 * 这里只读文件、不做恢复，也不返回录音文件名或任何业务内容。
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

export interface BackupManifest {
  version: 1
  createdAt: string
  /** 备份目录绝对路径（只在服务端内部使用） */
  path: string
  totalBytes: number
  dbBytes: number
  recordingsBytes: number
  recordingsFiles: number
  /** v1.21 云资源用量表随账号库一起快照；老备份没有这两个字段 */
  usageEvents?: number
  usageDaily?: number
}

export interface BackupStatus {
  version: 1
  status: 'success' | 'failed'
  at: string
  durationMs: number
  /** 失败原因（已把 DATA_DIR 绝对路径替换成 <DATA_DIR>） */
  error: string | null
  /** 失败时为空；成功时为备份目录名 */
  backupName: string | null
}

export interface BackupView extends BackupManifest {
  /** 备份目录名，用于后台展示，不暴露绝对路径 */
  name: string
  /** 相对 DATA_DIR 的路径，例如 backups/growbuddy-backup-20261217-145302 */
  relativePath: string
  /** 备份目录里的账号库文件名 */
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
      recordingsFiles,
      usageEvents: Number.isFinite(Number(value.usageEvents)) ? Number(value.usageEvents) : undefined,
      usageDaily: Number.isFinite(Number(value.usageDaily)) ? Number(value.usageDaily) : undefined
    }
  } catch {
    return null
  }
}

function toView(manifest: BackupManifest): BackupView {
  const name = basename(manifest.path)
  const relativePath = `backups/${name}`
  return {
    ...manifest,
    // 对后台只暴露相对路径，避免泄露服务器目录结构
    path: relativePath,
    name,
    relativePath,
    dbFile: 'growup-accounts.db'
  }
}

/** 读最近一次备份清单；没有备份或清单损坏时返回 null */
export function readLatestBackup(dataDir: string): BackupView | null {
  const dir = backupsDirOf(dataDir)
  const latestPath = join(dir, 'latest.json')
  if (!existsSync(latestPath)) return null
  try {
    const manifest = parseManifest(readFileSync(latestPath, 'utf8'))
    return manifest ? toView(manifest) : null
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
      if (manifest) items.push(toView(manifest))
    } catch {
      // 单个清单损坏不影响其他备份展示
    }
  }
  return items
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_ITEMS)
}

/** 失败原因里不写 DATA_DIR 绝对路径；其余内容原样保留便于排查 */
export function sanitizeBackupError(message: string, dataDir: string): string {
  return message
    .split(resolve(dataDir)).join('<DATA_DIR>')
    .split(resolve(process.cwd())).join('<APP_DIR>')
}

function statusCandidates(dataDir: string): string[] {
  return [join(backupsDirOf(dataDir), 'latest-status.json'), join(resolve(dataDir), 'latest-backup-status.json')]
}

function parseStatus(text: string): BackupStatus | null {
  try {
    const value = JSON.parse(text) as Record<string, unknown>
    if (value.version !== 1) return null
    if (value.status !== 'success' && value.status !== 'failed') return null
    if (typeof value.at !== 'string') return null
    const durationMs = Number(value.durationMs)
    if (!Number.isFinite(durationMs)) return null
    return {
      version: 1,
      status: value.status,
      at: value.at,
      durationMs,
      error: typeof value.error === 'string' ? value.error : null,
      backupName: typeof value.backupName === 'string' ? value.backupName : null
    }
  } catch {
    return null
  }
}

/** 备份成功 / 失败都写状态；优先 backups/latest-status.json，目录不可写时退回 DATA_DIR */
export function writeBackupStatus(dataDir: string, status: BackupStatus): void {
  const payload = `${JSON.stringify(status, null, 2)}\n`
  for (const target of statusCandidates(dataDir)) {
    try {
      mkdirSync(dirname(target), { recursive: true })
      const temp = `${target}.tmp-${process.pid}`
      writeFileSync(temp, payload)
      renameSync(temp, target)
      return
    } catch {
      // 尝试下一个可写位置
    }
  }
}

/** 读最近一次备份执行状态（成功或失败）；多个位置都写时取时间最新的一份 */
export function readBackupStatus(dataDir: string): BackupStatus | null {
  let latest: BackupStatus | null = null
  for (const target of statusCandidates(dataDir)) {
    if (!existsSync(target)) continue
    try {
      const status = parseStatus(readFileSync(target, 'utf8'))
      if (status && (!latest || Date.parse(status.at) > Date.parse(latest.at))) latest = status
    } catch {
      // 单个状态文件损坏时继续尝试备用位置
    }
  }
  return latest
}
