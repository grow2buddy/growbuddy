import { describe, expect, it } from 'vitest'
import type { Activity, LedgerEntry } from '@shared/types'
import {
  findLedgerTriggerActivity,
  formatMoney,
  formatMoneyCN,
  groupLedgerByDate,
  ledgerEntriesOf,
  ledgerStreak,
  ledgerSummary,
  monthSummary,
  parseMoney,
  sortLedger,
  weekCount
} from './ledger'

const TODAY = '2026-11-16'

function entry(patch: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'ledger_1',
    childId: 'child_1',
    direction: 'income',
    amount: 500,
    note: '零花钱',
    date: TODAY,
    at: '2026-11-16T10:00:00.000Z',
    by: 'child',
    ...patch
  }
}

function activity(patch: Partial<Activity> = {}): Activity {
  return {
    id: 'act_ledger_income',
    name: '记一笔收入',
    emoji: '💰',
    category: 'habit',
    type: 'behavior',
    weeklyGoal: 2,
    ledgerTrigger: 'income',
    ...patch
  }
}

describe('金额解析与格式化', () => {
  it('解析合法金额为分', () => {
    expect(parseMoney('5')).toBe(500)
    expect(parseMoney('5.5')).toBe(550)
    expect(parseMoney('5.55')).toBe(555)
    expect(parseMoney('0.01')).toBe(1)
    expect(parseMoney('9999.99')).toBe(999999)
    expect(parseMoney(' 12 ')).toBe(1200)
  })

  it('拒绝非法金额', () => {
    for (const input of ['', '0', '0.00', '-1', '5.555', '10000', 'abc', '.5', '1.2.3']) {
      expect(parseMoney(input)).toBeNull()
    }
  })

  it('格式化分', () => {
    expect(formatMoney(500)).toBe('5.00')
    expect(formatMoney(0)).toBe('0.00')
    expect(formatMoney(123456)).toBe('1234.56')
    expect(formatMoneyCN(500)).toBe('¥5.00')
    expect(formatMoneyCN(999999)).toBe('¥9999.99')
  })

  it('格式化异常值不会产生 NaN 或负数', () => {
    expect(formatMoney(-100)).toBe('0.00')
    expect(formatMoney(Number.NaN)).toBe('0.00')
    expect(formatMoney(Number.POSITIVE_INFINITY)).toBe('0.00')
    expect(formatMoney(1234.6)).toBe('12.35')
  })

  it('解析一位小数、前导零与首尾空格', () => {
    expect(parseMoney('1.0')).toBe(100)
    expect(parseMoney('0001')).toBe(100)
    expect(parseMoney(' 0.1 ')).toBe(10)
    expect(parseMoney('9999')).toBe(999900)
  })

  it('拒绝超出位数、千分位与全角数字', () => {
    for (const input of ['00000', '9999.995', '1,000', '１２', '1.', '   ']) {
      expect(parseMoney(input)).toBeNull()
    }
  })
})

describe('账目汇总', () => {
  const entries = [
    entry({ id: 'a', direction: 'income', amount: 1000, date: '2026-11-16' }),
    entry({ id: 'b', direction: 'expense', amount: 300, date: '2026-11-16' }),
    entry({ id: 'c', direction: 'income', amount: 200, date: '2026-10-20' })
  ]

  it('统计总收入、总支出与结余', () => {
    expect(ledgerSummary(entries)).toEqual({ income: 1200, expense: 300, balance: 900 })
    expect(ledgerSummary([])).toEqual({ income: 0, expense: 0, balance: 0 })
  })

  it('按月份统计', () => {
    expect(monthSummary(entries, '2026-11')).toEqual({ income: 1000, expense: 300, count: 2 })
    expect(monthSummary(entries, '2026-10')).toEqual({ income: 200, expense: 0, count: 1 })
    expect(monthSummary(entries, '2026-09')).toEqual({ income: 0, expense: 0, count: 0 })
  })

  it('统计本周笔数', () => {
    const week = [
      entry({ id: 'mon', date: '2026-11-16' }),
      entry({ id: 'sun', date: '2026-11-22' }),
      entry({ id: 'next', date: '2026-11-23' }),
      entry({ id: 'prev', date: '2026-11-15' })
    ]
    expect(weekCount(week, TODAY)).toBe(2)
    expect(weekCount([], TODAY)).toBe(0)
  })
})

