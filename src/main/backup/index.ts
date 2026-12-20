import { app, dialog, ipcMain, shell } from 'electron'
import Database from 'better-sqlite3'
import { existsSync, promises as fs } from 'fs'
import type { Dirent } from 'fs'
import { isAbsolute, join, normalize, resolve, sep } from 'path'
import { COLLECTIONS } from '../../shared/db/schema'
import {
  appendIntentResult,
  appendRestoreIntent,
  appendRestoreRecord,
  getTxLog,
  type IntentHandle
} from '../txlog/service'
import type {
  BackupConfig,
  BackupHistoryEntry,
  BackupPhase,
  BackupRestoreResult,
  BackupRunResult,
  BackupState,
  BackupStatus
} from '../../shared/types'
import { backupDatabaseTo } from '../db'
import log from '../logger'
import {
  BACKUP_PREFIX,
  DEFAULT_BACKUP_CONFIG,
  EMPTY_BACKUP_STATUS,
  MANIFEST_FILE,
  clampKeep,
  formatStamp,
  isBackupFolderName,
  isTimeString,
  normalizeBackupConfig,
  selectExpiredBackups,
  shouldRunAuto,
  stampFromFolderName
} from './plan'
import { DEFAULT_BACKUP_SUBDIR, driveOf, listFixedVolumes, pickDefaultBackupDir } from './volume'
import { restoreFromBackup } from './restore'

const logger = log.scope('backup')

const CONFIG_FILE = 'backup-config.json'
const STATUS_FILE = 'backup-status.json'
const CHECK_INTERVAL_MS = 60_000
/** 启动后稍等一分钟再补跑当天错过的备份，避开开机高峰 */
const STARTUP_DELAY_MS = 60_000

const MEDIA_LABELS: Record<string, string> = {
  works: '作品照片',
  'child-photos': '孩子照片',
  recordings: '录屏'
}

export interface BackupDeps {
  userDataDir: string
  appVersion: string
  worksDir: string
  childPhotosDir: string
  recordingsDir: string
  /** 用 SQLite 在线备份 API 生成一致性快照；返回 false 表示数据库未就绪 */
  snapshotDatabase: (dest: string) => Promise<boolean>
  /** 恢复前停库并等文件句柄释放 */
  closeDatabase: () => Promise<void>
  /** 恢复完成后重启应用，让新数据生效 */
  relaunch: () => void
  notify: (state: BackupState) => void
}

let deps: BackupDeps | null = null
let config: BackupConfig = { ...DEFAULT_BACKUP_CONFIG }
let status: BackupStatus = { ...EMPTY_BACKUP_STATUS }
let running = false
let phase: BackupPhase = 'idle'
let phaseMessage = ''
let timer: NodeJS.Timeout | null = null
let startupTimer: NodeJS.Timeout | null = null

function readState(): BackupState {
  return {
    config: { ...config },
    status: { ...status },
    running,
    phase,
    message: phaseMessage
  }
}

function emit(): void {
  deps?.notify(readState())
}

function setPhase(next: BackupPhase, message: string): void {
  phase = next
  phaseMessage = message
  emit()
}

function samePath(a: string, b: string): boolean {
  return normalize(resolve(a)).toLowerCase() === normalize(resolve(b)).toLowerCase()
}

/** child 是否位于 parent 内（同盘符、忽略大小写与末尾分隔符） */
function isInside(child: string, parent: string): boolean {
  const c = normalize(resolve(child)).toLowerCase().replace(/[\\/]+$/, '')
  const p = normalize(resolve(parent)).toLowerCase().replace(/[\\/]+$/, '')
  if (!c || !p) return false
  if (c === p) return true
  return samePath(c, p) || c.startsWith(`${p}${sep}`)
}

async function readJson(file: string): Promise<unknown> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8')) as unknown
  } catch {
    return null
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8')
  await fs.rename(tmp, file)
}

