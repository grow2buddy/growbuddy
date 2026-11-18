import { describe, expect, it, vi } from 'vitest'
import type { AppData, BadgeAward, BadgeRule, Checkin, LedgerEntry } from '@shared/types'
import { balanceOf, badgeRoundBaseline, getBadgeProgress, restartBadgeRound, revokeUnsupportedAwards, syncAwards } from './badges'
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

function makeLedger(
  id: string,
  date: string,
  direction: 'income' | 'expense' = 'income'
): LedgerEntry {
  return {
    id,
    childId: CHILD,
    direction,
    amount: 100,
    note: '零花钱',
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'child'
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

describe('记账勋章', () => {
  it('累计记账笔数达标后颁发一次', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_ledger', type: 'ledgerCount', threshold: 3 })
    const data = makeData({
      rules: [rule],
      ledger: [
        makeLedger('l1', today),
        makeLedger('l2', today, 'expense'),
        makeLedger('l3', today)
      ]
    })

    const result = syncAwards(data)
    expect(result.newAwards).toHaveLength(1)
    expect(syncAwards(result.data).newAwards).toHaveLength(0)
  })

  it('连续记账天数达标后颁发', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_streak', type: 'ledgerStreak', threshold: 7, tier: 'silver' })
    const ledger = Array.from({ length: 7 }, (_, index) =>
      makeLedger(`l${index}`, addDays(today, -index))
    )
    const result = syncAwards(makeData({ rules: [rule], ledger }))
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].medals).toBe(2)
  })

  it('每周记账笔数可重复获得', () => {
    const weekStart = startOfWeek(todayKey())
    const rule = makeRule({
      id: 'rule_ledger_week',
      type: 'ledgerCount',
      threshold: 3,
      repeat: 'weekly'
    })
    const data = makeData({
      rules: [rule],
      ledger: [
        makeLedger('l1', weekStart),
        makeLedger('l2', addDays(weekStart, 1)),
        makeLedger('l3', addDays(weekStart, 2))
      ]
    })

    const result = syncAwards(data)
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].period).toBe(weekStart)
  })

  it('展示记账进度提示', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_ledger', type: 'ledgerCount', threshold: 5 })
    const data = makeData({
      rules: [rule],
      ledger: [makeLedger('l1', today), makeLedger('l2', today)]
    })

    const [progress] = getBadgeProgress(data, CHILD)
    expect(progress.current).toBe(2)
    expect(progress.target).toBe(5)
    expect(progress.hint).toBe('还差 3 笔记账')
  })

  it('删除本周账目后收回本周周期勋章，历史周保留', () => {
    const weekStart = startOfWeek(todayKey())
    const lastWeek = addDays(weekStart, -7)
    const rule = makeRule({
      id: 'rule_ledger_week',
      type: 'ledgerCount',
      threshold: 3,
      repeat: 'weekly'
    })
    const data = makeData({
      rules: [rule],
      ledger: [
        makeLedger('l1', weekStart),
        makeLedger('l2', addDays(weekStart, 1)),
        makeLedger('l3', lastWeek),
        makeLedger('l4', addDays(lastWeek, 1)),
        makeLedger('l5', addDays(lastWeek, 2))
      ],
      awards: [
        {
          id: 'award_current',
          childId: CHILD,
          ruleId: 'rule_ledger_week',
          date: weekStart,
          at: `${weekStart}T08:00:00.000Z`,
          period: weekStart,
          level: 1,
          medals: 1
        },
        {
          id: 'award_last',
          childId: CHILD,
          ruleId: 'rule_ledger_week',
          date: lastWeek,
          at: `${lastWeek}T08:00:00.000Z`,
          period: lastWeek,
          level: 1,
          medals: 1
        }
      ]
    })

    const result = revokeUnsupportedAwards(data)
    expect(result.revoked.map((award) => award.id)).toEqual(['award_current'])
    expect(result.data.awards.map((award) => award.id)).toEqual(['award_last'])
  })

  it('每月记账笔数可重复获得，周期记为当前月份', () => {
    const month = monthKey(todayKey())
    const rule = makeRule({
      id: 'rule_ledger_month',
      type: 'ledgerCount',
      threshold: 10,
      repeat: 'monthly'
    })
    const ledger = Array.from({ length: 10 }, (_, index) =>
      makeLedger(`l${index}`, addDays(`${month}-01`, index))
    )
    const result = syncAwards(makeData({ rules: [rule], ledger }))
    expect(result.newAwards).toHaveLength(1)
    expect(result.newAwards[0].period).toBe(month)
  })

  it('累计记账支持等级晋升', () => {
    const today = todayKey()
    const rule = makeRule({
      id: 'rule_ledger_level',
      type: 'ledgerCount',
      threshold: 20,
      levels: [20, 50, 100]
    })
    const ledger = Array.from({ length: 55 }, (_, index) => makeLedger(`l${index}`, today))
    const result = syncAwards(makeData({ rules: [rule], ledger }))
    expect(result.newAwards.map((award) => award.level)).toEqual([1, 2])
  })

  it('连续记账从昨天起算也能达标', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_streak', type: 'ledgerStreak', threshold: 7, tier: 'silver' })
    const ledger = Array.from({ length: 7 }, (_, index) =>
      makeLedger(`l${index}`, addDays(today, -1 - index))
    )
    const result = syncAwards(makeData({ rules: [rule], ledger }))
    expect(result.newAwards).toHaveLength(1)
  })

  it('连续记账未达标时提示还差几天', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_streak', type: 'ledgerStreak', threshold: 7 })
    const data = makeData({
      rules: [rule],
      ledger: [makeLedger('l1', today), makeLedger('l2', addDays(today, -1))]
    })
    const [progress] = getBadgeProgress(data, CHILD)
    expect(progress.current).toBe(2)
    expect(progress.target).toBe(7)
    expect(progress.hint).toBe('已连续记账 2 天，再坚持 5 天')
  })

  it('连续记账中间断一天不补发', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_streak', type: 'ledgerStreak', threshold: 7 })
    const ledger = [0, 1, 2, 3, 5, 6, 7].map((offset, index) =>
      makeLedger(`l${index}`, addDays(today, -offset))
    )
    const result = syncAwards(makeData({ rules: [rule], ledger }))
    expect(result.newAwards).toHaveLength(0)
  })

  it('同一周不重复补发周期勋章', () => {
    const weekStart = startOfWeek(todayKey())
    const rule = makeRule({
      id: 'rule_ledger_week',
      type: 'ledgerCount',
      threshold: 3,
      repeat: 'weekly'
    })
    const ledger = [0, 1, 2].map((offset, index) =>
      makeLedger(`l${index}`, addDays(weekStart, offset))
    )
    const first = syncAwards(makeData({ rules: [rule], ledger }))
    expect(first.newAwards).toHaveLength(1)

    const second = syncAwards({ ...first.data, ledger: [...ledger, makeLedger('l3', weekStart)] })
    expect(second.newAwards).toHaveLength(0)
  })

  it('跨到下一周后可再次获得周期勋章', () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date(2026, 10, 16, 10, 0, 0))
      const rule = makeRule({
        id: 'rule_ledger_week',
        type: 'ledgerCount',
        threshold: 3,
        repeat: 'weekly'
      })
      const week1 = [0, 1, 2].map((offset, index) =>
        makeLedger(`w1_${index}`, addDays('2026-11-16', offset))
      )
      const first = syncAwards(makeData({ rules: [rule], ledger: week1 }))
      expect(first.newAwards).toHaveLength(1)
      expect(first.newAwards[0].period).toBe('2026-11-16')

      vi.setSystemTime(new Date(2026, 10, 23, 10, 0, 0))
      const week2 = [0, 1, 2].map((offset, index) =>
        makeLedger(`w2_${index}`, addDays('2026-11-23', offset))
      )
      const second = syncAwards({
        ...first.data,
        ledger: [...first.data.ledger, ...week2]
      })
      expect(second.newAwards).toHaveLength(1)
      expect(second.newAwards[0].period).toBe('2026-11-23')
    } finally {
      vi.useRealTimers()
    }
  })

  it('周期记账未达标时提示本周还差几笔', () => {
    const weekStart = startOfWeek(todayKey())
    const rule = makeRule({
      id: 'rule_ledger_week',
      type: 'ledgerCount',
      threshold: 3,
      repeat: 'weekly'
    })
    const data = makeData({ rules: [rule], ledger: [makeLedger('l1', weekStart)] })
    const [progress] = getBadgeProgress(data, CHILD)
    expect(progress.current).toBe(1)
    expect(progress.target).toBe(3)
    expect(progress.hint).toBe('本周还差 2 笔')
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

describe('多级勋章满级后重新开始', () => {
  const rule = makeRule({
    id: 'rule_tpl_bed',
    name: '床铺小能手',
    type: 'activity',
    activityId: 'act_read',
    threshold: 2,
    levels: [2, 4, 6, 8],
    tier: 'bronze'
  })

  function history(count: number, offset = 0): Checkin[] {
    return Array.from({ length: count }, (_, index) =>
      makeCheckin(`ck_${offset + index}`, addDays(todayKey(), -(offset + index)))
    )
  }

  it('满级前不允许重新开始', () => {
    const synced = syncAwards(makeData({ rules: [rule], checkins: history(6) }))
    expect(synced.newAwards.map((award) => award.level)).toEqual([1, 2, 3])
    expect(restartBadgeRound(synced.data, CHILD, rule.id)).toBeNull()
  })

  it('满级后重新开始：清空等级、保留勋章余额并记录基线', () => {
    const synced = syncAwards(makeData({ rules: [rule], checkins: history(8) }))
    expect(synced.newAwards.map((award) => award.medals)).toEqual([1, 2, 3, 5])
    const before = balanceOf(synced.data, CHILD)

    const result = restartBadgeRound(synced.data, CHILD, rule.id)
    expect(result).not.toBeNull()
    expect(result!.round).toBe(2)
    expect(result!.preserved).toBe(11)
    expect(result!.data.awards.filter((award) => award.ruleId === rule.id)).toEqual([])
    expect(balanceOf(result!.data, CHILD).balance).toBe(before.balance)
    expect(badgeRoundBaseline(result!.data, CHILD, rule.id)).toBe(8)
    expect(result!.data.badgeRounds).toEqual([
      expect.objectContaining({ childId: CHILD, ruleId: rule.id, round: 2, baseline: 8 })
    ])

    const afterRestart = syncAwards(result!.data)
    expect(afterRestart.newAwards).toEqual([])
    const progress = getBadgeProgress(afterRestart.data, CHILD).find(
      (item) => item.rule.id === rule.id
    )!
    expect(progress.current).toBe(0)
    expect(progress.level).toBe(1)
    expect(progress.earned).toBe(false)
  })

  it('新一轮重新累计并按同样阈值再次发章', () => {
    const synced = syncAwards(makeData({ rules: [rule], checkins: history(8) }))
    const round = restartBadgeRound(synced.data, CHILD, rule.id)!
    const withNew = {
      ...round.data,
      checkins: [...round.data.checkins, ...history(2, 50)]
    }

    const next = syncAwards(withNew)
    expect(next.newAwards).toHaveLength(1)
    expect(next.newAwards[0]).toMatchObject({ ruleId: rule.id, level: 1, medals: 1 })
    const progress = getBadgeProgress(next.data, CHILD).find((item) => item.rule.id === rule.id)!
    expect(progress.current).toBe(2)
    expect(progress.level).toBe(1)
    expect(progress.earned).toBe(true)
    expect(balanceOf(next.data, CHILD).balance).toBe(balanceOf(synced.data, CHILD).balance + 1)
  })

  it('非模板规则、停用规则和单级规则不受影响', () => {
    const custom = makeRule({
      id: 'rule_custom',
      type: 'activity',
      activityId: 'act_read',
      levels: [2, 4, 6, 8]
    })
    const synced = syncAwards(makeData({ rules: [custom], checkins: history(8) }))
    expect(synced.newAwards).toHaveLength(4)
    expect(restartBadgeRound(synced.data, CHILD, custom.id)).toBeNull()

    const disabled = { ...rule, enabled: false }
    const disabledData = syncAwards(makeData({ rules: [disabled], checkins: history(8) }))
    expect(restartBadgeRound(disabledData.data, CHILD, disabled.id)).toBeNull()

    const single = makeRule({ id: 'rule_tpl_single', type: 'activity', activityId: 'act_read' })
    const singleData = syncAwards(makeData({ rules: [single], checkins: history(8) }))
    expect(restartBadgeRound(singleData.data, CHILD, single.id)).toBeNull()
  })
})
