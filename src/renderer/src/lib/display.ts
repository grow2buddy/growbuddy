import type { DisplayEntrySource, DisplaySettings } from '@shared/types'
import { isRestDay as isScheduledRestDay } from './schedule'

export function isRestDay(display: DisplaySettings, now = new Date()): boolean {
  return isScheduledRestDay(display.holidays, now)
}

/** 没有设置结束时间时的兜底：晚上 21:30 之后不再自动进看板 */
export const DEFAULT_DISPLAY_END = '21:30'

function minutesOf(text: string | undefined): number | null {
  if (!text) return null
  const [hour, minute] = text.split(':').map(Number)
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null
  return hour * 60 + minute
}

/**
 * 判断此刻是否应该自动进入成长看板。
 *
 * 只在「显示时段」内成立：工作日从 weekdayStart 起、到 weekdayEnd 止；
 * 周末/法定假日按 holidayAllDay 从 0 点算起，同样到 weekdayEnd 为止。
 * 结束时间可以不晚于起始时间（例如 18:00 → 07:00），这时按跨夜时段处理。
 */
export function shouldShowBoard(display: DisplaySettings, now = new Date()): boolean {
  if (!display.enabled) return false
  const start = minutesOf(display.weekdayStart)
  const end = minutesOf(display.weekdayEnd) ?? minutesOf(DEFAULT_DISPLAY_END)
  if (start === null || end === null) return false
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  // 时段是左闭右开；start === end 视为没设置有效时段，一律不进
  if (start === end) return false
  const inWindow =
    start < end ? nowMinutes >= start && nowMinutes < end : nowMinutes >= start || nowMinutes < end
  if (isRestDay(display, now)) {
    if (!display.holidayAllDay) return false
    // 周末/假期从 0 点起算，但仍到结束时间为止（跨夜时段按整段算）
    return start < end ? nowMinutes < end : inWindow
  }
  return inWindow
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

/** 自动进入看板的判定输入；窗口前台信息来自渲染层的 document */
export interface AutoBoardInput {
  display: DisplaySettings
  now: number
  /** 应用窗口是否可见（收起托盘 / 最小化时为 false） */
  windowVisible: boolean
  /** 应用窗口是否处于系统前台焦点 */
  windowFocused: boolean
  /** 本应用内最后一次用户操作时间 */
  lastActiveAt: number
  bootGuardUntil: number
  snoozeUntil: number
  /** 是否正在进行不应被打断的任务（游戏、专注计时） */
  activeTask: boolean
}

/**
 * 是否允许自动进入成长看板，返回进入来源；不允许时返回 null。
 *
 * 修复「在其他软件里操作时看板自己弹出来」的核心规则：
 * 自动展示只在「应用窗口已经显示、并且本应用就是当前前台窗口」时成立。
 * 用户切到其他软件后，本应用不再前台，到点/空闲都不会自动进入，
 * 更不会 show 窗口、置顶或 focus；需要看板时请用托盘「打开成长看板」主动打开。
 */
export function autoBoardEntrySource(input: AutoBoardInput): DisplayEntrySource | null {
  const { display, now } = input
  if (!display.enabled) return null
  if (now < input.bootGuardUntil || now < input.snoozeUntil) return null
  if (input.activeTask) return null
  if (!input.windowVisible) return null
  // 应用不在前台 = 用户正在用别的软件：一律不自动进入，避免抢焦点/改层级
  if (!input.windowFocused) return null

  const timeDue = shouldShowBoard(display, new Date(now))
  const appIdle = isIdleTimeout(input.lastActiveAt, now, display.idleMinutes)
  if (!timeDue && !appIdle) return null
  return timeDue ? 'schedule' : 'idle'
}
