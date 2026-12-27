import { describe, expect, it } from 'vitest'
import type { Activity, AppData, Checkin, MedalAdjustment } from '@shared/types'
import { createSeedData } from './seed'
import { activityRequiredOn, settleRequiredPenalties } from './penalties'

const CHILD_ID = 'child_1'
const ACTIVITY_ID = 'act_read'
const TODAY = '2026-11-17'

function makeActivity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: ACTIVITY_ID,
    name: '读绘本',
    emoji: '📖',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 7,
    required: true,
    requiredDays: 'everyday',
    penalty: 1,
    requiredSince: '2026-11-15',
    ...overrides
  }
}

function makeCheckin(date: string, overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: `chk_${date}`,
    childId: CHILD_ID,
    activityId: ACTIVITY_ID,
    date,
    at: `${date}T09:00:00.000Z`,
    by: 'child',
    ...overrides
  }
}

function makePenalty(date: string, amount = -1, id = `adjust_${date}`): MedalAdjustment {
  return {
    id,
    childId: CHILD_ID,
    amount,
    reason: '必打卡「读绘本」未完成，自动扣减',
    at: `${date}T23:59:00.000Z`,
    by: 'system',
    activityId: ACTIVITY_ID,
    date,
    kind: 'penalty'
  }
}

function makeRefund(penalty: MedalAdjustment): MedalAdjustment {
  return {
    id: `refund_${penalty.id}`,
    childId: CHILD_ID,
    amount: Math.abs(penalty.amount),
    reason: '补记「读绘本」，退回扣减',
    at: `${penalty.date}T23:59:00.000Z`,
    by: 'system',
    activityId: ACTIVITY_ID,
    date: penalty.date,
    kind: 'refund',
    refundOf: penalty.id
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  const base = createSeedData()
  return {
    ...base,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-11-01T12:00:00.000Z' }],
    activities: [makeActivity()],
    checkins: [],
    awards: [],
    medalAdjustments: [],
    ...overrides
  }
}

describe('activityRequiredOn', () => {
  it('每天模式不区分上学日与假期', () => {
    const activity = makeActivity({ requiredDays: 'everyday' })
    expect(activityRequiredOn(activity, [], '2026-11-14')).toBe(true)
    expect(activityRequiredOn(activity, [], '2026-11-16')).toBe(true)
  })

  it('仅上学日排除周末，仅假期只算周末/节假日', () => {
    const school = makeActivity({ requiredDays: 'school' })
    const holiday = makeActivity({ requiredDays: 'holiday' })
    expect(activityRequiredOn(school, [], '2026-11-14')).toBe(false)
    expect(activityRequiredOn(school, [], '2026-11-16')).toBe(true)
    expect(activityRequiredOn(holiday, [], '2026-11-14')).toBe(true)
    expect(activityRequiredOn(holiday, [], '2026-11-16')).toBe(false)
  })

  it('自定义假期也参与判断', () => {
    const school = makeActivity({ requiredDays: 'school' })
    expect(activityRequiredOn(school, ['2026-11-16'], '2026-11-16')).toBe(false)
  })
})

describe('settleRequiredPenalties', () => {
  it('结算到昨天并跳过今天，重复执行不重复扣减', () => {
    const first = settleRequiredPenalties(makeData(), TODAY)
    expect(first.penalties.map((item) => item.date)).toEqual(['2026-11-15', '2026-11-16'])
    expect(first.penalties.every((item) => item.amount === -1)).toBe(true)
    expect(first.penalties.every((item) => item.by === 'system')).toBe(true)

    const second = settleRequiredPenalties(first.data, TODAY)
    expect(second.penalties).toHaveLength(0)
    expect(second.data).toBe(first.data)
    expect(second.data.medalAdjustments).toHaveLength(2)
  })

  it('不追溯 requiredSince 之前的日期', () => {
    const result = settleRequiredPenalties(
      makeData({ activities: [makeActivity({ requiredSince: '2026-11-16' })] }),
      TODAY
    )
    expect(result.penalties.map((item) => item.date)).toEqual(['2026-11-16'])
  })

  it('当天不结算', () => {
    const result = settleRequiredPenalties(
      makeData({ activities: [makeActivity({ requiredSince: TODAY })] }),
      TODAY
    )
    expect(result.penalties).toHaveLength(0)
  })

  it('已打卡的日期不扣减', () => {
    const result = settleRequiredPenalties(
      makeData({ checkins: [makeCheckin('2026-11-15')] }),
      TODAY
    )
    expect(result.penalties.map((item) => item.date)).toEqual(['2026-11-16'])
  })

  it('允许扣成负数', () => {
    const result = settleRequiredPenalties(
      makeData({ activities: [makeActivity({ penalty: 5 })] }),
      TODAY
    )
    expect(result.penalties.reduce((sum, item) => sum + item.amount, 0)).toBe(-10)
  })

  it('补记后生成退回记录，金额等于原扣减', () => {
    const penalty = makePenalty('2026-11-15', -3)
    const result = settleRequiredPenalties(
      makeData({
        medalAdjustments: [penalty],
        checkins: [makeCheckin('2026-11-15')]
      }),
      TODAY
    )
    expect(result.refunds).toHaveLength(1)
    expect(result.refunds[0]).toMatchObject({
      amount: 3,
      kind: 'refund',
      refundOf: penalty.id,
      date: '2026-11-15',
      by: 'system'
    })
  })

  it('撤销补记后移除退回记录，重新变为扣减', () => {
    const penalty = makePenalty('2026-11-15', -1)
    const result = settleRequiredPenalties(
      makeData({
        activities: [makeActivity({ requiredSince: '2026-11-15' })],
        medalAdjustments: [penalty, makeRefund(penalty)],
        checkins: []
      }),
      TODAY
    )
    expect(result.removedRefunds).toBe(1)
    expect(result.data.medalAdjustments.some((item) => item.kind === 'refund')).toBe(false)
    expect(result.data.medalAdjustments.some((item) => item.kind === 'penalty')).toBe(true)
  })

  it('归档项目不再产生新的扣减', () => {
    const result = settleRequiredPenalties(
      makeData({ activities: [makeActivity({ archived: true })] }),
      TODAY
    )
    expect(result.penalties).toHaveLength(0)
  })

  it('按必打卡日类型跳过不需要打卡的日期', () => {
    const result = settleRequiredPenalties(
      makeData({ activities: [makeActivity({ requiredDays: 'school' })] }),
      TODAY
    )
    expect(result.penalties.map((item) => item.date)).toEqual(['2026-11-16'])
  })

  it('豁免日（外出 / 生病）不生成漏打扣减', () => {
    const result = settleRequiredPenalties(
      makeData({
        dayExemptions: [
          {
            id: 'exempt_1',
            childId: CHILD_ID,
            startDate: '2026-11-15',
            endDate: '2026-11-15',
            kind: 'trip',
            scope: 'all',
            createdBy: 'parent',
            createdAt: '2026-11-15T08:00:00.000Z',
            backfill: true
          }
        ]
      }),
      TODAY
    )
    expect(result.penalties.map((item) => item.date)).toEqual(['2026-11-16'])
  })

  it('单项豁免只放过对应项目，其他必打卡照常扣减', () => {
    const other: Activity = makeActivity({ id: 'act_brush', name: '刷牙' })
    const result = settleRequiredPenalties(
      makeData({
        activities: [makeActivity(), other],
        dayExemptions: [
          {
            id: 'exempt_1',
            childId: CHILD_ID,
            startDate: '2026-11-15',
            endDate: '2026-11-16',
            kind: 'trip',
            scope: `activity:${ACTIVITY_ID}`,
            createdBy: 'parent',
            createdAt: '2026-11-15T08:00:00.000Z'
          }
        ]
      }),
      TODAY
    )
    expect(result.penalties.filter((item) => item.activityId === ACTIVITY_ID)).toHaveLength(0)
    expect(result.penalties.filter((item) => item.activityId === 'act_brush').map((item) => item.date)).toEqual([
      '2026-11-15',
      '2026-11-16'
    ])
  })
})