function normalizeStatus(raw: unknown): BackupStatus {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Partial<BackupStatus>
  return {
    lastAt: typeof source.lastAt === 'string' ? source.lastAt : null,
    lastAutoAt: typeof source.lastAutoAt === 'string' ? source.lastAutoAt : null,
    lastMode:
      source.lastMode === 'auto' || source.lastMode === 'manual' ? source.lastMode : null,
    lastResult: source.lastResult === 'ok' || source.lastResult === 'fail' ? source.lastResult : null,
    lastMessage: typeof source.lastMessage === 'string' ? source.lastMessage.slice(0, 500) : '',
    lastPath: typeof source.lastPath === 'string' ? source.lastPath : '',
    lastBytes: Number.isFinite(Number(source.lastBytes)) ? Math.max(0, Number(source.lastBytes)) : 0
  }
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  const text = value >= 10 || unit === 0 ? Math.round(value).toString() : value.toFixed(1)
  return `${text} ${units[unit]}`
}

/** 统计目录体积与文件数（只读元信息，不读内容） */
async function measure(dir: string): Promise<{ bytes: number; files: number }> {
  let bytes = 0
  let files = 0
  let entries: Dirent[]
  try {
    entries = await fs.readdir(dir, { recursive: true, withFileTypes: true })
  } catch {
    return { bytes: 0, files: 0 }
  }
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const parent =
      (entry as unknown as { parentPath?: string }).parentPath ??
      (entry as unknown as { path?: string }).path ??
      dir
    try {
      const stat = await fs.stat(join(parent, entry.name))
      bytes += stat.size
      files += 1
    } catch {
      // 统计不到的文件忽略，不影响备份结果
    }
  }
  return { bytes, files }
}

/** 递归复制媒体目录；正在录制、被占用的单个文件跳过而不让整次备份失败 */
async function copyTree(source: string, dest: string): Promise<{ copied: number; skipped: number }> {
  let copied = 0
  let skipped = 0
  try {
    await fs.mkdir(dest, { recursive: true })
    const entries = await fs.readdir(source, { withFileTypes: true })
    for (const entry of entries) {
      const from = join(source, entry.name)
      const to = join(dest, entry.name)
      if (entry.isDirectory()) {
        const nested = await copyTree(from, to)
        copied += nested.copied
        skipped += nested.skipped
        continue
      }
      if (!entry.isFile()) continue
      try {
        await fs.copyFile(from, to)
        copied += 1
      } catch (error) {
        skipped += 1
        logger.warn('[backup] 跳过无法读取的媒体文件', from, error)
      }
    }
  } catch (error) {
    logger.warn('[backup] 读取媒体目录失败', source, error)
  }
  return { copied, skipped }
}

function mediaSources(active: BackupDeps): Array<[string, string]> {
  return [
    ['works', active.worksDir],
    ['child-photos', active.childPhotosDir],
    ['recordings', active.recordingsDir]
  ]
}

/** 只清理本应用生成（带 manifest）且超出保留份数的目录 */
async function prune(root: string): Promise<number> {
  let entries: Dirent[]
  try {
    entries = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return 0
  }
  const backups = entries
    .filter((entry) => entry.isDirectory() && isBackupFolderName(entry.name))
    .map((entry) => entry.name)
    .filter((name) => existsSync(join(root, name, MANIFEST_FILE)))
  const expired = selectExpiredBackups(backups, config.keep)
  let removed = 0
  for (const name of expired) {
    try {
      await fs.rm(join(root, name), { recursive: true, force: true })
      removed += 1
    } catch (error) {
      logger.warn('[backup] 清理旧备份失败', name, error)
    }
  }
  return removed
}

async function persistConfig(): Promise<void> {
  if (!deps) return
  await writeJson(join(deps.userDataDir, CONFIG_FILE), config)
}

async function persistStatus(): Promise<void> {
  if (!deps) return
  await writeJson(join(deps.userDataDir, STATUS_FILE), status)
}

