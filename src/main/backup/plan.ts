import type { BackupConfig, BackupStatus } from '../../shared/types'

/** 备份目录命名前缀，清理旧备份时只认这个前缀 + manifest.json */
export const BACKUP_PREFIX = 'GrowBuddy-Backup-'
export const MANIFEST_FILE = 'manifest.json'
/** 自动备份失败后等待一小时再重试 */
export const RETRY_COOLDOWN_MS = 60 * 60 * 1000

export const DEFAULT_BACKUP_CONFIG: BackupConfig = {
  enabled: false,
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

/** 本地日期键 YYYY-MM-DD */
export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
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

/** 当天到了设定时间、且当天还没有跑过自动备份时返回 true */
export function shouldRunAuto(
  config: BackupConfig,
  status: BackupStatus,
  now: Date
): boolean {
  if (!config.enabled || !config.dir) return false
  if (status.lastAutoAt) {
    const last = new Date(status.lastAutoAt)
    if (!Number.isNaN(last.getTime()) && localDateKey(last) === localDateKey(now)) return false
  }
  // 失败后冷却一小时再重试，避免目录不可用时每分钟刷一次失败
  if (status.lastResult === 'fail' && status.lastAt) {
    const lastFail = new Date(status.lastAt)
    if (!Number.isNaN(lastFail.getTime()) && now.getTime() - lastFail.getTime() < RETRY_COOLDOWN_MS) {
      return false
    }
  }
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
