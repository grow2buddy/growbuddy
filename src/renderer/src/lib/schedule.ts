import type { Settings } from '@shared/types'
import { BUILT_IN_HOLIDAYS_2026, BUILT_IN_WORKDAYS_2026, isRestDayKey } from '@shared/calendar'
import { dateKey } from './date'

export { BUILT_IN_HOLIDAYS_2026, BUILT_IN_WORKDAYS_2026 }

/** 自定义假期优先；调休上班日即使遇到周末也按工作日处理。 */
export function isRestDay(extraHolidays: readonly string[], now = new Date()): boolean {
  return isRestDayKey(extraHolidays, dateKey(now))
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