async function runBackup(mode: 'auto' | 'manual'): Promise<BackupRunResult> {
  if (!deps) return { ok: false, message: '备份服务尚未初始化' }
  if (running) return { ok: false, message: '正在备份，请稍后再试' }
  if (!config.dir) return { ok: false, message: '请先选择备份目录' }
  if (mode === 'auto' && !config.enabled) return { ok: false, message: '自动备份未开启' }

  const root = resolve(config.dir)
  if (isInside(root, deps.userDataDir)) {
    return { ok: false, message: '备份目录不能放在应用数据目录里' }
  }

  const active = deps
  const startedAt = new Date()
  const folder = join(root, `${BACKUP_PREFIX}${formatStamp(startedAt)}`)
  running = true
  setPhase('database', '正在备份数据库…')

  try {
    await fs.mkdir(folder, { recursive: true })
    const snapshot = await active.snapshotDatabase(join(folder, 'growup.db'))
    if (!snapshot) throw new Error('数据库还没有就绪')

    const folders: string[] = []
    let skipped = 0
    if (config.includeMedia) {
      for (const [name, source] of mediaSources(active)) {
        if (!existsSync(source)) continue
        setPhase('media', `正在拷贝${MEDIA_LABELS[name] ?? name}…`)
        const result = await copyTree(source, join(folder, name))
        skipped += result.skipped
        folders.push(name)
      }
    }

    setPhase('cleanup', '正在整理并清理旧备份…')
    const { bytes, files } = await measure(folder)
    const manifest = {
      app: 'GrowBuddy',
      version: active.appVersion,
      createdAt: startedAt.toISOString(),
      mode,
      includeMedia: config.includeMedia,
      database: 'growup.db',
      folders,
      files,
      bytes,
      skipped
    }
    await fs.writeFile(
      join(folder, MANIFEST_FILE),
      `${JSON.stringify(manifest, null, 2)}\n`,
      'utf8'
    )

    const pruned = await prune(root)
    if (pruned > 0) logger.info(`[backup] 已清理 ${pruned} 份旧备份`)

    const parts = ['数据库', ...folders.map((name) => MEDIA_LABELS[name] ?? name)]
    const message = [
      `已备份${parts.join('、')}，共 ${formatBytes(bytes)}`,
      skipped > 0 ? `跳过 ${skipped} 个正在写入的文件` : ''
    ]
      .filter(Boolean)
      .join('；')

    const finishedAt = new Date().toISOString()
    status = {
      ...status,
      lastAt: finishedAt,
      // 手动备份也算当天已备一份，避免到点后再跑一次自动备份
      lastAutoAt: finishedAt,
      lastMode: mode,
      lastResult: 'ok',
      lastMessage: message,
      lastPath: folder,
      lastBytes: bytes
    }
    await persistStatus()
    running = false
    setPhase('done', message)
    logger.info('[backup] 备份完成', folder, formatBytes(bytes))
    return { ok: true, path: folder, message }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error('[backup] 备份失败', error)
    await fs.rm(folder, { recursive: true, force: true }).catch(() => undefined)
    status = {
      ...status,
      lastAt: new Date().toISOString(),
      lastMode: mode,
      lastResult: 'fail',
      lastMessage: `备份失败：${message}`,
      lastPath: '',
      lastBytes: 0
    }
    await persistStatus().catch(() => undefined)
    running = false
    setPhase('failed', message)
    return { ok: false, message }
  }
}

/**
 * 读取备份目录里已有的备份清单，按时间倒序返回。
 * 目录不存在或不可读时返回空数组（设置页展示「还没有备份」），不抛错。
 */
