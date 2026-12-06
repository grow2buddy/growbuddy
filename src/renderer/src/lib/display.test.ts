import { describe, expect, it } from 'vitest'
import { isIdleTimeout, hasActiveTask } from './display'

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
