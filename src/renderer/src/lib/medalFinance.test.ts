import { describe, expect, it } from 'vitest'
import type { AppData, BadgeAward, MedalAdjustment, Redemption } from '@shared/types'
import { medalFinanceSeries } from './medalFinance'
import { addDays, todayKey } from './date'
import { DEFAULT_SETTINGS, DEFAULT_TIMER_PRESETS } from './seed'

const CHILD = 'child_finance'

function makeAward(id: string, date: string, medals = 1): BadgeAward {
  return { id, childId: CHILD, ruleId: 'rule_x', date, at: `${date}T08:00:00.000Z`, medals }
}

function makeAdjustment(
  id: string,
  amount: number,
  date: string,
  by: MedalAdjustment['by'] = 'parent'
): MedalAdjustment {
  return {
    id,
    childId: CHILD,
    amount,
    reason: '测试',
    at: `${date}T09:00:00.000Z`,
    date,
    by
  }
}

function makeRedemption(id: string, date: string, cost: number): Redemption {
  return { id, childId: CHILD, reward: '小奖励', cost, date, at: `${date}T10:00:00.000Z` }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [{ id: CHILD, name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' }],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: DEFAULT_TIMER_PRESETS,
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: CHILD,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  }
}

describe('medalFinanceSeries', () => {
  it('空数据时区间内收支结余均为 0', () => {
    const summary = medalFinanceSeries(makeData(), CHILD, 7)
    expect(summary.days).toHaveLength(7)
    expect(summary.income).toBe(0)
    expect(summary.expense).toBe(0)
    expect(summary.net).toBe(0)
    expect(summary.startBalance).toBe(0)
    expect(summary.endBalance).toBe(0)
    expect(summary.days.every((day) => day.balance === 0)).toBe(true)
  })

  it('按日聚合收支，区间外记录计入基线并滚动到当前余额', () => {
    const today = todayKey()
    const yesterday = addDays(today, -1)
    const oldDay = addDays(today, -29)
    const data = makeData({
      awards: [makeAward('a1', oldDay, 5), makeAward('a2', yesterday, 2), makeAward('a3', today, 3)],
      medalAdjustments: [makeAdjustment('m1', 2, yesterday), makeAdjustment('m2', -1, yesterday)],
      redemptions: [makeRedemption('r1', today, 4)]
    })

    const week = medalFinanceSeries(data, CHILD, 7)
    // 旧记录 +5 形成基线；昨天收入 2+2=4、支出 1；今天收入 3、支出 4
    expect(week.startBalance).toBe(5)
    expect(week.income).toBe(7)
    expect(week.expense).toBe(5)
    expect(week.net).toBe(2)
    expect(week.endBalance).toBe(7)

    const prev = week.days.find((day) => day.date === yesterday)!
    expect(prev.income).toBe(4)
    expect(prev.expense).toBe(1)
    expect(prev.net).toBe(3)
    expect(prev.balance).toBe(8)

    const todayRow = week.days.find((day) => day.date === today)!
    expect(todayRow.income).toBe(3)
    expect(todayRow.expense).toBe(4)
    expect(todayRow.net).toBe(-1)
    expect(todayRow.balance).toBe(7)

    const month = medalFinanceSeries(data, CHILD, 30)
    expect(month.days).toHaveLength(30)
    expect(month.startBalance).toBe(0)
    expect(month.endBalance).toBe(7)
    expect(month.income).toBe(12)
    expect(month.expense).toBe(5)
  })

  it('兑换与负向调整超出收入时结余可以为负', () => {
    const today = todayKey()
    const data = makeData({
      awards: [makeAward('a1', today, 2)],
      redemptions: [makeRedemption('r1', today, 6)]
    })
    const summary = medalFinanceSeries(data, CHILD, 7)
    expect(summary.income).toBe(2)
    expect(summary.expense).toBe(6)
    expect(summary.net).toBe(-4)
    expect(summary.endBalance).toBe(-4)
  })

  it('只统计当前孩子的记录', () => {
    const today = todayKey()
    const data = makeData({
      awards: [makeAward('a1', today, 3), { ...makeAward('a2', today, 9), childId: 'other' }],
      redemptions: [makeRedemption('r1', today, 2)]
    })
    const summary = medalFinanceSeries(data, CHILD, 7)
    expect(summary.income).toBe(3)
    expect(summary.expense).toBe(2)
    expect(summary.endBalance).toBe(1)
  })
})