async function listHistory(): Promise<BackupHistoryEntry[]> {
  if (!deps || !config.dir) return []
  const root = resolve(config.dir)
  let dirs: Dirent[]
  try {
    dirs = await fs.readdir(root, { withFileTypes: true })
  } catch {
    return []
  }

  const entries: BackupHistoryEntry[] = []
  for (const dir of dirs) {
    if (!dir.isDirectory() || !isBackupFolderName(dir.name)) continue
    const path = join(root, dir.name)
    const raw = await readJson(join(path, MANIFEST_FILE))
    const manifest = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const createdAt =
      typeof manifest.createdAt === 'string' && manifest.createdAt
        ? manifest.createdAt
        : (stampFromFolderName(dir.name) ?? '')
    if (!createdAt) continue
    entries.push({
      name: dir.name,
      path,
      createdAt,
      mode: manifest.mode === 'manual' ? 'manual' : 'auto',
      bytes: Number(manifest.bytes) || 0,
      files: Number(manifest.files) || 0,
      includeMedia: manifest.includeMedia === true
    })
  }

  return entries.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

/**
 * 从指定备份恢复。恢复会替换本机数据库，所以：
 * - 正在备份时直接拒绝，避免两个流程抢同一份库文件；
 * - 只允许恢复当前备份目录里的备份（restore.ts 里再做一次路径校验）；
 * - 一旦停过库（无论成败）都必须重启应用，否则内存里已经没有数据库了。
 */
async function restoreEntry(target: unknown): Promise<BackupRestoreResult> {
  if (!deps) return { ok: false, message: '备份服务尚未初始化' }
  if (running) return { ok: false, message: '正在备份，请稍后再试' }
  const path = typeof target === 'string' ? target.trim() : ''
  if (!path) return { ok: false, message: '请先选择要恢复的备份' }
  if (!config.dir) return { ok: false, message: '还没有备份目录，无法恢复' }

  const active = deps
  let intent: IntentHandle | null = null
  if (getTxLog()) {
    try {
      intent = await appendRestoreIntent('backup')
    } catch {
      return { ok: false, message: '事务日志 intent 写入失败，已取消恢复' }
    }
  }
  setPhase('restore', '正在恢复备份…')
  const restoreCount = countRestoredRows(join(path, 'growup.db'))
  const result = await restoreFromBackup({
    folder: path,
    root: config.dir,
    userDataDir: active.userDataDir,
    mediaDirs: mediaSources(active).map(([name, dir]) => ({ name, dir })),
    snapshotCurrent: active.snapshotDatabase,
    closeDatabase: active.closeDatabase
  })

  if (result.ok) logger.info('[backup] 恢复完成', path, result.message)
  else logger.warn('[backup] 恢复失败', path, result.message)

  if (result.ok) {
    await appendRestoreRecord({ source: 'backup', count: restoreCount, backupFolder: path })
    if (intent) await appendIntentResult(intent, 'ok', restoreCount)
  } else if (intent) {
    await appendIntentResult(intent, 'failed', 0, result.message)
  }

  setPhase(result.ok ? 'done' : 'failed', result.message)
  if (result.closedDatabase) {
    // 数据库已经换过（或已经关掉）：不重启就没法继续用，重启后走正常的启动流程
    active.relaunch()
  }
  return result
}

/** 恢复后统计业务表总行数，写进 restore 批量记录（只读打开已替换的库） */
function countRestoredRows(file: string): number {
  try {
    const db = new Database(file, { readonly: true })
    try {
      let total = 0
      for (const { spec } of COLLECTIONS) {
        const row = db.prepare(`SELECT COUNT(*) AS "count" FROM "${spec.name}"`).get() as
          | { count?: number }
          | undefined
        total += Number(row?.count ?? 0)
      }
      return total
    } finally {
      db.close()
    }
  } catch (error) {
    logger.warn('[backup] 统计恢复行数失败', error)
    return 0
  }
}

async function maybeRunAuto(startup = false): Promise<void> {
  if (running || !config.enabled || !config.dir) return
  if (!shouldRunAuto(config, status, new Date(), { startup })) return
  logger.info(startup ? '[backup] 距上次成功备份超过 24 小时，启动后补跑自动备份' : '[backup] 到达每日备份时间，开始自动备份')
  const result = await runBackup('auto')
  if (!result.ok) logger.warn('[backup] 自动备份失败', result.message)
}

async function updateConfig(patch: unknown): Promise<BackupState> {
  if (!deps) throw new Error('备份服务尚未初始化')
  const source = (patch && typeof patch === 'object' ? patch : {}) as Partial<BackupConfig>
  const next: BackupConfig = { ...config }

  if (typeof source.enabled === 'boolean') next.enabled = source.enabled
  if (typeof source.dir === 'string') {
    const dir = source.dir.trim()
    if (dir) {
      if (!isAbsolute(dir)) throw new Error('备份目录必须是绝对路径')
      if (isInside(dir, deps.userDataDir)) throw new Error('备份目录不能放在应用数据目录里')
    }
    next.dir = dir
  }
  if (source.time !== undefined) {
    if (!isTimeString(source.time)) throw new Error('备份时间格式应为 HH:mm')
    next.time = source.time
  }
  if (typeof source.includeMedia === 'boolean') next.includeMedia = source.includeMedia
  if (source.keep !== undefined) next.keep = clampKeep(source.keep)

  config = next
  await persistConfig()
  logger.info('[backup] 配置已更新', config)
  emit()
  if (!config.dir) void applyDefaultDir()
  if (!running) void maybeRunAuto()
  return readState()
}

async function pickBackupDir(): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    title: '选择自动备份目录',
    buttonLabel: '用这个文件夹',
    defaultPath: config.dir || undefined,
    properties: ['openDirectory', 'createDirectory', 'promptToCreate']
  })
  if (result.canceled || !result.filePaths[0]) return null
  const picked = result.filePaths[0]
  if (deps && isInside(picked, deps.userDataDir)) {
    throw new Error('备份目录不能选在应用数据目录里')
  }
  return picked
}

