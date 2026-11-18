import { describe, expect, it } from 'vitest'
import type { Settings } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import { shouldShowBoard } from './display'
import {
  BUILT_IN_HOLIDAYS_2026,
  BUILT_IN_WORKDAYS_2026,
  childActivityRestriction,
  isRestDay
} from './schedule'

function makeSettings(weekdayStart = '18:00', holidays: string[] = []): Settings {
  return {
    ...DEFAULT_SETTINGS,
    checkin: { enabled: true, weekdayStart },
    display: { ...DEFAULT_SETTINGS.display, holidays }
  }
}

describe('2026 年法定节假日与调休', () => {
  it('完整内置 33 天假期和 6 个调休上班日，且不重复', () => {
    expect(BUILT_IN_HOLIDAYS_2026).toHaveLength(33)
    expect(new Set(BUILT_IN_HOLIDAYS_2026).size).toBe(33)
    expect(BUILT_IN_WORKDAYS_2026).toHaveLength(6)
    expect(new Set(BUILT_IN_WORKDAYS_2026).size).toBe(6)
    expect(BUILT_IN_HOLIDAYS_2026).toContain('2026-02-15')
    expect(BUILT_IN_HOLIDAYS_2026).toContain('2026-02-23')
    expect(BUILT_IN_HOLIDAYS_2026).toContain('2026-10-07')
    expect(BUILT_IN_WORKDAYS_2026).toEqual([
      '2026-01-04',
      '2026-02-14',
      '2026-02-28',
      '2026-05-09',
      '2026-09-20',
      '2026-10-10'
    ])
  })

  it('法定节假日全天开放', () => {
    const settings = makeSettings()
    expect(childActivityRestriction(settings, new Date(2026, 9, 1, 8, 0))).toBeNull()
  })

  it('周末全天开放', () => {
    const settings = makeSettings()
    expect(childActivityRestriction(settings, new Date(2026, 10, 15, 8, 0))).toBeNull()
  })

  it('调休上班日即使遇到周六也执行工作日时段', () => {
    const settings = makeSettings()
    expect(childActivityRestriction(settings, new Date(2026, 9, 10, 17, 59))).toContain('18:00')
    expect(childActivityRestriction(settings, new Date(2026, 9, 10, 18, 0))).toBeNull()
  })

  it('家长添加的额外假期可覆盖调休上班日', () => {
    const settings = makeSettings('18:00', ['2026-10-10'])
    expect(isRestDay(settings.display.holidays, new Date(2026, 9, 10, 8, 0))).toBe(true)
    expect(childActivityRestriction(settings, new Date(2026, 9, 10, 8, 0))).toBeNull()
  })
})

describe('孩子端打卡时段', () => {
  it('普通工作日默认 18:00 前限制、18:00 起开放', () => {
    const settings = makeSettings()
    expect(childActivityRestriction(settings, new Date(2026, 10, 17, 17, 59))).toBe(
      '工作日 18:00 后才能打卡、提交作品和刷史诗哦'
    )
    expect(childActivityRestriction(settings, new Date(2026, 10, 17, 18, 0))).toBeNull()
  })

  it('支持家长修改开放时间', () => {
    const settings = makeSettings('19:30')
    expect(childActivityRestriction(settings, new Date(2026, 10, 17, 19, 29))).toContain('19:30')
    expect(childActivityRestriction(settings, new Date(2026, 10, 17, 19, 30))).toBeNull()
  })

  it('支持家长关闭时段限制', () => {
    const settings = makeSettings()
    settings.checkin.enabled = false
    expect(childActivityRestriction(settings, new Date(2026, 10, 17, 8, 0))).toBeNull()
  })
})

describe('成长看板共用日历', () => {
  it('法定节假日全天显示，调休周六按工作日时间显示', () => {
    const display = {
      ...DEFAULT_SETTINGS.display,
      enabled: true,
      holidayAllDay: true,
      weekdayStart: '16:30'
    }
    expect(shouldShowBoard(display, new Date(2026, 9, 1, 8, 0))).toBe(true)
    expect(shouldShowBoard(display, new Date(2026, 9, 10, 8, 0))).toBe(false)
    expect(shouldShowBoard(display, new Date(2026, 9, 10, 16, 30))).toBe(true)
  })
})
