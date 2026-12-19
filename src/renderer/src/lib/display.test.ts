import { describe, expect, it } from 'vitest'
import type { DisplaySettings } from '@shared/types'
import {
  autoBoardEntrySource,
  isIdleTimeout,
  hasActiveTask,
  type AutoBoardInput
} from './display'

describe('isIdleTimeout', () => {
  const base = 1_000_000

  it('未到空闲阈值不触发', () => {
    expect(isIdleTimeout(base, base + 4 * 60_000, 5)).toBe(false)
  })

  it('达到空闲阈值触发', () => {
    expect(isIdleTimeout(base, base + 5 * 60_000, 5)).toBe(true)
  })

  it('idleMinutes 为 0 或负数表示关闭，永不触发', () => {
    expect(isIdleTimeout(base, base + 24 * 60 * 60_000, 0)).toBe(false)
    expect(isIdleTimeout(base, base + 24 * 60 * 60_000, -2)).toBe(false)
  })

  it('非法时间戳不触发', () => {
    expect(isIdleTimeout(Number.NaN, base, 5)).toBe(false)
    expect(isIdleTimeout(base, Number.NaN, 5)).toBe(false)
  })
})

describe('hasActiveTask', () => {
  it('游戏对局打开视为主动任务', () => {
    expect(hasActiveTask({ gameOpen: true, runningTimerCount: 0 })).toBe(true)
  })

  it('有进行中的专注计时视为主动任务', () => {
    expect(hasActiveTask({ gameOpen: false, runningTimerCount: 2 })).toBe(true)
  })

  it('无主动任务时返回 false', () => {
    expect(hasActiveTask({ gameOpen: false, runningTimerCount: 0 })).toBe(false)
  })
})

/** 工作日 16:30 之后（2026-12-16 周三 17:00，本地时区） */
const AFTER_START = new Date(2026, 11, 16, 17, 0, 0).getTime()
/** 同一工作日 16:30 之前 */
const BEFORE_START = new Date(2026, 11, 16, 10, 0, 0).getTime()

const display: DisplaySettings = {
  enabled: true,
  weekdayStart: '16:30',
  holidayAllDay: true,
  holidays: [],
  idleMinutes: 0,
  carouselSeconds: 20,
  exitHoldSeconds: 3
}

function boardInput(patch: Partial<AutoBoardInput> = {}): AutoBoardInput {
  return {
    display,
    now: AFTER_START,
    windowVisible: true,
    windowFocused: true,
    lastActiveAt: AFTER_START - 60_000,
    bootGuardUntil: 0,
    snoozeUntil: 0,
    activeTask: false,
    ...patch
  }
}

describe('autoBoardEntrySource：自动进入看板的窗口守卫', () => {
  it('其他应用在前台时，即使已到展示时间也不自动进入', () => {
    expect(
      autoBoardEntrySource(boardInput({ windowVisible: true, windowFocused: false }))
    ).toBeNull()
  })

  it('其他应用在前台且应用内已经很长时间无操作，也不自动进入', () => {
    expect(
      autoBoardEntrySource(
        boardInput({
          display: { ...display, idleMinutes: 5 },
          windowVisible: true,
          windowFocused: false,
          lastActiveAt: AFTER_START - 60 * 60_000
        })
      )
    ).toBeNull()
  })

  it('窗口已收起到托盘时，即使到点也不自动进入', () => {
    expect(
      autoBoardEntrySource(boardInput({ windowVisible: false, windowFocused: false }))
    ).toBeNull()
  })

  it('应用在前台且到点：按到点来源进入', () => {
    expect(autoBoardEntrySource(boardInput({ windowFocused: true }))).toBe('schedule')
  })

  it('应用在前台且未到点，但应用内空闲达到阈值：按空闲来源进入', () => {
    expect(
      autoBoardEntrySource(
        boardInput({
          display: { ...display, idleMinutes: 5 },
          now: BEFORE_START,
          lastActiveAt: BEFORE_START - 10 * 60_000
        })
      )
    ).toBe('idle')
  })

  it('应用在前台但窗口被判定为不可见（最小化）时，不自动进入', () => {
    expect(
      autoBoardEntrySource(boardInput({ windowVisible: false, windowFocused: true }))
    ).toBeNull()
  })

  it('启动静默期内不进入', () => {
    expect(autoBoardEntrySource(boardInput({ bootGuardUntil: AFTER_START + 1 }))).toBeNull()
  })

  it('退出看板后的 30 分钟冷却期内不进入', () => {
    expect(autoBoardEntrySource(boardInput({ snoozeUntil: AFTER_START + 1 }))).toBeNull()
  })

  it('游戏或专注计时进行中不进入', () => {
    expect(autoBoardEntrySource(boardInput({ activeTask: true }))).toBeNull()
  })

  it('展示设置关闭时不进入', () => {
    expect(autoBoardEntrySource(boardInput({ display: { ...display, enabled: false } }))).toBeNull()
  })

  it('未到点且空闲阈值为 0（关闭）时不进入', () => {
    expect(autoBoardEntrySource(boardInput({ now: BEFORE_START }))).toBeNull()
  })
})
