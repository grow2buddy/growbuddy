import type { DisplaySettings } from '@shared/types'
import { dateKey } from './date'

export function isRestDay(display: DisplaySettings, now = new Date()): boolean {
  const day = now.getDay()
  return day === 0 || day === 6 || display.holidays.includes(dateKey(now))
}

/** 判断此刻是否应该自动进入成长看板 */
export function shouldShowBoard(display: DisplaySettings, now = new Date()): boolean {
  if (!display.enabled) return false
  if (isRestDay(display, now)) return display.holidayAllDay
  const [hour, minute] = display.weekdayStart.split(':').map(Number)
  if (Number.isNaN(hour) || Number.isNaN(minute)) return false
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  return nowMinutes >= hour * 60 + minute
}

export function clockText(now: Date): string {
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}
