/** 日志文件命名与保留策略：纯函数，主进程与 e2e 共用，不依赖 electron */

/** 日志保留天数，超过的按天文件在启动和定时清理时删除 */
export const LOG_RETENTION_DAYS = 30

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 日志按天分文件：main-2026-11-30.log */
export function dailyLogFileName(date: Date): string {
  return `main-${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}.log`
}

/** 当天超过体积上限后由 electron-log 归档的旧文件：main-2026-11-30.old.log */
const DAILY_LOG_PATTERN = /^main-(\d{4})-(\d{2})-(\d{2})(?:\.old)?\.log$/i

/** 从文件名解析日志所属日期；不是按天文件（如老版本的 main.log）返回 null */
export function parseDailyLogDate(name: string): Date | null {
  const match = DAILY_LOG_PATTERN.exec(name)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, month, day)
  // 2026-02-31 这类非法日期会被 Date 滚动到其它月份，回读校验后按非法处理
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) {
    return null
  }
  return date
}

/**
 * 是否应该删除某个日志文件：
 * 按天文件按文件名里的日期判断；老版本遗留文件按修改时间判断。
 */
export function shouldDeleteLog(
  name: string,
  mtimeMs: number,
  now: Date,
  keepDays = LOG_RETENTION_DAYS
): boolean {
  const date = parseDailyLogDate(name)
  const stamp = date ? date.getTime() : mtimeMs
  if (!Number.isFinite(stamp)) return false
  const cutoff = new Date(now.getTime())
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - keepDays)
  return stamp < cutoff.getTime()
}
