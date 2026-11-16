import { describe, expect, it } from 'vitest'
import type { AppData, BadgeAward, BadgeRule, Checkin } from '@shared/types'
import { balanceOf, getBadgeProgress, syncAwards } from './badges'
import { addDays, dateKey, monthKey, startOfWeek, todayKey, weekDates } from './date'
import { DEFAULT_SETTINGS, DEFAULT_TIMER_PRESETS } from './seed'

const CHILD = 'child_test'

function makeCheckin(id: string, date: string, activityId = 'act_read'): Checkin {
  return {
    id,
    childId: CHILD,
    activityId,
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'child'
  }
}

function makeRule(overrides: Partial<BadgeRule>): BadgeRule {
  return {
    id: 'rule_test',
    name: '测试勋章',
    emoji: '🏅',
    description: '测试用',
    type: 'total',
    threshold: 3,
    tier: 'bronze',
    enabled: true,
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [{ id: CHILD, name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' }],
    activities: [
      { id: 'act_read', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 },
      { id: 'act_work', name: '编程', emoji: '💻', category: 'create', type: 'work', group: 'code', weeklyGoal: 2 }
    ],
    goals: [],
    checkins: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: DEFAULT_TIMER_PRESETS,
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: CHILD,
    ...overrides
  }
}

function previousMonthKey(today: string): string {
  const [year, month] = today.split('-').map(Number)
  const date = new Date(year, month - 2, 1)
  return dateKey(date).slice(0, 7)
}

describe('周期重复勋章', () => {
  it('同一周只颁发一次，跨周可再次获得', () => {
    const today = todayKey()
    const weekStart = startOfWeek(today)
    const rule = makeRule({ id: 'rule_week', repeat: 'weekly', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        makeCheckin('c1', weekStart),
        makeCheckin('c2', weekStart),
        makeCheckin('c3', addDays(weekStart, 1))
      ]
    })

    const first = syncAwards(data)
    expect(first.newAwards).toHaveLength(1)
    expect(first.newAwards[0].period).toBe(weekStart)
    expect(first.newAwards[0].medals).toBe(1)

    const second = syncAwards(first.data)
    expect(second.newAwards).toHaveLength(0)

    const lastWeek = addDays(weekStart, -7)
    const withLastWeekAward = makeData({
      ...data,
      awards: [
        {
          id: 'old',
          childId: CHILD,
          ruleId: 'rule_week',
          date: lastWeek,
          at: `${lastWeek}T08:00:00.000Z`,
          period: lastWeek,
          level: 1,
          medals: 1
        }
      ]
    })
    expect(syncAwards(withLastWeekAward).newAwards).toHaveLength(1)
  })

  it('不补发过去周期', () => {
    const lastWeek = addDays(startOfWeek(todayKey()), -7)
    const rule = makeRule({ id: 'rule_week', repeat: 'weekly', threshold: 2 })
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', lastWeek), makeCheckin('c2', addDays(lastWeek, 1))]
    })

    expect(syncAwards(data).newAwards).toHaveLength(0)
  })

  it('每月按自然月结算', () => {
    const today = todayKey()
    const currentMonth = monthKey(today)
    const previous = previousMonthKey(today)
    const rule = makeRule({ id: 'rule_month', repeat: 'monthly', threshold: 2 })
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', today), makeCheckin('c2', today)]
    })

    const result = syncAwards(data)
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].period).toBe(currentMonth)

    const previousMonthOnly = makeData({
      rules: [rule],
      checkins: [makeCheckin('p1', `${previous}-05`), makeCheckin('p2', `${previous}-06`)]
    })
    expect(syncAwards(previousMonthOnly).newAwards).toHaveLength(0)
  })

  it('每周全勤按 7 天统计', () => {
    const weekStart = startOfWeek(todayKey())
    const rule = makeRule({ id: 'rule_full', type: 'fullWeek', repeat: 'weekly', threshold: 1, tier: 'silver' })
    const data = makeData({
      rules: [rule],
      checkins: weekDates(weekStart).map((date, index) => makeCheckin(`c${index}`, date))
    })

    const result = syncAwards(data)
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].medals).toBe(2)
  })

  it('进度按当前周期计算并给出本周提示', () => {
    const weekStart = startOfWeek(todayKey())
    const rule = makeRule({ id: 'rule_week', repeat: 'weekly', threshold: 10 })
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', weekStart), makeCheckin('c2', weekStart), makeCheckin('c3', weekStart)]
    })

    const [progress] = getBadgeProgress(data, CHILD)
    expect(progress.earned).toBe(false)
    expect(progress.current).toBe(3)
    expect(progress.target).toBe(10)
    expect(progress.percent).toBe(30)
    expect(progress.hint).toBe('本周还差 7 次')
  })
})

