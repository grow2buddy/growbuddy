import { describe, expect, it } from 'vitest'
import type { Activity } from '@shared/types'
import { activityRequiredToday, orderActivities } from './activityOrder'

function activity(over: Partial<Activity> = {}): Activity {
  return {
    id: 'a1',
    name: '阅读',
    emoji: '📖',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 5,
    ...over
  }
}

describe('activityRequiredToday', () => {
  it('未开启必打卡的项目不标记', () => {
    expect(activityRequiredToday(activity(), [], '2026-12-14')).toBe(false)
  })

  it('必打卡从生效日起算，未来生效当天不标记', () => {
    expect(
      activityRequiredToday(activity({ required: true, requiredSince: '2026-12-14' }), [], '2026-12-14')
    ).toBe(true)
    expect(
      activityRequiredToday(activity({ required: true, requiredSince: '2026-12-15' }), [], '2026-12-14')
    ).toBe(false)
  })

  it('everyday 模式每天都是必打卡', () => {
    expect(
      activityRequiredToday(activity({ required: true, requiredDays: 'everyday' }), [], '2026-12-19')
    ).toBe(true)
  })

  it('school 模式周末不标记，调休上班日仍标记', () => {
    const weekday = activity({ required: true, requiredDays: 'school' })
    expect(activityRequiredToday(weekday, [], '2026-12-19')).toBe(false)
    expect(activityRequiredToday(weekday, [], '2026-10-10')).toBe(true)
  })

  it('holiday 模式只在休息日标记，自定义假期优先', () => {
    const holiday = activity({ required: true, requiredDays: 'holiday' })
    expect(activityRequiredToday(holiday, [], '2026-12-19')).toBe(true)
    expect(activityRequiredToday(holiday, [], '2026-12-14')).toBe(false)
    expect(activityRequiredToday(holiday, ['2026-12-16'], '2026-12-16')).toBe(true)
  })
})

describe('orderActivities', () => {
  it('未打卡保持原顺序，已打卡沉到后面', () => {
    const list = [
      activity({ id: 'a', name: 'A' }),
      activity({ id: 'b', name: 'B' }),
      activity({ id: 'c', name: 'C' }),
      activity({ id: 'd', name: 'D' })
    ]
    const ordered = orderActivities(list, new Set(['a', 'c']))
    expect(ordered.map((item) => item.id)).toEqual(['b', 'd', 'a', 'c'])
  })

  it('全部完成时保持原顺序，不额外打乱', () => {
    const list = [activity({ id: 'a' }), activity({ id: 'b' }), activity({ id: 'c' })]
    expect(orderActivities(list, new Set(['a', 'b', 'c'])).map((item) => item.id)).toEqual([
      'a',
      'b',
      'c'
    ])
  })

  it('不修改传入数组', () => {
    const list = [activity({ id: 'a' }), activity({ id: 'b' })]
    orderActivities(list, new Set(['a']))
    expect(list.map((item) => item.id)).toEqual(['a', 'b'])
  })
})
