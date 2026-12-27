import { describe, expect, it } from 'vitest'
import type { Activity, AppData, DayExemption, MedalAdjustment } from './types'
import {
  EXEMPT_BACKFILL_DAYS,
  EXEMPT_MAX_SPAN,
  EXEMPT_MONTHLY_QUOTA,
  activeExemptionOn,
  exemptionCovers,
  exemptionExemptsActivity,
  exemptionKidText,
  exemptionRangeLabel,
  exemptionScopeLabel,
  expandExemptionDates,
  isDayNeutral,
  isExemptOn,
  makeDayExemption,
  monthExemptDays,
  neutralDateSet,
  reverseExemptPenalties,
  validateExemption
} from './exemptions'

const CHILD_ID = 'child_1'
const ACTIVITY_ID = 'act_read'
const TODAY = '2026-12-27'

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
    ...overrides
  }
}

function makeExemption(overrides: Partial<DayExemption> = {}): DayExemption {
  return {
    id: 'exempt_1',
    childId: CHILD_ID,
    startDate: '2026-12-24',
    endDate: '2026-12-26',
    kind: 'trip',
    scope: 'all',
    createdBy: 'parent',
    createdAt: '2026-12-24T09:00:00.000Z',
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 34,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky' }],
    activities: [makeActivity()],
    checkins: [],
    awards: [],
    medals: [],
    rewards: [],
    redemptions: [],
    ledger: [],
    dayExemptions: [],
    medalAdjustments: [],
    ...overrides
  } as unknown as AppData
}

function makePenalty(date: string, id: string, overrides: Partial<MedalAdjustment> = {}): MedalAdjustment {
  return {
    id,
    childId: CHILD_ID,
    amount: -1,
    reason: '必打卡「读绘本」未完成，自动扣减',
    at: `${date}T23:59:00.000Z`,
    by: 'system',
    activityId: ACTIVITY_ID,
    date,
    kind: 'penalty',
    ...overrides
  }
}

describe('exemptionCovers / exemptionExemptsActivity', () => {
  it('闭区间覆盖起止日', () => {
    const exemption = makeExemption()
    expect(exemptionCovers(exemption, '2026-12-23')).toBe(false)
    expect(exemptionCovers(exemption, '2026-12-24')).toBe(true)
    expect(exemptionCovers(exemption, '2026-12-26')).toBe(true)
    expect(exemptionCovers(exemption, '2026-12-27')).toBe(false)
  })

  it('三档范围各放过对应项目', () => {
    const activity = makeActivity()
    const optional = makeActivity({ id: 'act_play', name: '自由玩', required: false })
    expect(exemptionExemptsActivity(makeExemption({ scope: 'all' }), optional)).toBe(true)
    expect(exemptionExemptsActivity(makeExemption({ scope: 'required' }), activity)).toBe(true)
    expect(exemptionExemptsActivity(makeExemption({ scope: 'required' }), optional)).toBe(false)
    expect(
      exemptionExemptsActivity(makeExemption({ scope: `activity:${ACTIVITY_ID}` }), activity)
    ).toBe(true)
    expect(
      exemptionExemptsActivity(makeExemption({ scope: `activity:${ACTIVITY_ID}` }), optional)
    ).toBe(false)
    expect(exemptionExemptsActivity(makeExemption({ scope: `activity:${ACTIVITY_ID}` }), undefined)).toBe(
      false
    )
  })
})

