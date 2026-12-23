import { describe, expect, it } from 'vitest'
import {
  DEFAULT_STAR_ENERGY_RULES,
  applyEarnStarEnergy,
  applyRefundStarEnergy,
  applySpendStarEnergy,
  normalizeStarEnergyLogs,
  normalizeStarEnergyRules,
  normalizeStarEnergyState,
  normalizeStarEnergyStates,
  rollDayIfNeeded,
  starEnergyBalance
} from './starEnergy'
import type { StarEnergyRules, StarEnergyState } from './types'

const TODAY = '2026-12-21'
const rules: StarEnergyRules = DEFAULT_STAR_ENERGY_RULES

function stateOf(states: StarEnergyState[], childId: string): StarEnergyState | undefined {
  return states.find((s) => s.childId === childId)
}

describe('规范化', () => {
  it('缺省规则与默认值一致', () => {
    expect(normalizeStarEnergyRules(undefined)).toEqual(DEFAULT_STAR_ENERGY_RULES)
  })

  it('非法点数 / 负数 / 非整数回落默认值', () => {
    const normalized = normalizeStarEnergyRules({
      dailyCap: 'x',
      kinds: {
        studyHomework: { points: -3, dailyLimit: 1.7 },
        studyKnowledge: { points: 2, dailyLimit: 0 },
        studyScores: { points: 1, dailyLimit: 1 },
        reciteAttempts: { points: 1, dailyLimit: 1 }
      }
    })
    expect(normalized.dailyCap).toBe(5)
    expect(normalized.kinds.studyHomework.points).toBe(1)
    expect(normalized.kinds.studyHomework.dailyLimit).toBe(2)
    expect(normalized.kinds.studyKnowledge.dailyLimit).toBe(0)
  })

  it('状态缺字段补默认，跨日计数被重置', () => {
    const state = normalizeStarEnergyState(
      { childId: 'c1', starEnergy: 7, starEnergyDate: '2026-12-20', starEnergyEarnedToday: 5 },
      'c1',
      TODAY
    )
    expect(state.starEnergy).toBe(7)
    expect(state.starEnergyDate).toBe(TODAY)
    expect(state.starEnergyEarnedToday).toBe(0)
  })

  it('状态数组按孩子去重', () => {
    const states = normalizeStarEnergyStates(
      [
        { childId: 'c1', starEnergy: 2 },
        { childId: 'c1', starEnergy: 9 },
        { childId: 'c2', starEnergy: 3 }
      ],
      TODAY
    )
    expect(states).toHaveLength(2)
    expect(starEnergyBalance(states, 'c1')).toBe(2)
  })

  it('流水过滤非法项', () => {
    const logs = normalizeStarEnergyLogs([
      { id: 'l1', childId: 'c1', sourceKind: 'studyHomework', sourceId: 'h1', amount: 1, date: TODAY, at: '' },
      null,
      { id: 'l2', childId: 'c1', sourceKind: 'reward', sourceId: 'r1', amount: 0 },
      { id: '', childId: 'c1', sourceKind: 'reward', sourceId: 'r1', amount: 1 }
    ])
    expect(logs).toHaveLength(1)
    expect(logs[0].id).toBe('l1')
  })
})

