import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import { earnStudyStarEnergy } from './starEnergyEarn'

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

describe('earnStudyStarEnergy 学习产出接线', () => {
  it('首次完成的学习事件产出 1 点，写入状态与流水', () => {
    const outcome = earnStudyStarEnergy(baseData(), {
      childId: CHILD,
      kind: 'studyHomework',
      sourceId: 'hw1',
      today: '2026-12-22'
    })
    expect(outcome.earned).toBe(1)
    expect(outcome.reason).toBeUndefined()
    expect(outcome.data.starEnergyStates?.[0].starEnergy).toBe(1)
    expect(outcome.data.starEnergyLogs).toHaveLength(1)
    expect(outcome.data.starEnergyLogs?.[0].sourceId).toBe('hw1')
  })

  it('同一来源事件重放命中幂等，不重复发奖', () => {
    let data = baseData()
    data = earnStudyStarEnergy(data, { childId: CHILD, kind: 'studyHomework', sourceId: 'hw1', today: '2026-12-22' }).data
    const again = earnStudyStarEnergy(data, { childId: CHILD, kind: 'studyHomework', sourceId: 'hw1', today: '2026-12-22' })
    expect(again.earned).toBe(0)
    expect(again.reason).toBe('duplicate')
    expect(again.data.starEnergyStates?.[0].starEnergy).toBe(1)
    expect(again.data.starEnergyLogs).toHaveLength(1)
  })

  it('达到总日限 5 后不再发奖，后续事件返回 daily-cap', () => {
    let data = baseData()
    const plan = [
      { kind: 'studyHomework', sourceId: 'hw1' },
      { kind: 'studyHomework', sourceId: 'hw2' },
      { kind: 'studyKnowledge', sourceId: 'k1' },
      { kind: 'studyKnowledge', sourceId: 'k2' },
      { kind: 'studyScores', sourceId: 'sc1' }
    ] as const
    for (const item of plan) {
      data = earnStudyStarEnergy(data, { childId: CHILD, kind: item.kind, sourceId: item.sourceId, today: '2026-12-22' }).data
    }
    const capped = earnStudyStarEnergy(data, { childId: CHILD, kind: 'reciteAttempts', sourceId: 'rc1', today: '2026-12-22' })
    expect(capped.earned).toBe(0)
    expect(capped.reason).toBe('daily-cap')
    expect(capped.data.starEnergyStates?.[0].starEnergy).toBe(5)
  })

  it('规则非法或缺省时回落默认规则', () => {
    const data = baseData({
      settings: { ...DEFAULT_SETTINGS, starEnergy: { dailyCap: -3, kinds: {} } as never }
    })
    const outcome = earnStudyStarEnergy(data, { childId: CHILD, kind: 'studyScores', sourceId: 'sc1', today: '2026-12-22' })
    expect(outcome.earned).toBe(1)
  })
})
