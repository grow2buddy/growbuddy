/**
 * 共享日历：法定节假日与休息日判定。
 * 电脑端、手机、平板共用同一份，避免「工作日/节假日」限制在三端算出不同结果。
 */

import { addDays, dateKey, parseKey } from './date'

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

/**
 * 指定日期是否为休息日（周末 + 法定假日 - 调休上班日）。
 * 自定义假期优先；调休上班日即使遇到周末也按工作日处理。
 */
export function isRestDayKey(extraHolidays: readonly string[] | undefined, key: string): boolean {
  const extra = extraHolidays ?? []
  if (extra.includes(key) || HOLIDAYS_2026.has(key)) return true
  if (WORKDAYS_2026.has(key)) return false
  const day = parseKey(key).getDay()
  return day === 0 || day === 6
}

/** 指定时刻是否为休息日 */
export function isRestDay(extraHolidays: readonly string[] | undefined, now = new Date()): boolean {
  return isRestDayKey(extraHolidays, dateKey(now))
}