describe('学习产出', () => {
  it('四类动作首次发奖，余额与计数同增', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    const kinds = ['studyHomework', 'studyKnowledge', 'studyScores', 'reciteAttempts'] as const
    for (const kind of kinds) {
      const res = applyEarnStarEnergy(states, logs, { childId: 'c1', kind, sourceId: `${kind}-1`, rules, today: TODAY })
      states = res.states
      logs = res.logs
      expect(res.earned).toBe(1)
    }
    expect(starEnergyBalance(states, 'c1')).toBe(4)
    expect(stateOf(states, 'c1')?.starEnergyEarnedToday).toBe(4)
    expect(logs.filter((l) => l.direction === 'earn')).toHaveLength(4)
  })

  it('同一来源重放不重复发奖（幂等）', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    const first = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h1', rules, today: TODAY })
    states = first.states
    logs = first.logs
    const second = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h1', rules, today: TODAY })
    expect(second.reason).toBe('duplicate')
    expect(second.earned).toBe(0)
    expect(starEnergyBalance(states, 'c1')).toBe(1)
  })

  it('分类日限：作业最多 2 条，第 3 条被拦', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    for (let i = 1; i <= 3; i += 1) {
      const res = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: `h${i}`, rules, today: TODAY })
      states = res.states
      logs = res.logs
    }
    expect(stateOf(states, 'c1')?.starEnergyEarnedByKind.studyHomework).toBe(2)
    expect(starEnergyBalance(states, 'c1')).toBe(2)
  })

  it('总日限 5：达到后不再发奖', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    // 作业 2 + 复习 2 + 成绩 1 = 5
    const plan: Array<[typeof rules.kinds extends infer K ? keyof typeof rules.kinds : never, string]> = [
      ['studyHomework', 'h1'],
      ['studyHomework', 'h2'],
      ['studyKnowledge', 'k1'],
      ['studyKnowledge', 'k2'],
      ['studyScores', 's1'],
      ['reciteAttempts', 'r1']
    ]
    for (const [kind, sourceId] of plan) {
      const res = applyEarnStarEnergy(states, logs, { childId: 'c1', kind, sourceId, rules, today: TODAY })
      states = res.states
      logs = res.logs
    }
    expect(starEnergyBalance(states, 'c1')).toBe(5)
    const last = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'reciteAttempts', sourceId: 'r2', rules, today: TODAY })
    expect(last.reason).toBe('daily-cap')
    expect(last.earned).toBe(0)
  })

  it('跨日重置当日计数，余额保留', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    const first = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h1', rules, today: TODAY })
    states = first.states
    logs = first.logs
    const nextDay = '2026-12-22'
    const second = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h2', rules, today: nextDay })
    expect(second.earned).toBe(1)
    expect(starEnergyBalance(second.states, 'c1')).toBe(2)
    expect(stateOf(second.states, 'c1')?.starEnergyEarnedToday).toBe(1)
  })

  it('rollDayIfNeeded 不清余额', () => {
    const state = normalizeStarEnergyState({ childId: 'c1', starEnergy: 9, starEnergyDate: '2026-12-20', starEnergyEarnedToday: 5 }, 'c1', TODAY)
    const rolled = rollDayIfNeeded(state, TODAY)!
    expect(rolled.starEnergy).toBe(9)
    expect(rolled.starEnergyEarnedToday).toBe(0)
  })
})

describe('扣款与退款', () => {
  it('余额充足扣款，写 spend 流水', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    const earned = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h1', rules, today: TODAY })
    states = earned.states
    logs = earned.logs
    const spend = applySpendStarEnergy(states, logs, { childId: 'c1', sourceKind: 'petCare', sourceId: 'care1', amount: 1, today: TODAY })
    expect(spend.ok).toBe(true)
    expect(starEnergyBalance(spend.states, 'c1')).toBe(0)
    expect(spend.logs.at(-1)?.direction).toBe('spend')
  })

  it('余额不足不扣、不透支', () => {
    const states: StarEnergyState[] = [normalizeStarEnergyState({ childId: 'c1', starEnergy: 1 }, 'c1', TODAY)]
    const spend = applySpendStarEnergy(states, [], { childId: 'c1', sourceKind: 'reward', sourceId: 'r1', amount: 2, today: TODAY })
    expect(spend.ok).toBe(false)
    expect(spend.insufficient).toBe(true)
    expect(starEnergyBalance(spend.states, 'c1')).toBe(1)
  })

  it('退款返还余额并关联原 spend 流水，不计入当日产出', () => {
    let states: StarEnergyState[] = []
    let logs: ReturnType<typeof normalizeStarEnergyLogs> = []
    const earned = applyEarnStarEnergy(states, logs, { childId: 'c1', kind: 'studyHomework', sourceId: 'h1', rules, today: TODAY })
    states = earned.states
    logs = earned.logs
    const spend = applySpendStarEnergy(states, logs, { childId: 'c1', sourceKind: 'reward', sourceId: 'r1', amount: 1, today: TODAY })
    states = spend.states
    logs = spend.logs
    const spendLog = spend.logs.at(-1)!
    const refund = applyRefundStarEnergy(states, logs, {
      childId: 'c1',
      sourceKind: 'reward',
      sourceId: 'r1',
      amount: 1,
      relatedLogId: spendLog.id,
      today: TODAY
    })
    expect(refund.ok).toBe(true)
    expect(starEnergyBalance(refund.states, 'c1')).toBe(1)
    expect(refund.logs.at(-1)?.relatedLogId).toBe(spendLog.id)
    expect(stateOf(refund.states, 'c1')?.starEnergyEarnedToday).toBe(1)
  })

  it('非法金额扣款 / 退款被拒绝', () => {
    const states: StarEnergyState[] = [normalizeStarEnergyState({ childId: 'c1', starEnergy: 5 }, 'c1', TODAY)]
    expect(applySpendStarEnergy(states, [], { childId: 'c1', sourceKind: 'reward', sourceId: 'r', amount: 0, today: TODAY }).ok).toBe(false)
    expect(applyRefundStarEnergy(states, [], { childId: 'c1', sourceKind: 'reward', sourceId: 'r', amount: -2, relatedLogId: 'x', today: TODAY }).ok).toBe(false)
  })
})
