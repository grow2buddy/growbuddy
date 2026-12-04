import { describe, expect, it } from 'vitest'
import type { AppData, Checkin } from '@shared/types'
import {
  applyStreakRepair,
  DEFAULT_STREAK_REPAIR,
  planStreakRepair,
  resolveStreakRepairSettings,
  STREAK_REPAIR_ACTIVITY_ID,
  streakDateKeys,
  streakRepairSummary
} from './streakRepair'

const CHILD = 'c1'
const TODAY = '2026-12-04'

function makeData(checkins: Checkin[]): AppData {
  return { checkins, medalAdjustments: [] } as unknown as AppData
}

function checkin(date: string, childId = CHILD, extra: Partial<Checkin> = {}): Checkin {
  return {
    id: `chk-${date}-${Math.random().toString(36).slice(2, 6)}`,
    childId,
    activityId: 'act_read',
    date,
    at: `${date}T10:00:00.000Z`,
    by: 'child',
    ...extra
  }
}

describe('planStreakRepair', () => {
  it('连续没断时不给补签入口', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-12-01'), checkin('2026-12-02'), checkin('2026-12-03'), checkin(TODAY)]),
      CHILD,
      TODAY
    )
    expect(plan).toBeNull()
  })

  it('只缺一天时补一天就能接上', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-12-01'), checkin('2026-12-02'), checkin(TODAY)]),
      CHILD,
      TODAY
    )
    expect(plan).toEqual({
      dates: ['2026-12-03'],
      totalMedals: 3,
      currentDays: 1,
      previousDays: 2,
      restoredStreak: 4,
      checkedToday: true
    })
  })

  it('今天还没打卡也能算出补签后的连续天数', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-11-30'), checkin('2026-12-01'), checkin('2026-12-03')]),
      CHILD,
      TODAY
    )
    expect(plan?.dates).toEqual(['2026-12-02'])
    expect(plan?.restoredStreak).toBe(4)
    expect(plan?.checkedToday).toBe(false)
    expect(streakRepairSummary(plan!)).toContain('今天再打个卡就回到 5 天')
  })

  it('今天和昨天都没打卡时，从昨天往前补也能接回上一段', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-12-01'), checkin('2026-12-02')]),
      CHILD,
      TODAY
    )
    expect(plan?.dates).toEqual(['2026-12-03'])
    expect(plan?.currentDays).toBe(0)
    expect(plan?.previousDays).toBe(2)
    expect(plan?.restoredStreak).toBe(3)
  })

  it('连续缺三天在上限内可以一次补齐', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-11-29'), checkin('2026-11-30'), checkin(TODAY)]),
      CHILD,
      TODAY,
      { enabled: true, medals: 2, maxDays: 3 }
    )
    expect(plan?.dates).toEqual(['2026-12-01', '2026-12-02', '2026-12-03'])
    expect(plan?.totalMedals).toBe(6)
    expect(plan?.previousDays).toBe(2)
    expect(plan?.restoredStreak).toBe(6)
  })

  it('缺口超过上限就不让补', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-11-29'), checkin(TODAY)]),
      CHILD,
      TODAY,
      { enabled: true, medals: 3, maxDays: 3 }
    )
    expect(plan).toBeNull()
  })

  it('缺口伸出最近 7 天窗口也放弃', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-11-24'), checkin('2026-12-03')]),
      CHILD,
      TODAY,
      { enabled: true, medals: 3, maxDays: 7 }
    )
    expect(plan).toBeNull()
  })

  it('断点前面没有连续段时不建议补签', () => {
    const plan = planStreakRepair(makeData([checkin(TODAY)]), CHILD, TODAY)
    expect(plan).toBeNull()
  })

  it('已经补过的日期算作有打卡，不会重复收费', () => {
    const plan = planStreakRepair(
      makeData([
        checkin('2026-12-02'),
        checkin('2026-12-03', CHILD, { repair: true, activityId: STREAK_REPAIR_ACTIVITY_ID }),
        checkin(TODAY)
      ]),
      CHILD,
      TODAY
    )
    expect(plan).toBeNull()
  })

  it('别的孩子打卡不能填这个孩子的缺口', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-12-02'), checkin(TODAY), checkin('2026-12-03', 'c2')]),
      CHILD,
      TODAY
    )
    expect(plan?.dates).toEqual(['2026-12-03'])
  })

  it('家长关闭补签后直接返回 null', () => {
    const plan = planStreakRepair(
      makeData([checkin('2026-12-01'), checkin('2026-12-02'), checkin(TODAY)]),
      CHILD,
      TODAY,
      { enabled: false, medals: 3, maxDays: 3 }
    )
    expect(plan).toBeNull()
  })
})

describe('applyStreakRepair', () => {
  it('把补签写成带标记的打卡并扣掉勋章', () => {
    const data = makeData([checkin('2026-12-01'), checkin('2026-12-02'), checkin(TODAY)])
    const plan = planStreakRepair(data, CHILD, TODAY)!
    const repaired = applyStreakRepair(data, CHILD, plan, TODAY)

    expect(repaired.checkins).toHaveLength(4)
    const record = repaired.checkins.at(-1)!
    expect(record).toMatchObject({
      childId: CHILD,
      activityId: STREAK_REPAIR_ACTIVITY_ID,
      date: '2026-12-03',
      repair: true,
      note: '勋章补签'
    })
    const adjustment = repaired.medalAdjustments.at(-1)!
    expect(adjustment.amount).toBe(-3)
    expect(adjustment.by).toBe('child')
    expect(adjustment.date).toBe(TODAY)
    expect(adjustment.reason).toContain('12月3日')
  })
})

describe('resolveStreakRepairSettings', () => {
  it('旧数据没有配置时给默认值', () => {
    expect(resolveStreakRepairSettings(undefined)).toEqual(DEFAULT_STREAK_REPAIR)
  })

  it('非法数字会被夹在合理范围内', () => {
    expect(
      resolveStreakRepairSettings({ repair: { enabled: false, medals: 99, maxDays: 0 } })
    ).toEqual({ enabled: false, medals: 20, maxDays: 1 })
  })
})

describe('streakDateKeys', () => {
  it('真实打卡和补签都算作连续日期，且只取本孩子', () => {
    const keys = streakDateKeys(
      makeData([
        checkin('2026-12-01'),
        checkin('2026-12-02', CHILD, { repair: true }),
        checkin('2026-12-03', 'c2')
      ]),
      CHILD
    )
    expect([...keys].sort()).toEqual(['2026-12-01', '2026-12-02'])
  })
})
