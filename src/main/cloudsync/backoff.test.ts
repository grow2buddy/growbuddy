import { describe, expect, it } from 'vitest'
import { nextBackoffBase, withJitter } from './backoff'

describe('云端重连退避', () => {
  it('按 2 倍递增，封顶 30 秒', () => {
    expect(nextBackoffBase(1_000)).toBe(2_000)
    expect(nextBackoffBase(8_000)).toBe(16_000)
    expect(nextBackoffBase(16_000)).toBe(30_000)
    expect(nextBackoffBase(30_000)).toBe(30_000)
  })

  it('异常输入回到初始值', () => {
    expect(nextBackoffBase(0)).toBe(1_000)
    expect(nextBackoffBase(Number.NaN)).toBe(1_000)
  })

  it('抖动限制在正负 20% 内', () => {
    expect(withJitter(10_000, { random: () => 0 })).toBe(8_000)
    expect(withJitter(10_000, { random: () => 1 })).toBe(12_000)
    expect(withJitter(10_000, { random: () => 0.5 })).toBe(10_000)
  })

  it('抖动后不会出现负数或小数', () => {
    const value = withJitter(1, { random: () => 0 })
    expect(value).toBeGreaterThanOrEqual(0)
    expect(Number.isInteger(value)).toBe(true)
  })
})
