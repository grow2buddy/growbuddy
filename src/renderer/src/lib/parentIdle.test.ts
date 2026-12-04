import { describe, expect, it } from 'vitest'
import { parentIdleExitMs, shouldExitParentMode } from './parentIdle'

describe('parentIdleExitMs', () => {
  it('把分钟数换算成毫秒', () => {
    expect(parentIdleExitMs(10)).toBe(600_000)
    expect(parentIdleExitMs(1)).toBe(60_000)
  })

  it('0、负数与非法值都表示关闭', () => {
    expect(parentIdleExitMs(0)).toBe(0)
    expect(parentIdleExitMs(-3)).toBe(0)
    expect(parentIdleExitMs(Number.NaN)).toBe(0)
    expect(parentIdleExitMs(null)).toBe(0)
    expect(parentIdleExitMs(undefined)).toBe(0)
  })

  it('小于 1 分钟按 1 分钟算，超过上限按上限算', () => {
    expect(parentIdleExitMs(0.4)).toBe(60_000)
    expect(parentIdleExitMs(1.6)).toBe(120_000)
    expect(parentIdleExitMs(240)).toBe(120 * 60_000)
  })
})

describe('shouldExitParentMode', () => {
  const base = 1_000_000

  it('没到时间不动', () => {
    expect(shouldExitParentMode(base, base + 9 * 60_000, 10)).toBe(false)
  })

  it('刚好到时间就退出', () => {
    expect(shouldExitParentMode(base, base + 10 * 60_000, 10)).toBe(true)
  })

  it('关闭时永不自动退出', () => {
    expect(shouldExitParentMode(base, base + 24 * 60 * 60_000, 0)).toBe(false)
  })

  it('中间有操作会重新计时', () => {
    const lastActiveAt = base + 8 * 60_000
    expect(shouldExitParentMode(lastActiveAt, base + 15 * 60_000, 10)).toBe(false)
  })
})
