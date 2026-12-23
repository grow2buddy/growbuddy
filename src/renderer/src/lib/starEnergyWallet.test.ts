import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import { earnStudyStarEnergy } from './starEnergyEarn'
import { spendStarEnergy, refundStarEnergy, findSpendLogId } from './starEnergyWallet'

function baseData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 32,
    children: [],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: null,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  }
}

const CHILD = 'c1'

function earn(data: AppData, sourceId: string): AppData {
  return earnStudyStarEnergy(data, {
    childId: CHILD,
    kind: 'studyHomework',
    sourceId,
    today: '2026-12-22'
  }).data
}

describe('spendStarEnergy 星能扣款', () => {
  it('余额充足时扣款并写 spend 流水，返回流水 id', () => {
    let data = baseData()
    data = earn(earn(data, 'hw1'), 'hw2')
    const out = spendStarEnergy(data, { childId: CHILD, sourceKind: 'reward', sourceId: 'r1', amount: 1 })
    expect(out.ok).toBe(true)
    expect(out.insufficient).toBeUndefined()
    expect(out.spendLogId).toBeTruthy()
    expect(out.data.starEnergyStates?.[0].starEnergy).toBe(1)
    expect(out.data.starEnergyLogs?.at(-1)?.direction).toBe('spend')
  })

  it('余额不足时原样返回，不透支', () => {
    const out = spendStarEnergy(baseData(), { childId: CHILD, sourceKind: 'reward', sourceId: 'r1', amount: 1 })
    expect(out.ok).toBe(false)
    expect(out.insufficient).toBe(true)
    expect(out.data.starEnergyStates ?? []).toEqual([])
  })
})

describe('refundStarEnergy 星能退款', () => {
  it('按成交快照返还并回填原扣款流水 id', () => {
    let data = baseData()
    data = earn(earn(data, 'hw1'), 'hw2')
    const spent = spendStarEnergy(data, { childId: CHILD, sourceKind: 'reward', sourceId: 'r1', amount: 1 })
    const relatedLogId = findSpendLogId(spent.data, 'reward', 'r1')
    expect(relatedLogId).toBe(spent.spendLogId)
    const refunded = refundStarEnergy(spent.data, {
      childId: CHILD,
      sourceKind: 'reward',
      sourceId: 'r1',
      amount: 1,
      relatedLogId
    })
    expect(refunded.starEnergyStates?.[0].starEnergy).toBe(2)
    const last = refunded.starEnergyLogs?.at(-1)
    expect(last?.direction).toBe('refund')
    expect(last?.relatedLogId).toBe(relatedLogId)
  })
})
