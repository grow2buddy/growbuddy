import type { BackupHistoryEntry } from './types'

/**
 * 备份的纯展示逻辑：主进程读目录、渲染层画格子都用这一份，
 * 避免「设置页算出来的天数」和「调度用的日期键」各写一套。
 */

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 本地日期键 YYYY-MM-DD */
export function localDateKey(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

/** 从备份目录名还原创建时间（manifest.json 缺失时兜底）：GrowBuddy-Backup-20261130-210509 */
export function stampFromFolderName(name: string): string | null {
  const matched = /^GrowBuddy-Backup-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/.exec(name)
  if (!matched) return null
  const [, year, month, day, hour, minute, second] = matched
  return `${year}-${month}-${day}T${hour}:${minute}:${second}`
}

export interface BackupDaySummary {
  /** 本地日期键 YYYY-MM-DD */
  date: string
  /** 当天有几份备份 */
  count: number
  /** 当天备份体积合计 */
  bytes: number
}

/**
 * 最近 days 天（含今天）的备份概况，按日期正序。
 * 设置页拿它画每天的格子：有备份的显示体积，没有的显示「没有」。
 */
export function summarizeRecentDays(
  entries: BackupHistoryEntry[],
  days = 7,
  now: Date = new Date()
): BackupDaySummary[] {
  const span = Math.max(1, Math.min(31, Math.round(days)))
  const buckets = new Map<string, BackupDaySummary>()
  const summaries: BackupDaySummary[] = []
  for (let offset = span - 1; offset >= 0; offset -= 1) {
    const key = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset))
    const bucket: BackupDaySummary = { date: key, count: 0, bytes: 0 }
    buckets.set(key, bucket)
    summaries.push(bucket)
  }
  for (const entry of entries) {
    const created = new Date(entry.createdAt)
    if (Number.isNaN(created.getTime())) continue
    const bucket = buckets.get(localDateKey(created))
    if (!bucket) continue
    bucket.count += 1
    bucket.bytes += Number.isFinite(entry.bytes) ? entry.bytes : 0
  }
  return summaries
}