describe('连续记账天数', () => {
  it('今天有记录从今天开始数', () => {
    const entries = [
      entry({ id: '1', date: '2026-11-16' }),
      entry({ id: '2', date: '2026-11-15' }),
      entry({ id: '3', date: '2026-11-14' }),
      entry({ id: '4', date: '2026-11-12' })
    ]
    expect(ledgerStreak(entries, TODAY)).toBe(3)
  })

  it('今天没记但从昨天开始也计入', () => {
    const entries = [entry({ id: '1', date: '2026-11-15' }), entry({ id: '2', date: '2026-11-14' })]
    expect(ledgerStreak(entries, TODAY)).toBe(2)
  })

  it('中断或空账本返回 0', () => {
    expect(ledgerStreak([entry({ id: '1', date: '2026-11-13' })], TODAY)).toBe(0)
    expect(ledgerStreak([], TODAY)).toBe(0)
  })

  it('同一天多笔只算一天', () => {
    const entries = [
      entry({ id: '1', date: '2026-11-16' }),
      entry({ id: '2', date: '2026-11-16' }),
      entry({ id: '3', date: '2026-11-15' })
    ]
    expect(ledgerStreak(entries, TODAY)).toBe(2)
  })
})

describe('排序与分组', () => {
  const entries = [
    entry({ id: 'a', amount: 500, date: '2026-11-15', at: '2026-11-15T08:00:00.000Z' }),
    entry({ id: 'b', direction: 'expense', amount: 300, date: '2026-11-16', at: '2026-11-16T09:00:00.000Z' }),
    entry({ id: 'c', amount: 1000, date: '2026-11-16', at: '2026-11-16T10:00:00.000Z' })
  ]

  it('按日期与时间倒序', () => {
    expect(sortLedger(entries).map((item) => item.id)).toEqual(['c', 'b', 'a'])
  })

  it('按日期分组并统计当日收支', () => {
    const groups = groupLedgerByDate(entries)
    expect(groups.map((group) => group.date)).toEqual(['2026-11-16', '2026-11-15'])
    expect(groups[0]).toMatchObject({ income: 1000, expense: 300 })
    expect(groups[0].entries.map((item) => item.id)).toEqual(['c', 'b'])
    expect(groups[1]).toMatchObject({ income: 500, expense: 0 })
  })
})

describe('按孩子筛选', () => {
  it('只返回指定孩子的账目', () => {
    const entries = [
      entry({ id: 'a', childId: 'child_1' }),
      entry({ id: 'b', childId: 'child_2' }),
      entry({ id: 'c', childId: 'child_1' })
    ]
    expect(ledgerEntriesOf(entries, 'child_1').map((item) => item.id)).toEqual(['a', 'c'])
    expect(ledgerEntriesOf(entries, 'child_3')).toEqual([])
  })
})

describe('跨月与跨年边界', () => {
  const entries = [
    entry({ id: 'dec', date: '2025-12-31', amount: 100 }),
    entry({ id: 'jan1', date: '2026-01-01', amount: 200 }),
    entry({ id: 'jan2', date: '2026-01-02', amount: 300 })
  ]

  it('月份按 YYYY-MM 精确归属', () => {
    expect(monthSummary(entries, '2025-12')).toEqual({ income: 100, expense: 0, count: 1 })
    expect(monthSummary(entries, '2026-01')).toEqual({ income: 500, expense: 0, count: 2 })
  })

  it('跨年的一周仍按周一到周日统计', () => {
    expect(weekCount(entries, '2026-01-01')).toBe(3)
    expect(weekCount(entries, '2026-01-04')).toBe(3)
    expect(weekCount(entries, '2026-01-05')).toBe(0)
  })

  it('连续记账可跨年累计', () => {
    expect(ledgerStreak(entries, '2026-01-02')).toBe(3)
  })
})

describe('排序与分组边界', () => {
  it('排序不修改传入数组', () => {
    const entries = [
      entry({ id: 'old', date: '2026-11-15' }),
      entry({ id: 'new', date: '2026-11-16' })
    ]
    const sorted = sortLedger(entries)
    expect(sorted.map((item) => item.id)).toEqual(['new', 'old'])
    expect(entries.map((item) => item.id)).toEqual(['old', 'new'])
  })

  it('空数组分组返回空结果', () => {
    expect(groupLedgerByDate([])).toEqual([])
  })
})

describe('内置记账项目匹配', () => {
  it('按方向匹配对应项目', () => {
    const activities = [activity(), activity({ id: 'act_ledger_expense', name: '记一笔支出', emoji: '🧾', ledgerTrigger: 'expense' })]
    expect(findLedgerTriggerActivity(activities, 'income')?.id).toBe('act_ledger_income')
    expect(findLedgerTriggerActivity(activities, 'expense')?.id).toBe('act_ledger_expense')
  })

  it('跳过归档项目', () => {
    const activities = [activity({ archived: true })]
    expect(findLedgerTriggerActivity(activities, 'income')).toBeUndefined()
  })

  it('没有匹配项目时返回 undefined', () => {
    expect(findLedgerTriggerActivity([activity()], 'expense')).toBeUndefined()
  })

  it('忽略未配置触发方向的普通项目，并返回第一个匹配项', () => {
    const activities = [
      activity({ id: 'act_normal', ledgerTrigger: undefined }),
      activity({ id: 'act_first' }),
      activity({ id: 'act_second' })
    ]
    expect(findLedgerTriggerActivity(activities, 'income')?.id).toBe('act_first')
  })
})