async function openBackupFolder(target?: string): Promise<boolean> {
  const path = (target ?? '').trim() || status.lastPath || config.dir
  if (!path) return false
  const error = await shell.openPath(path)
  if (error) logger.warn('[backup] 打开备份目录失败', error)
  return !error
}

function startScheduler(): void {
  stopScheduler()
  timer = setInterval(() => {
    void maybeRunAuto()
  }, CHECK_INTERVAL_MS)
  startupTimer = setTimeout(() => {
    void maybeRunAuto(true)
  }, STARTUP_DELAY_MS)
}

function stopScheduler(): void {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (startupTimer) {
    clearTimeout(startupTimer)
    startupTimer = null
  }
}

/**
 * 还没配过备份目录时挑一个默认位置：优先非系统盘、也不是应用安装盘的固定磁盘。
 * 解析磁盘要起一次 PowerShell，所以只在需要时异步跑，不挡住启动流程；
 * 挑不出来（比如整机只有一块盘且写不进去）就保持空目录，让用户手动选。
 */
async function applyDefaultDir(): Promise<void> {
  if (!deps || config.dir) return
  const active = deps
  try {
    const volumes = await listFixedVolumes()
    const picked = await pickDefaultBackupDir({
      volumes,
      systemDrive: process.env.SystemDrive,
      installDrive: driveOf(process.execPath),
      fallbackRoot: join(app.getPath('documents'), DEFAULT_BACKUP_SUBDIR)
    })
    if (!picked || config.dir) return
    if (isInside(picked, active.userDataDir)) {
      logger.warn('[backup] 默认目录落在应用数据目录内，已放弃', picked)
      return
    }
    config.dir = picked
    await persistConfig()
    logger.info('[backup] 已选用默认备份目录', picked)
    emit()
    if (!running) void maybeRunAuto()
  } catch (error) {
    logger.warn('[backup] 解析默认备份目录失败，保留手动选择', error)
  }
}

export async function initBackup(input: BackupDeps): Promise<void> {
  deps = input
  config = normalizeBackupConfig(await readJson(join(input.userDataDir, CONFIG_FILE)))
  status = normalizeStatus(await readJson(join(input.userDataDir, STATUS_FILE)))

  // 旧配置如果指向应用数据目录，直接清空，避免把自己的备份再备份一遍
  if (config.dir && isInside(config.dir, input.userDataDir)) {
    logger.warn('[backup] 备份目录位于应用数据目录内，已清空', config.dir)
    config.dir = ''
    await persistConfig()
  }

  logger.info('[backup] 已初始化', {
    enabled: config.enabled,
    dir: config.dir,
    time: config.time,
    keep: config.keep,
    includeMedia: config.includeMedia
  })
  emit()
  startScheduler()
  // 没有可用配置时补一个默认目录（非系统盘、非安装盘优先）
  if (!config.dir) void applyDefaultDir()
}

export function shutdownBackup(): void {
  stopScheduler()
}

export function registerBackupIpc(): void {
  ipcMain.handle('backup:get-state', () => readState())
  ipcMain.handle('backup:history', () => listHistory())
  ipcMain.handle('backup:update-config', (_event, patch: unknown) => updateConfig(patch))
  ipcMain.handle('backup:pick-dir', () => pickBackupDir())
  ipcMain.handle('backup:run', () => runBackup('manual'))
  ipcMain.handle('backup:restore', (_event, target: unknown) => restoreEntry(target))
  ipcMain.handle('backup:open-folder', (_event, target?: unknown) =>
    openBackupFolder(typeof target === 'string' ? target : undefined)
  )
}