describe('isExemptOn / isDayNeutral', () => {
  it('不传项目时只要落在区间内就算豁免，单项豁免也算', () => {
    const data = makeData({
      dayExemptions: [makeExemption({ scope: `activity:${ACTIVITY_ID}` })]
    })
    expect(isExemptOn(data, CHILD_ID, '2026-12-25')).toBe(true)
    expect(isExemptOn(data, CHILD_ID, '2026-12-25', ACTIVITY_ID)).toBe(true)
    expect(isExemptOn(data, CHILD_ID, '2026-12-25', 'act_play')).toBe(false)
  })

  it('其他孩子的豁免不影响本孩子', () => {
    const data = makeData({ dayExemptions: [makeExemption({ childId: 'child_2' })] })
    expect(isExemptOn(data, CHILD_ID, '2026-12-25')).toBe(false)
  })

  it('项目已被删除时只认 all 范围，避免白扣', () => {
    const data = makeData({ dayExemptions: [makeExemption({ scope: 'required' })] })
    expect(isExemptOn(data, CHILD_ID, '2026-12-25', 'gone_activity')).toBe(false)
    const dataAll = makeData({ dayExemptions: [makeExemption({ scope: 'all' })] })
    expect(isExemptOn(dataAll, CHILD_ID, '2026-12-25', 'gone_activity')).toBe(true)
  })

  it('整日豁免只认 all / required，单项豁免不算一整天', () => {
    expect(isDayNeutral(makeData({ dayExemptions: [makeExemption({ scope: 'all' })] }), CHILD_ID, '2026-12-25')).toBe(true)
    expect(
      isDayNeutral(makeData({ dayExemptions: [makeExemption({ scope: 'required' })] }), CHILD_ID, '2026-12-25')
    ).toBe(true)
    expect(
      isDayNeutral(
        makeData({ dayExemptions: [makeExemption({ scope: `activity:${ACTIVITY_ID}` })] }),
        CHILD_ID,
        '2026-12-25'
      )
    ).toBe(false)
  })

  it('neutralDateSet 展开整日豁免的所有日期', () => {
    const data = makeData({
      dayExemptions: [
        makeExemption({ startDate: '2026-12-24', endDate: '2026-12-26' }),
        makeExemption({ id: 'exempt_2', scope: `activity:${ACTIVITY_ID}` })
      ]
    })
    expect([...neutralDateSet(data, CHILD_ID)].sort()).toEqual([
      '2026-12-24',
      '2026-12-25',
      '2026-12-26'
    ])
  })
})

describe('expandExemptionDates / monthExemptDays', () => {
  it('单日区间只展开一天', () => {
    expect(expandExemptionDates(makeExemption({ endDate: '2026-12-24' }))).toEqual(['2026-12-24'])
  })

  it('跨月只统计目标月份，同一天多条不重复计', () => {
    const list = [
      makeExemption({ id: 'a', startDate: '2026-12-28', endDate: '2027-01-02' }),
      makeExemption({ id: 'b', startDate: '2026-12-30', endDate: '2026-12-31' })
    ]
    expect(monthExemptDays(list, CHILD_ID, '2026-12')).toBe(4)
    expect(monthExemptDays(list, CHILD_ID, '2027-01')).toBe(2)
    expect(monthExemptDays(list, 'child_2', '2026-12')).toBe(0)
  })
})

describe('validateExemption', () => {
  const base = {
    childId: CHILD_ID,
    startDate: '2026-12-28',
    endDate: '2026-12-30',
    kind: 'trip' as const,
    scope: 'all' as const
  }

  it('正常区间通过且不算补登记', () => {
    expect(validateExemption(base, { today: TODAY })).toEqual({ ok: true, backfill: false })
  })

  it('起始日早于今天标记为补登记', () => {
    const result = validateExemption(
      { ...base, startDate: '2026-12-24', endDate: '2026-12-25' },
      { today: TODAY }
    )
    expect(result).toMatchObject({ ok: true, backfill: true })
  })

  it('日期格式错、起晚于止、跨度超限都拒绝', () => {
    expect(validateExemption({ ...base, startDate: '2026/12/28' }, { today: TODAY }).ok).toBe(false)
    expect(
      validateExemption({ ...base, startDate: '2026-12-30', endDate: '2026-12-28' }, { today: TODAY }).ok
    ).toBe(false)
    const tooLong = validateExemption(
      { ...base, startDate: '2027-01-01', endDate: '2027-03-31' },
      { today: TODAY }
    )
    expect(tooLong.ok).toBe(false)
    expect(tooLong.reason).toContain(String(EXEMPT_MAX_SPAN))
  })

  it('补登记窗口超过 7 天拒绝', () => {
    const late = validateExemption(
      { ...base, startDate: '2026-12-10', endDate: '2026-12-12' },
      { today: TODAY }
    )
    expect(late.ok).toBe(false)
    expect(late.reason).toContain(String(EXEMPT_BACKFILL_DAYS))
  })

  it('月额度用满后拒绝，未超则放行', () => {
    const almostFull = [
      makeExemption({ startDate: '2026-12-01', endDate: '2026-12-08' })
    ]
    expect(
      validateExemption(
        { ...base, startDate: '2026-12-28', endDate: '2026-12-29' },
        { today: TODAY, exemptions: almostFull }
      ).ok
    ).toBe(true)
    expect(
      validateExemption(
        { ...base, startDate: '2026-12-28', endDate: '2026-12-31' },
        { today: TODAY, exemptions: almostFull }
      ).ok
    ).toBe(false)
  })

  it('额度常量是每月 10 天', () => {
    expect(EXEMPT_MONTHLY_QUOTA).toBe(10)
  })
})

