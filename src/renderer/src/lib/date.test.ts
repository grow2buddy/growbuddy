import { describe, expect, it } from 'vitest'
import { endOfMonth, endOfWeek, startOfMonth, startOfWeek } from './date'

describe('月份边界', () => {
  it('月份键和日期键都能取到当月最后一天', () => {
    expect(endOfMonth('2026-02')).toBe('2026-02-28')
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28')
    expect(endOfMonth('2028-02')).toBe('2028-02-29')
    expect(endOfMonth('2026-04')).toBe('2026-04-30')
    expect(endOfMonth('2026-12')).toBe('2026-12-31')
    expect(endOfMonth('2027-01-31')).toBe('2027-01-31')
  })

  it('月份键和日期键都能取到当月第一天', () => {
    expect(startOfMonth('2026-02')).toBe('2026-02-01')
    expect(startOfMonth('2026-02-10')).toBe('2026-02-01')
    expect(startOfMonth('2026-12-31')).toBe('2026-12-01')
  })
})

describe('周边界', () => {
  it('跨年日期仍归到同一个周一', () => {
    expect(startOfWeek('2025-12-31')).toBe('2025-12-29')
    expect(startOfWeek('2026-01-01')).toBe('2025-12-29')
    expect(startOfWeek('2026-01-04')).toBe('2025-12-29')
    expect(startOfWeek('2026-01-05')).toBe('2026-01-05')
    expect(endOfWeek('2025-12-31')).toBe('2026-01-04')
  })
})
