import type { BackupConfig, BackupStatus } from '../../shared/types'
import { localDateKey } from '../../shared/backup'

export { localDateKey, stampFromFolderName, summarizeRecentDays } from '../../shared/backup'
export type { BackupDaySummary } from '../../shared/backup'

/** 备份目录命名前缀，清理旧备份时只认这个前缀 + manifest.json */
export const BACKUP_PREFIX = 'GrowBuddy-Backup-'
export const MANIFEST_FILE = 'manifest.json'
/** 自动备份失败后等待一小时再重试 */
export const RETRY_COOLDOWN_MS = 60 * 60 * 1000
/** 距上次成功备份超过这个间隔，启动或上次失败后补一次，不必等到当天设定时间 */
export const OVERDUE_BACKUP_MS = 24 * 60 * 60 * 1000

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  // 默认就开着：位置会自动落到非系统盘（见 volume.ts），家里电脑坏了才捞得回来
  enabled: true,
  dir: '',
  time: '22:00',
  includeMedia: true,
  keep: 7
}

export const EMPTY_BACKUP_STATUS: BackupStatus = {
  lastAt: null,
  lastAutoAt: null,
  lastMode: null,
  lastResult: null,
  lastMessage: '',
  lastPath: '',
  lastBytes: 0
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 备份目录后缀：本地时间 YYYYMMDD-HHmmss，按名字排序即是时间顺序 */
export function formatStamp(date: Date): string {
  return [
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`,
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`
  ].join('-')
}

export function isTimeString(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
}

export function clampKeep(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return DEFAULT_BACKUP_CONFIG.keep
  return Math.min(30, Math.max(1, Math.round(num)))
}

/** 读取旧配置文件时补齐缺省值，避免手改坏文件后备份直接失效 */
export function normalizeBackupConfig(input: unknown): BackupConfig {
  const source = (input && typeof input === 'object' ? input : {}) as Partial<BackupConfig>
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : DEFAULT_BACKUP_CONFIG.enabled,
    dir: typeof source.dir === 'string' ? source.dir.trim() : DEFAULT_BACKUP_CONFIG.dir,
    time: isTimeString(source.time) ? source.time : DEFAULT_BACKUP_CONFIG.time,
    includeMedia:
      typeof source.includeMedia === 'boolean'
        ? source.includeMedia
        : DEFAULT_BACKUP_CONFIG.includeMedia,
    keep: clampKeep(source.keep)
  }
}

/** 上次成功备份的时间（手动备份成功同样算数），没有成功记录时返回 null */
function lastSuccessAt(status: BackupStatus): Date | null {
  const raw = status.lastAutoAt ?? (status.lastResult === 'ok' ? status.lastAt : null)
  if (!raw) return null
  const date = new Date(raw)
  return Number.isNaN(date.getTime()) ? null : date
}

/**
 * 是否应该跑一次自动备份。
 * - 平时：当天到了设定时间、且当天还没有成功备份过；
 * - 启动时（startup=true）：距上次成功备份超过 24 小时，就直接补一次，避免 22:00 前关机导致整天漏备；
 * - 上次失败后：即使没到设定时间，只要距上次成功超过 24 小时，冷却一小时后继续重试。
 */
export function shouldRunAuto(
  config: BackupConfig,
  status: BackupStatus,
  now: Date,
  options: { startup?: boolean } = {}
): boolean {
  if (!config.enabled || !config.dir) return false
  // 失败后冷却一小时再重试，避免目录不可用时每分钟刷一次失败
  if (status.lastResult === 'fail' && status.lastAt) {
    const lastFail = new Date(status.lastAt)
    if (!Number.isNaN(lastFail.getTime()) && now.getTime() - lastFail.getTime() < RETRY_COOLDOWN_MS) {
      return false
    }
  }

  const lastSuccess = lastSuccessAt(status)
  const overdue =
    lastSuccess !== null && now.getTime() - lastSuccess.getTime() >= OVERDUE_BACKUP_MS
  if (overdue && (options.startup || status.lastResult === 'fail')) return true

  if (lastSuccess !== null && localDateKey(lastSuccess) === localDateKey(now)) return false

  const [hour, minute] = config.time.split(':').map(Number)
  return now.getHours() * 60 + now.getMinutes() >= hour * 60 + minute
}

/** 按名字倒序保留最近 keep 份，返回需要删除的目录名；keep 为 0 时保留全部 */
export function selectExpiredBackups(names: string[], keep: number): string[] {
  if (keep <= 0) return []
  const sorted = [...names].sort().reverse()
  return sorted.slice(keep)
}

/** 备份目录名是否像本应用生成的备份（时间戳格式校验） */
export function isBackupFolderName(name: string): boolean {
  if (!name.startsWith(BACKUP_PREFIX)) return false
  return /^GrowBuddy-Backup-\d{8}-\d{6}$/.test(name)
}

