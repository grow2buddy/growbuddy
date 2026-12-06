import type { DisplaySettings } from '@shared/types'
import { isRestDay as isScheduledRestDay } from './schedule'

export function isRestDay(display: DisplaySettings, now = new Date()): boolean {
  return isScheduledRestDay(display.holidays, now)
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

/** 是否达到“长时间无操作”进入看板的空闲阈值；idleMinutes<=0 表示关闭 */
export function isIdleTimeout(lastActiveAt: number, now: number, idleMinutes: number): boolean {
  if (!Number.isFinite(lastActiveAt) || !Number.isFinite(now)) return false
  if (!idleMinutes || idleMinutes <= 0) return false
  return now - lastActiveAt >= idleMinutes * 60_000
}

/** 进行中、不应被成长看板打断的任务 */
export interface ActiveTaskFlags {
  /** 内置游戏对局是否打开 */
  gameOpen: boolean
  /** 仍在倒计时的专注计时数量 */
  runningTimerCount: number
}

export function hasActiveTask(flags: ActiveTaskFlags): boolean {
  return flags.gameOpen || flags.runningTimerCount > 0
}