describe('勋章等级晋升', () => {
  it('按等级阈值逐级补发，勋章价值随等级提升', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_level', threshold: 2, levels: [2, 5] })
    const data = makeData({
      rules: [rule],
      checkins: [1, 2, 3, 4, 5].map((index) => makeCheckin(`c${index}`, today))
    })

    const result = syncAwards(data)
    expect(result.newAwards.map((award) => award.level)).toEqual([1, 2])
    expect(result.newAwards.map((award) => award.medals)).toEqual([1, 2])
  })

  it('只补发已达成的等级', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_level', threshold: 2, levels: [2, 5] })
    const data = makeData({
      rules: [rule],
      checkins: [1, 2, 3].map((index) => makeCheckin(`c${index}`, today))
    })

    const result = syncAwards(data)
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].level).toBe(1)
  })

  it('已获得一级后继续累计，展示下一级进度', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_level', threshold: 2, levels: [2, 5, 10] })
    const award: BadgeAward = {
      id: 'a1',
      childId: CHILD,
      ruleId: 'rule_level',
      date: today,
      at: `${today}T08:00:00.000Z`
    }
    const data = makeData({
      rules: [rule],
      awards: [award],
      checkins: [1, 2, 3].map((index) => makeCheckin(`c${index}`, today))
    })

    const [progress] = getBadgeProgress(data, CHILD)
    expect(progress.level).toBe(1)
    expect(progress.maxLevel).toBe(3)
    expect(progress.tier).toBe('bronze')
    expect(progress.current).toBe(3)
    expect(progress.target).toBe(5)
    expect(progress.percent).toBe(33)
    expect(progress.hint).toBe('再完成 2 次升到 Lv.2')
  })
})

describe('勋章余额与一次性规则', () => {
  it('旧颁发记录按 1 枚计入余额', () => {
    const today = todayKey()
    const legacy: BadgeAward = {
      id: 'legacy',
      childId: CHILD,
      ruleId: 'rule_legacy',
      date: today,
      at: `${today}T08:00:00.000Z`
    }
    const data = makeData({ awards: [legacy] })
    expect(balanceOf(data, CHILD).earned).toBe(1)
  })

  it('余额 = 勋章价值 + 调整 - 已兑换', () => {
    const today = todayKey()
    const data = makeData({
      awards: [
        { id: 'a1', childId: CHILD, ruleId: 'r1', date: today, at: `${today}T08:00:00.000Z`, medals: 2 },
        { id: 'a2', childId: CHILD, ruleId: 'r2', date: today, at: `${today}T08:00:00.000Z`, medals: 3 }
      ],
      medalAdjustments: [{ id: 'm1', childId: CHILD, amount: -1, reason: '测试', at: `${today}T08:00:00.000Z`, by: 'parent' }],
      redemptions: [
        { id: 'r1', childId: CHILD, reward: '看电视', cost: 2, date: today, at: `${today}T08:00:00.000Z` }
      ]
    })

    expect(balanceOf(data, CHILD)).toEqual({ earned: 5, adjusted: -1, spent: 2, balance: 2 })
  })

  it('一次性规则保持原有行为，按等级价值计入', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_once', threshold: 2, tier: 'silver' })
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', today), makeCheckin('c2', today)]
    })

    const first = syncAwards(data)
    expect(first.newAwards).toHaveLength(1)
    expect(first.newAwards[0].level).toBe(1)
    expect(first.newAwards[0].medals).toBe(2)
    expect(syncAwards(first.data).newAwards).toHaveLength(0)
  })
})
