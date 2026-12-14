import { describe, expect, it } from 'vitest'
import { endOfMonth, startOfMonth, startOfWeek } from './date'

describe('共享日期工具的月份边界', () => {
  it('兼容 YYYY-MM 与 YYYY-MM-DD，并处理闰年', () => {
    expect(endOfMonth('2026-02')).toBe('2026-02-28')
    expect(endOfMonth('2026-02-10')).toBe('2026-02-28')
    expect(endOfMonth('2028-02')).toBe('2028-02-29')
    expect(endOfMonth('2026-04')).toBe('2026-04-30')
    expect(endOfMonth('2026-12')).toBe('2026-12-31')
  })

  it('月初与跨年周计算一致', () => {
    expect(startOfMonth('2026-12-31')).toBe('2026-12-01')
    expect(startOfWeek('2025-12-31')).toBe('2025-12-29')
    expect(startOfWeek('2026-01-01')).toBe('2025-12-29')
  })
})
