import type { Settings } from '@shared/types'
import { addDays, dateKey } from './date'

function expandRange(start: string, end: string): string[] {
  const dates: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) dates.push(day)
  return dates
}

// 国务院办公厅《2026年部分节假日安排的通知》（国办发明电〔2025〕7号）
// https://www.gov.cn/zhengce/zhengceku/202511/content_7047091.htm
export const BUILT_IN_HOLIDAYS_2026 = [
  ...expandRange('2026-01-01', '2026-01-03'),
  ...expandRange('2026-02-15', '2026-02-23'),
  ...expandRange('2026-04-04', '2026-04-06'),
  ...expandRange('2026-05-01', '2026-05-05'),
  ...expandRange('2026-06-19', '2026-06-21'),
  ...expandRange('2026-09-25', '2026-09-27'),
  ...expandRange('2026-10-01', '2026-10-07')
]

export const BUILT_IN_WORKDAYS_2026 = [
  '2026-01-04',
  '2026-02-14',
  '2026-02-28',
  '2026-05-09',
  '2026-09-20',
  '2026-10-10'
]

const HOLIDAYS_2026 = new Set(BUILT_IN_HOLIDAYS_2026)
const WORKDAYS_2026 = new Set(BUILT_IN_WORKDAYS_2026)

/** 自定义假期优先；调休上班日即使遇到周末也按工作日处理。 */
export function isRestDay(extraHolidays: readonly string[], now = new Date()): boolean {
  const key = dateKey(now)
  if (extraHolidays.includes(key) || HOLIDAYS_2026.has(key)) return true
  if (WORKDAYS_2026.has(key)) return false
  const day = now.getDay()
  return day === 0 || day === 6
}

/** 返回孩子端成长操作的限制提示；null 表示当前允许。 */
export function childActivityRestriction(
  settings: Pick<Settings, 'checkin' | 'display'>,
  now = new Date()
): string | null {
  const { checkin } = settings
  if (!checkin.enabled || isRestDay(settings.display.holidays, now)) return null
  const matched = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(checkin.weekdayStart)
  if (!matched) return null
  const start = Number(matched[1]) * 60 + Number(matched[2])
  const current = now.getHours() * 60 + now.getMinutes()
  return current < start ? `工作日 ${checkin.weekdayStart} 后才能打卡、提交作品和刷史诗哦` : null
}
