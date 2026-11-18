import type { AssistantReminder } from '../types'

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  date.setDate(date.getDate() + n)
  return dateKey(date)
}

/** 周一为一周的开始 */
export function startOfWeekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return dateKey(date)
}

/** ISO 周标识：YYYY-Www */
export function weekKey(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  const day = date.getUTCDay() || 7
  date.setUTCDate(date.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return `${date.getUTCFullYear()}-W${pad2(week)}`
}

export function weekdayCN(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()]
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function nowMinutes(now: Date): number {
  return now.getHours() * 60 + now.getMinutes()
}

/** 当前时间是否落在 [time, time + graceMinutes] 窗口内 */
export function isTimeDue(now: Date, time: string, graceMinutes = 10): boolean {
  const target = timeToMinutes(time)
  const current = nowMinutes(now)
  return current >= target && current < target + graceMinutes
}

export function isReminderDue(reminder: AssistantReminder, now: Date): string | null {
  if (!reminder.enabled) return null
  if (reminder.weekdays && !reminder.weekdays.includes(now.getDay())) return null
  const date = dateKey(now)
  for (const time of reminder.times) {
    if (isTimeDue(now, time)) return `${reminder.id}|${date}|${time}`
  }
  return null
}

export function isDigestDue(now: Date, digestTime: string): boolean {
  return nowMinutes(now) >= timeToMinutes(digestTime)
}

/** 清理 7 天前的触发记录，避免 settings.reminderFires 无限增长 */
export function pruneFires(
  fires: Record<string, string>,
  now: Date = new Date(),
  days = 7
): Record<string, string> {
  const cutoff = now.getTime() - days * 24 * 60 * 60 * 1000
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(fires)) {
    if (Date.parse(value) > cutoff) result[key] = value
  }
  return result
}