describe('makeDayExemption', () => {
  it('生成家长创建记录，备注去空格，补登记带标记', () => {
    const normal = makeDayExemption({
      childId: CHILD_ID,
      startDate: '2026-12-28',
      endDate: '2026-12-30',
      kind: 'trip',
      scope: 'all',
      note: '  外婆家  '
    })
    expect(normal).toMatchObject({
      childId: CHILD_ID,
      note: '外婆家',
      createdBy: 'parent',
      scope: 'all'
    })
    expect(normal.backfill).toBeUndefined()
    expect(normal.id.startsWith('exempt')).toBe(true)

    const backfill = makeDayExemption(
      { childId: CHILD_ID, startDate: '2026-12-24', endDate: '2026-12-25', kind: 'trip', scope: 'all', note: '   ' },
      true
    )
    expect(backfill.backfill).toBe(true)
    expect(backfill.note).toBeUndefined()
  })
})

describe('reverseExemptPenalties', () => {
  it('区间内的 penaly 生成 exempt 冲正，金额取绝对值', () => {
    const data = makeData({
      medalAdjustments: [makePenalty('2026-12-24', 'p1'), makePenalty('2026-12-25', 'p2', { amount: -3 })]
    })
    const result = reverseExemptPenalties(data, makeExemption())
    expect(result.reversals).toHaveLength(2)
    expect(result.reversals.map((item) => item.amount).sort()).toEqual([1, 3])
    expect(result.reversals.every((item) => item.kind === 'exempt' && item.by === 'system')).toBe(true)
    expect(result.reversals.map((item) => item.refundOf).sort()).toEqual(['p1', 'p2'])
    // 原 penalty 记录保留，账本可审
    expect(result.data.medalAdjustments.filter((item) => item.kind === 'penalty')).toHaveLength(2)
    expect(result.data.medalAdjustments).toHaveLength(4)
  })

  it('区间外、其他孩子、其他项目的 penalty 不动', () => {
    const data = makeData({
      medalAdjustments: [
        makePenalty('2026-12-20', 'out'),
        makePenalty('2026-12-25', 'other-child', { childId: 'child_2' }),
        makePenalty('2026-12-25', 'other-act', { activityId: 'act_play' })
      ]
    })
    const scoped = reverseExemptPenalties(data, makeExemption({ scope: `activity:${ACTIVITY_ID}` }))
    expect(scoped.reversals).toHaveLength(0)
    expect(scoped.data).toBe(data)
  })

  it('幂等：同一条 penalty 只冲正一次', () => {
    const data = makeData({ medalAdjustments: [makePenalty('2026-12-25', 'p1')] })
    const first = reverseExemptPenalties(data, makeExemption())
    expect(first.reversals).toHaveLength(1)
    const second = reverseExemptPenalties(first.data, makeExemption())
    expect(second.reversals).toHaveLength(0)
    expect(second.data.medalAdjustments).toHaveLength(2)
  })
})

describe('展示文案', () => {
  it('区间文案区分单日、同月、跨月', () => {
    expect(exemptionRangeLabel(makeExemption({ startDate: '2026-12-24', endDate: '2026-12-24' }))).toBe('12月24日')
    expect(exemptionRangeLabel(makeExemption({ startDate: '2026-12-24', endDate: '2026-12-26' }))).toBe('12月24日～26日')
    expect(exemptionRangeLabel(makeExemption({ startDate: '2026-12-30', endDate: '2027-01-02' }))).toBe('12月30日～1月2日')
  })

  it('范围文案带项目名', () => {
    expect(exemptionScopeLabel('all')).toBe('全天豁免')
    expect(exemptionScopeLabel('required')).toBe('只放过必打卡项')
    expect(exemptionScopeLabel(`activity:${ACTIVITY_ID}`, '读绘本')).toBe('只放过「读绘本」')
  })

  it('孩子端文案优先用备注地点', () => {
    expect(exemptionKidText(makeExemption({ note: '在外婆家' }))).toBe('在外婆家，回来再打卡也不掉连续')
    expect(exemptionKidText(makeExemption())).toBe('这几天在外，回来再打卡也不掉连续')
  })

  it('activeExemptionOn 取范围最强的一条', () => {
    const data = makeData({
      dayExemptions: [
        makeExemption({ id: 'a', scope: `activity:${ACTIVITY_ID}` }),
        makeExemption({ id: 'b', scope: 'all' })
      ]
    })
    expect(activeExemptionOn(data, CHILD_ID, '2026-12-25')?.id).toBe('b')
    expect(activeExemptionOn(data, CHILD_ID, '2026-12-27')).toBeUndefined()
  })
})
