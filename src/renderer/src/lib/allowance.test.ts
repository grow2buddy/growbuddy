import { describe, expect, it } from 'vitest'
import type { AppData, LedgerAllowance, LedgerEntry } from '@shared/types'
import {
  allowancePeriodDays,
  allowanceStatusOf,
  settleAllowances
} from './allowance'
import { DEFAULT_SETTINGS, DEFAULT_TIMER_PRESETS } from './seed'

const CHILD = 'child_test'

function makeLedger(id: string, date: string): LedgerEntry {
  return {
    id,
    childId: CHILD,
    direction: 'income',
    amount: 100,
    note: '零花钱',
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'child'
  }
}

function makeRule(overrides: Partial<LedgerAllowance> = {}): LedgerAllowance {
  return {
    id: 'allowance_1',
    childId: CHILD,
    enabled: true,
    period: 'weekly',
    amount: 1000,
    requireStreak: false,
    startDate: '2026-11-09',
    lastSettledPeriod: '2026-11-09',
    updatedAt: '2026-11-09T08:00:00.000Z',
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 18,
    children: [{ id: CHILD, name: '小星', avatar: '🦊', color: 'mint', createdAt: '2026-01-01' }],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    ledgerAllowances: [],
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

describe('零花钱自动发放', () => {
  it('每周规则在新的一周结算上一周', () => {
    const data = makeData({ ledgerAllowances: [makeRule()] })
    const result = settleAllowances(data, '2026-11-23')

    expect(result.grants).toHaveLength(1)
    expect(result.grants[0]).toMatchObject({ childId: CHILD, amount: 1000, period: 'weekly' })
    expect(result.data.ledger).toHaveLength(1)
    expect(result.data.ledger[0]).toMatchObject({
      direction: 'income',
      amount: 1000,
      date: '2026-11-23',
      allowanceId: 'allowance_1'
    })
    expect(result.data.ledger[0].note).toContain('11月16日')
    expect(result.data.ledgerAllowances?.[0].lastSettledPeriod).toBe('2026-11-16')
  })

  it('同一周期不会重复发放', () => {
    const data = makeData({ ledgerAllowances: [makeRule()] })
    const first = settleAllowances(data, '2026-11-23')
    const second = settleAllowances(first.data, '2026-11-23')

    expect(first.grants).toHaveLength(1)
    expect(second.grants).toHaveLength(0)
    expect(second.data.ledger).toHaveLength(1)
  })

  it('记满 minRecords 次才发放，默认 2 次', () => {
    const enough = makeData({
      ledgerAllowances: [makeRule({ requireStreak: true, startDate: '2026-11-16' })],
      ledger: [makeLedger('l1', '2026-11-16'), makeLedger('l2', '2026-11-18')]
    })
    expect(settleAllowances(enough, '2026-11-23').grants).toHaveLength(1)

    const onlyOne = makeData({
      ledgerAllowances: [makeRule({ requireStreak: true, startDate: '2026-11-16' })],
      ledger: [makeLedger('l1', '2026-11-16')]
    })
    const skipped = settleAllowances(onlyOne, '2026-11-23')
    expect(skipped.grants).toHaveLength(0)
    // 未达标也推进结算点：错过的周期不补发
    expect(skipped.data.ledgerAllowances?.[0].lastSettledPeriod).toBe('2026-11-16')
    expect(skipped.data.ledger).toHaveLength(1)
  })

  it('达标次数可以配置为 3 次', () => {
    const two = makeData({
      ledgerAllowances: [
        makeRule({ requireStreak: true, startDate: '2026-11-16', minRecords: 3 })
      ],
      ledger: [makeLedger('l1', '2026-11-16'), makeLedger('l2', '2026-11-17')]
    })
    expect(settleAllowances(two, '2026-11-23').grants).toHaveLength(0)

    const three = {
      ...two,
      ledger: [...two.ledger, makeLedger('l3', '2026-11-19')]
    }
    expect(settleAllowances(three, '2026-11-23').grants).toHaveLength(1)
  })

  it('自动发放的账目不参与达标统计', () => {
    const data = makeData({
      ledgerAllowances: [makeRule({ requireStreak: true, startDate: '2026-11-16' })],
      ledger: [makeLedger('l1', '2026-11-16')]
    })
    const autoEntry: LedgerEntry = {
      ...makeLedger('auto', '2026-11-17'),
      allowanceId: 'allowance_1'
    }
    const result = settleAllowances(
      { ...data, ledger: [...data.ledger, autoEntry] },
      '2026-11-23'
    )

    expect(result.grants).toHaveLength(0)
  })

  it('规则生效前的周期不发放', () => {
    const days = allowancePeriodDays('weekly', '2026-11-16')
    const data = makeData({
      ledgerAllowances: [
        makeRule({ requireStreak: true, startDate: '2026-11-19', lastSettledPeriod: '2026-11-09' })
      ],
      ledger: days.map((day, index) => makeLedger(`l${index}`, day))
    })
    const result = settleAllowances(data, '2026-11-23')

    expect(result.grants).toHaveLength(0)
    expect(result.data.ledgerAllowances?.[0].lastSettledPeriod).toBe('2026-11-16')
  })

  it('每月规则在月初结算上个月', () => {
    const data = makeData({
      ledgerAllowances: [
        makeRule({ period: 'monthly', lastSettledPeriod: '2026-10', startDate: '2026-10-01' })
      ]
    })
    const result = settleAllowances(data, '2026-12-01')

    expect(result.grants).toHaveLength(1)
    expect(result.data.ledger[0].note).toContain('2026年11月')
    expect(result.data.ledgerAllowances?.[0].lastSettledPeriod).toBe('2026-11')
  })

  it('停用的规则不发放', () => {
    const data = makeData({ ledgerAllowances: [makeRule({ enabled: false })] })
    expect(settleAllowances(data, '2026-11-23').grants).toHaveLength(0)
  })

  it('展示本周期进度与下次发放日期', () => {
    const data = makeData({
      ledgerAllowances: [makeRule({ requireStreak: true, startDate: '2026-11-16' })],
      ledger: [
        makeLedger('l1', '2026-11-16'),
        makeLedger('l2', '2026-11-17'),
        makeLedger('l3', '2026-11-18')
      ]
    })
    const status = allowanceStatusOf(data, CHILD, '2026-11-20')

    expect(status).toMatchObject({
      recorded: 3,
      required: 2,
      total: 7,
      qualified: true,
      remaining: 0,
      nextGrantDate: '2026-11-23'
    })
  })

  it('上一周期没达标时给出未发放原因', () => {
    const data = makeData({
      ledgerAllowances: [
        makeRule({
          requireStreak: true,
          startDate: '2026-11-16',
          lastSettledPeriod: '2026-11-16'
        })
      ],
      ledger: [makeLedger('l1', '2026-11-16')]
    })
    const status = allowanceStatusOf(data, CHILD, '2026-11-24')

    expect(status?.lastPeriod).toMatchObject({
      period: '2026-11-16',
      recorded: 1,
      required: 2,
      granted: false
    })
  })

  it('没有规则或已停用时没有展示状态', () => {
    expect(allowanceStatusOf(makeData(), CHILD, '2026-11-20')).toBeNull()
    expect(
      allowanceStatusOf(
        makeData({ ledgerAllowances: [makeRule({ enabled: false })] }),
        CHILD,
        '2026-11-20'
      )
    ).toBeNull()
  })
})
