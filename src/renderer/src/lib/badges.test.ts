import { describe, expect, it, vi } from 'vitest'
import type { AppData, BadgeAward, BadgeRule, Checkin, DayExemption, LedgerEntry } from '@shared/types'
import { balanceOf, badgeRoundBaseline, calibrateBadges, currentStreak, getBadgeProgress, olderMedalLogGroups, restartBadgeRound, revokeUnsupportedAwards, syncAwards } from './badges'
import { addDays, dateKey, endOfMonth, monthKey, startOfWeek, todayKey, weekDates } from './date'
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

function makeAward(
  id: string,
  ruleId: string,
  date: string,
  extra: Partial<BadgeAward> = {}
): BadgeAward {
  return {
    id,
    childId: CHILD,
    ruleId,
    date,
    at: `${date}T08:00:00.000Z`,
    level: 1,
    medals: 1,
    ...extra
  }
}

/** 在指定本地日期下执行，用于验证跨年、闰月等固定日历边界 */
function withToday<T>(year: number, month: number, day: number, run: () => T): T {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(year, month - 1, day, 12, 0, 0))
  try {
    return run()
  } finally {
    vi.useRealTimers()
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

describe('勋章启动校准', () => {
  it('收回失效勋章时只写待核对审计，不收回勋章、不改余额', () => {
    const today = todayKey()
    const rule = makeRule({ id: 'rule_gone', threshold: 99 })
    const award = makeAward('a_gone', rule.id, today, { medals: 10 })
    const data = makeData({ rules: [rule], awards: [award] })
    expect(balanceOf(data, CHILD).balance).toBe(10)

    const result = calibrateBadges(data)
    expect(result.pending.map((item) => item.id)).toEqual(['a_gone'])
    expect(result.revoked).toEqual([])
    expect(result.data.awards).toHaveLength(1)
    const audit = result.data.medalAdjustments.find((item) => item.kind === 'calibration')
    expect(audit).toMatchObject({
      childId: CHILD,
      amount: -10,
      sourceId: 'a_gone',
      ruleId: rule.id,
      occurredAt: award.at
    })
    expect(audit?.at).toBeTruthy()
    expect(audit?.reason).toContain('待核对「测试勋章」')
    expect(balanceOf(result.data, CHILD).balance).toBe(10)
  })

  it('同一 awardKey 重复启动不重复写审计', () => {
    const rule = makeRule({ id: 'rule_gone', threshold: 99 })
    const data = makeData({
      rules: [rule],
      awards: [makeAward('a_gone', rule.id, todayKey(), { medals: 10 })]
    })
    const once = calibrateBadges(data)
    const twice = calibrateBadges(once.data)
    expect(twice.data.medalAdjustments.filter((item) => item.kind === 'calibration')).toHaveLength(1)
    expect(balanceOf(twice.data, CHILD).balance).toBe(10)
  })

  it('明细展示上限不截断账本：55 枚失效勋章 ×10，余额保持 550', () => {
    const rules = Array.from({ length: 55 }, (_, index) =>
      makeRule({ id: `rule_gone_${index}`, threshold: 99 })
    )
    const awards = rules.map((rule, index) =>
      makeAward(`a_${index}`, rule.id, todayKey(), { medals: 10 })
    )
    const data = makeData({ rules, awards })
    expect(balanceOf(data, CHILD).balance).toBe(550)

    const result = calibrateBadges(data)
    const audit = result.data.medalAdjustments.filter((item) => item.kind === 'calibration')
    expect(audit).toHaveLength(55)
    expect(balanceOf(result.data, CHILD).balance).toBe(550)

    // 展示层只取最近 50 条，其余按规则汇总，余额不变
    const groups = olderMedalLogGroups(result.data.medalAdjustments, 50)
    expect(groups).toHaveLength(5)
    expect(groups.reduce((sum, group) => sum + group.amount, 0)).toBe(-50)
    expect(balanceOf(result.data, CHILD).balance).toBe(550)
  })

  it('删除记账收回写 deduction 审计，重复处理不重复写', () => {
    const rule = makeRule({ id: 'rule_ledger', type: 'ledgerCount', threshold: 1 })
    const award = makeAward('a_ledger', rule.id, todayKey(), { medals: 3 })
    const data = makeData({ rules: [rule], awards: [award] })
    const source = {
      kind: 'ledger' as const,
      id: 'ledger_1',
      occurredAt: '2026-12-18T08:00:00.000Z'
    }

    const once = revokeUnsupportedAwards(data, { source })
    expect(once.revoked.map((item) => item.id)).toEqual(['a_ledger'])
    expect(balanceOf(once.data, CHILD).balance).toBe(0)
    const audit = once.data.medalAdjustments.find((item) => item.kind === 'deduction')
    expect(audit).toMatchObject({
      amount: -3,
      sourceId: 'ledger_1',
      ruleId: rule.id,
      occurredAt: source.occurredAt
    })

    const twice = revokeUnsupportedAwards(once.data, { source })
    expect(twice.data.medalAdjustments.filter((item) => item.kind === 'deduction')).toHaveLength(1)
    expect(balanceOf(twice.data, CHILD).balance).toBe(0)
  })

  it('补发历史周勋章，重复执行不重复发', () => {
    const today = todayKey()
    const lastWeek = addDays(startOfWeek(today), -7)
    const rule = makeRule({ id: 'rule_week_total', repeat: 'weekly', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        makeCheckin('c1', lastWeek),
        makeCheckin('c2', lastWeek),
        makeCheckin('c3', addDays(lastWeek, 1))
      ]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      ruleId: rule.id,
      period: lastWeek,
      date: addDays(lastWeek, 6),
      medals: 1
    })
    expect(result.revoked).toHaveLength(0)

    const again = calibrateBadges(result.data)
    expect(again.added).toHaveLength(0)
    expect(again.revoked).toHaveLength(0)
  })

  it('补发历史月勋章，只统计目标月份', () => {
    const today = todayKey()
    const previous = previousMonthKey(today)
    const rule = makeRule({ id: 'rule_month_total', repeat: 'monthly', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        makeCheckin('c1', `${previous}-10`),
        makeCheckin('c2', `${previous}-11`),
        makeCheckin('c3', `${previous}-12`),
        makeCheckin('c4', today)
      ]
    })

    const result = calibrateBadges(data)
    const monthly = result.added.filter((award) => award.period === previous)
    expect(monthly).toHaveLength(1)
    expect(monthly[0].date).toBe(endOfMonth(previous))
    expect(result.added.filter((award) => award.period === monthKey(today))).toHaveLength(0)
  })

  it('补发历史连续勋章，按达标当天记日期', () => {
    const today = todayKey()
    const end = addDays(today, -10)
    const rule = makeRule({ id: 'rule_streak', type: 'streak', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        makeCheckin('c1', addDays(end, -2)),
        makeCheckin('c2', addDays(end, -1)),
        makeCheckin('c3', end)
      ]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({ ruleId: rule.id, date: end })
    expect(revokeUnsupportedAwards(result.data).revoked).toHaveLength(0)
  })

  it('连续天数超过门槛时，日期记在首次达标那天而不是连续期最后一天', () => {
    const start = addDays(todayKey(), -10)
    const rule = makeRule({ id: 'rule_streak', type: 'streak', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [0, 1, 2, 3, 4].map((offset) =>
        makeCheckin(`c${offset}`, addDays(start, offset))
      )
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0].date).toBe(addDays(start, 2))
  })

  it('不再满足条件的旧勋章只标记待核对，不自动收回', () => {
    const rule = makeRule({ id: 'rule_total', type: 'total', threshold: 5 })
    const stale: BadgeAward = {
      id: 'stale',
      childId: CHILD,
      ruleId: rule.id,
      date: todayKey(),
      at: new Date().toISOString(),
      level: 1,
      medals: 1
    }
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', todayKey()), makeCheckin('c2', todayKey())],
      awards: [stale]
    })

    const result = calibrateBadges(data)
    expect(result.pending.map((award) => award.id)).toEqual(['stale'])
    expect(result.revoked).toEqual([])
    expect(result.data.awards.map((award) => award.id)).toEqual(['stale'])
    expect(balanceOf(result.data, CHILD).balance).toBe(1)
  })

  it('等级勋章尊重重新开始基线，不会把清空的等级补回来', () => {
    const rule = makeRule({ id: 'rule_tpl_read', type: 'activity', activityId: 'act_read', levels: [1, 3] })
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', todayKey()), makeCheckin('c2', todayKey())],
      badgeRounds: [
        {
          id: 'round1',
          childId: CHILD,
          ruleId: rule.id,
          round: 1,
          baseline: 3,
          at: new Date().toISOString()
        }
      ]
    })

    expect(calibrateBadges(data).added).toHaveLength(0)
  })

  it('只补历史缺失周期，已有周期不重复发', () => {
    const currentWeek = startOfWeek(todayKey())
    const lastWeek = addDays(currentWeek, -7)
    const twoWeeksAgo = addDays(currentWeek, -14)
    const weekCheckins = (week: string, prefix: string) =>
      [0, 1, 2].map((offset) => makeCheckin(`${prefix}-${offset}`, addDays(week, offset)))
    const rule = makeRule({ id: 'rule_week_total', repeat: 'weekly', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        ...weekCheckins(twoWeeksAgo, 'old'),
        ...weekCheckins(lastWeek, 'last')
      ],
      awards: [makeAward('last-week', rule.id, addDays(lastWeek, 6), { period: lastWeek })]
    })

    const result = calibrateBadges(data)
    expect(result.added.map((award) => award.period)).toEqual([twoWeeksAgo])
    expect(result.revoked).toHaveLength(0)
    expect(calibrateBadges(result.data).added).toHaveLength(0)
  })

  it('跨年周仍按周一到周日统计', () => {
    withToday(2026, 1, 5, () => {
      const rule = makeRule({ id: 'rule_week_total', repeat: 'weekly', threshold: 3 })
      const data = makeData({
        rules: [rule],
        checkins: [
          makeCheckin('c1', '2025-12-29'),
          makeCheckin('c2', '2025-12-30'),
          makeCheckin('c3', '2025-12-31')
        ]
      })

      const result = calibrateBadges(data)
      expect(result.added).toHaveLength(1)
      expect(result.added[0]).toMatchObject({
        period: '2025-12-29',
        date: '2026-01-04'
      })
    })
  })

  it('跨年月份仍按自然月统计，并在月末记日期', () => {
    withToday(2026, 1, 5, () => {
      const rule = makeRule({ id: 'rule_month_total', repeat: 'monthly', threshold: 2 })
      const data = makeData({
        rules: [rule],
        checkins: [makeCheckin('c1', '2025-12-30'), makeCheckin('c2', '2025-12-31')]
      })

      const result = calibrateBadges(data)
      expect(result.added).toHaveLength(1)
      expect(result.added[0]).toMatchObject({
        period: '2025-12',
        date: '2025-12-31'
      })
    })
  })

  it('闰年 2 月按 29 日收尾', () => {
    withToday(2028, 3, 1, () => {
      const rule = makeRule({ id: 'rule_month_total', repeat: 'monthly', threshold: 1 })
      const data = makeData({
        rules: [rule],
        checkins: [makeCheckin('c1', '2028-02-29')]
      })

      const result = calibrateBadges(data)
      expect(result.added).toHaveLength(1)
      expect(result.added[0]).toMatchObject({
        period: '2028-02',
        date: '2028-02-29'
      })
    })
  })

  it('历史跨度超过 120 个周期时仍会检查当前周期', () => {
    withToday(2026, 12, 14, () => {
      const rule = makeRule({ id: 'rule_month_total', repeat: 'monthly', threshold: 1 })
      const data = makeData({
        rules: [rule],
        checkins: [
          makeCheckin('old', '2006-01-01'),
          makeCheckin('now', '2026-12-10')
        ]
      })

      const result = calibrateBadges(data)
      expect(result.added).toHaveLength(1)
      expect(result.added[0].period).toBe('2026-12')
    })
  })

  it('未来周期的打卡不会提前发勋章', () => {
    const currentWeek = startOfWeek(todayKey())
    const nextWeek = addDays(currentWeek, 7)
    const rule = makeRule({ id: 'rule_week_total', repeat: 'weekly', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: [
        makeCheckin('c1', nextWeek),
        makeCheckin('c2', addDays(nextWeek, 1)),
        makeCheckin('c3', addDays(nextWeek, 2))
      ]
    })

    expect(calibrateBadges(data).added).toHaveLength(0)
  })

  it('补签只修连续天数，不计入累计打卡', () => {
    const repair = { ...makeCheckin('repair', todayKey()), repair: true }
    const totalRule = makeRule({ id: 'rule_total', type: 'total', threshold: 1 })
    const streakRule = makeRule({ id: 'rule_streak', type: 'streak', threshold: 1 })
    const data = makeData({ rules: [totalRule, streakRule], checkins: [repair] })

    const result = calibrateBadges(data)
    expect(result.added.map((award) => award.ruleId)).toEqual(['rule_streak'])
  })

  it('自动发放的零花钱不计入记账类勋章', () => {
    const entry = { ...makeLedger('l1', todayKey()), allowanceId: 'allowance_1' }
    const countRule = makeRule({ id: 'rule_ledger', type: 'ledgerCount', threshold: 1 })
    const streakRule = makeRule({ id: 'rule_ledger_streak', type: 'ledgerStreak', threshold: 1 })
    const data = makeData({ rules: [countRule, streakRule], ledger: [entry] })

    expect(calibrateBadges(data).added).toHaveLength(0)
  })

  it('只有记账记录时也能补发月周期勋章', () => {
    const previous = previousMonthKey(todayKey())
    const rule = makeRule({
      id: 'rule_month_ledger',
      type: 'ledgerCount',
      repeat: 'monthly',
      threshold: 1
    })
    const data = makeData({
      rules: [rule],
      ledger: [makeLedger('l1', `${previous}-15`)]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0]).toMatchObject({
      period: previous,
      date: endOfMonth(previous)
    })
  })

  it('历史连续记账按首次达标那天记日期', () => {
    const end = addDays(todayKey(), -10)
    const rule = makeRule({ id: 'rule_ledger_streak', type: 'ledgerStreak', threshold: 3 })
    const data = makeData({
      rules: [rule],
      ledger: [
        makeLedger('l1', addDays(end, -2)),
        makeLedger('l2', addDays(end, -1)),
        makeLedger('l3', end)
      ]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0].date).toBe(end)
  })

  it('历史连续作品周按首次达标那一周记日期', () => {
    const currentWeek = startOfWeek(todayKey())
    const weeks = [-4, -3, -2].map((offset) => addDays(currentWeek, offset * 7))
    const rule = makeRule({ id: 'rule_work_weeks', type: 'workWeeks', threshold: 3 })
    const data = makeData({
      rules: [rule],
      checkins: weeks.map((week, index) =>
        makeCheckin(`w${index}`, week, 'act_work')
      )
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0].date).toBe(weeks[2])
  })

  it('多个孩子之间不会串发勋章', () => {
    const other = 'child_other'
    const rule = makeRule({ id: 'rule_total', type: 'total', threshold: 2 })
    const data = makeData({
      children: [
        { id: CHILD, name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' },
        { id: other, name: '小月', avatar: '🌙', color: '#888888', createdAt: '2026-01-01' }
      ],
      rules: [rule],
      checkins: [
        { ...makeCheckin('c1', todayKey()), childId: other },
        { ...makeCheckin('c2', todayKey()), childId: other }
      ]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(1)
    expect(result.added[0].childId).toBe(other)
  })

  it('停用规则不补发新勋章，也不收回历史勋章', () => {
    const rule = makeRule({ id: 'rule_off', type: 'total', threshold: 1, enabled: false })
    const existing = makeAward('old', rule.id, todayKey())
    const data = makeData({
      rules: [rule],
      checkins: [makeCheckin('c1', todayKey())],
      awards: [existing]
    })

    const result = calibrateBadges(data)
    expect(result.added).toHaveLength(0)
    expect(result.revoked).toHaveLength(0)
    expect(result.data.awards).toHaveLength(1)
  })

  it('等级勋章只补到实际达到的等级，不跳级', () => {
    const rule = makeRule({
      id: 'rule_level',
      type: 'activity',
      activityId: 'act_read',
      threshold: 5,
      levels: [1, 3, 5]
    })
    const data = makeData({
      rules: [rule],
      checkins: [0, 1, 2, 3].map((offset) =>
        makeCheckin(`c${offset}`, todayKey())
      )
    })

    const result = calibrateBadges(data)
    expect(result.added.map((award) => award.level)).toEqual([1, 2])
    expect(result.added.map((award) => award.medals)).toEqual([1, 2])
  })

  it('空数据不报错，也没有补发或收回', () => {
    const result = calibrateBadges(makeData({ rules: [], checkins: [], awards: [] }))
    expect(result.added).toHaveLength(0)
    expect(result.revoked).toHaveLength(0)
  })
})

describe('豁免日不断连续天数', () => {
  const today = todayKey()
  const d1 = addDays(today, -1)
  const d2 = addDays(today, -2)
  const d3 = addDays(today, -3)

  function makeExemption(startDate: string, endDate: string): DayExemption {
    return {
      id: 'exempt_streak',
      childId: CHILD,
      startDate,
      endDate,
      kind: 'trip',
      scope: 'all',
      createdBy: 'parent',
      createdAt: `${startDate}T08:00:00.000Z`
    }
  }

  it('中间的豁免日跳过不加也不算断', () => {
    const data = makeData({
      checkins: [makeCheckin('c_today', today), makeCheckin('c_d2', d2), makeCheckin('c_d3', d3)],
      dayExemptions: [makeExemption(d1, d1)]
    })
    expect(currentStreak(data, CHILD)).toBe(3)
  })

  it('没有豁免时昨天缺卡就断在今天', () => {
    const data = makeData({
      checkins: [makeCheckin('c_today', today), makeCheckin('c_d2', d2), makeCheckin('c_d3', d3)]
    })
    expect(currentStreak(data, CHILD)).toBe(1)
  })

  it('单项豁免不算整日放过，仍会中断', () => {
    const data = makeData({
      checkins: [makeCheckin('c_today', today), makeCheckin('c_d2', d2)],
      dayExemptions: [{ ...makeExemption(d1, d1), scope: 'activity:act_read' }]
    })
    expect(currentStreak(data, CHILD)).toBe(1)
  })
})
