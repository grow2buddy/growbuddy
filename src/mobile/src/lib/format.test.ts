import { describe, expect, it } from 'vitest'
import { dayLabel, todayKey } from './format'

describe('dayLabel', () => {
  it('日期键正常渲染 月/日', () => {
    expect(dayLabel('2025-03-08')).toBe('3月8日')
  })

  it('兼容带时间的 ISO 串（复习到期日），不出现 NaN', () => {
    expect(dayLabel('2025-12-15T08:00:00.000Z').includes('NaN')).toBe(false)
    expect(dayLabel('2025-12-15T08:00:00.000Z')).toBe('12月15日')
  })

  it('今天 / 昨天走快捷文案', () => {
    const today = new Date()
    expect(dayLabel(todayKey(today))).toBe('今天')
    const y = new Date()
    y.setDate(y.getDate() - 1)
    expect(dayLabel(todayKey(y))).toBe('昨天')
  })
})
