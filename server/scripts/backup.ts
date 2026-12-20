/**
 * 备份账号库与背诵录音：
 *   npm run backup                      # 备份 DATA_DIR（默认 ./data）
 *   npm run backup -- --out /backup     # 指定输出目录
 *   npm run backup -- --keep 14         # 只保留最近 14 份（0 表示全部保留）
 *
 * 数据库用 SQLite `VACUUM INTO` 生成一致性快照（不复制 -wal / -shm），
 * recordings/ 原样复制。结束后写 manifest.json 与 latest.json，
 * 管理后台只读展示最近一次备份；恢复仍走 CLI 且要求先停服，后台不做下载 / 恢复。
 */
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import Database from 'better-sqlite3'
import type { BackupManifest, BackupStatus } from '../src/backup/manifest.js'
import { sanitizeBackupError, writeBackupStatus } from '../src/backup/manifest.js'

const BACKUP_PREFIX = 'growbuddy-backup-'
const DEFAULT_KEEP = 7

export interface BackupOptions {
  /** 数据目录，内含 growup-accounts.db 与 recordings/ */
  dataDir: string
  /** 账号库路径，默认 <dataDir>/growup-accounts.db；仅测试 / 自定义部署使用 */
  dbPath?: string
  /** 备份输出目录，默认 <dataDir>/backups */
  outDir?: string
  /** 保留最近几份，默认 7；0 表示不清理 */
  keep?: number
  now?: () => Date
}

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function timestamp(date: Date): string {
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(
    date.getUTCHours()
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`
}

function directorySize(path: string): { bytes: number; files: number } {
  if (!existsSync(path)) return { bytes: 0, files: 0 }
  let bytes = 0
  let files = 0
  for (const entry of readdirSync(path, { withFileTypes: true })) {
    const child = join(path, entry.name)
    if (entry.isDirectory()) {
      const nested = directorySize(child)
      bytes += nested.bytes
      files += nested.files
    } else if (entry.isFile()) {
      bytes += statSync(child).size
      files += 1
    }
  }
  return { bytes, files }
}

/** 快照里的云资源用量行数：确认 usage_events / usage_daily 也进了备份 */
function countUsageRows(snapshotPath: string): { usageEvents?: number; usageDaily?: number } {
  try {
    const db = new Database(snapshotPath, { readonly: true })
    try {
      const count = (table: string): number | undefined => {
        try {
          return (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n
        } catch {
          // 老库还没升级到 v1.21 时没有这两张表
          return undefined
        }
      }
      return { usageEvents: count('usage_events'), usageDaily: count('usage_daily') }
    } finally {
      db.close()
    }
  } catch {
    return {}
  }
}

function pruneOldBackups(outDir: string, keep: number): number {
  if (!Number.isFinite(keep) || keep <= 0) return 0
  const dirs = readdirSync(outDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(BACKUP_PREFIX))
    .map((entry) => entry.name)
    .sort()
    .reverse()
  let removed = 0
  for (const name of dirs.slice(Math.floor(keep))) {
    rmSync(join(outDir, name), { recursive: true, force: true })
    removed += 1
  }
  return removed
}

/** 原子目录锁：同秒并发时后到者等待，超时给出明确提示，避免「output file already exists」 */
async function acquireLock(outDir: string, waitMs = 30_000): Promise<() => void> {
  mkdirSync(outDir, { recursive: true })
  const lockDir = join(outDir, '.backup.lock')
  const deadline = Date.now() + waitMs
  for (;;) {
    try {
      mkdirSync(lockDir, { recursive: false })
      return () => rmSync(lockDir, { recursive: true, force: true })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
      if (Date.now() >= deadline) throw new Error('已有备份任务正在执行，请稍后重试')
      await delay(200)
    }
  }
}

function statusOf(status: 'success' | 'failed', at: Date, durationMs: number, error: string | null, backupName: string | null): BackupStatus {
  return {
    version: 1,
    status,
    at: at.toISOString(),
    durationMs,
    error,
    backupName
  }
}

export async function createBackup(options: BackupOptions): Promise<BackupManifest> {
  const dataDir = resolve(options.dataDir)
  const dbPath = resolve(options.dbPath ?? join(dataDir, 'growup-accounts.db'))
  const outDir = resolve(options.outDir ?? join(dataDir, 'backups'))
  const startedAt = Date.now()
  let release: (() => void) | null = null

  try {
    release = await acquireLock(outDir)
    if (!existsSync(dbPath)) {
      throw new Error(`找不到账号库（${basename(dbPath)}）`)
    }

    const createdAt = options.now?.() ?? new Date()
    const baseName = `${BACKUP_PREFIX}${timestamp(createdAt)}`
    let name = baseName
    let suffix = 1
    while (existsSync(join(outDir, name))) {
      name = `${baseName}-${suffix}`
      suffix += 1
    }
    const dir = join(outDir, name)
    mkdirSync(dir, { recursive: true })

    const dbBackup = join(dir, 'growup-accounts.db')
    const db = new Database(dbPath)
    try {
      db.pragma('busy_timeout = 5000')
      db.prepare('VACUUM INTO ?').run(dbBackup)
    } finally {
      db.close()
    }

    const recordingsSource = join(dataDir, 'recordings')
    const recordingsTarget = join(dir, 'recordings')
    if (existsSync(recordingsSource)) {
      cpSync(recordingsSource, recordingsTarget, { recursive: true })
    }
    const recordings = directorySize(recordingsTarget)
    const dbBytes = statSync(dbBackup).size

    const manifest: BackupManifest = {
      version: 1,
      createdAt: createdAt.toISOString(),
      path: dir,
      totalBytes: dbBytes + recordings.bytes,
      dbBytes,
      recordingsBytes: recordings.bytes,
      recordingsFiles: recordings.files,
      ...countUsageRows(dbBackup)
    }
    writeFileSync(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    writeFileSync(join(outDir, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
    pruneOldBackups(outDir, options.keep ?? DEFAULT_KEEP)
    writeBackupStatus(dataDir, statusOf('success', createdAt, Date.now() - startedAt, null, name))
    return manifest
  } catch (error) {
    const message = sanitizeBackupError(error instanceof Error ? error.message : String(error), dataDir)
    writeBackupStatus(dataDir, statusOf('failed', new Date(), Date.now() - startedAt, message, null))
    throw new Error(message)
  } finally {
    release?.()
  }
}

function argValue(args: string[], name: string): string | undefined {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}

async function main(): Promise<void> {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) {
    console.log('用法：tsx scripts/backup.ts [--data-dir ./data] [--db <账号库>] [--out <备份目录>] [--keep 7]')
    return
  }
  const dataDir = argValue(args, '--data-dir') ?? process.env.DATA_DIR ?? './data'
  const dbPath = argValue(args, '--db')
  const outDir = argValue(args, '--out')
  const keepText = argValue(args, '--keep')
  const keep = keepText === undefined ? DEFAULT_KEEP : Math.max(0, Math.floor(Number(keepText)) || 0)
  const manifest = await createBackup({ dataDir, dbPath, outDir, keep })
  console.log(
    JSON.stringify(
      {
        ok: true,
        path: manifest.path,
        createdAt: manifest.createdAt,
        totalBytes: manifest.totalBytes,
        dbBytes: manifest.dbBytes,
        recordingsBytes: manifest.recordingsBytes,
        recordingsFiles: manifest.recordingsFiles,
        keep
      },
      null,
      2
    )
  )
}

const entry = process.argv[1] ? pathToFileURL(process.argv[1]).href : ''
if (entry && import.meta.url === entry) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exit(1)
  })
}
