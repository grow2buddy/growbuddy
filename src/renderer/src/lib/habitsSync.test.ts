import { describe, expect, it } from 'vitest'
import type { HabitObservation } from '@shared/types'
import { buildHabitObservation, createPresetRules, HABIT_DEFAULT_SETTINGS } from '@shared/habits'
import { applyHabitCreateOp, applyHabitRevokeBatchOp, applyHabitRuleToggleOp, applyHabitSignalOp } from '@shared/sync/applyHabitOp'
import { createSeedData } from './seed'

const AT = '2026-12-05T10:00:00.000Z'

function seed() {
  const data = createSeedData()
  return {
    ...data,
    habitRules: createPresetRules(AT),
    habitObservations: [] as HabitObservation[],
    settings: { ...data.settings, habit: { ...HABIT_DEFAULT_SETTINGS } }
  }
}

function observation(id = 'h1'): HabitObservation {
  return buildHabitObservation({
    id,
    childId: 'child_xiaoxing',
    title: '袜子乱丢',
    expectedAction: '放进脏衣篮',
    weight: 1,
    at: AT,
    location: '卧室'
  })
}

describe('桌面端接收手机习惯操作', () => {
  it('创建落库且状态强制为待修复', () => {
    const data = seed()
    const dirty = { ...observation(), status: 'repaired' as const }
    const outcome = applyHabitCreateOp(data, dirty)
    expect(outcome.changed).toBe(true)
    expect(outcome.data.habitObservations?.[0].status).toBe('pending_repair')
    expect(outcome.data.habitObservations?.[0].location).toBe('卧室')
  })

  it('同一 id 重试视为重复，不重复落库', () => {
    const data = seed()
    const first = applyHabitCreateOp(data, observation())
    const second = applyHabitCreateOp(first.data, observation())
    expect(second.changed).toBe(false)
    expect(second.duplicate).toBe(true)
    expect(second.data.habitObservations).toHaveLength(1)
  })

  it('自证即通过开启时修复直接通过', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const repaired = applyHabitSignalOp(created, 'habit.repair', { id: 'h1', at: AT })
    expect(repaired.changed).toBe(true)
    expect(repaired.data.habitObservations?.[0].status).toBe('repaired')
    expect(repaired.data.habitObservations?.[0].repairedBy).toBe('child')
    const again = applyHabitSignalOp(repaired.data, 'habit.repair', { id: 'h1', at: AT })
    expect(again.duplicate).toBe(true)
  })

  it('自证即通过关闭时修复转待确认', () => {
    const data = seed()
    const closed = {
      ...data,
      settings: { ...data.settings, habit: { ...HABIT_DEFAULT_SETTINGS, autoApproveProof: false } }
    }
    const created = applyHabitCreateOp(closed, observation()).data
    const repaired = applyHabitSignalOp(created, 'habit.repair', { id: 'h1', at: AT })
    expect(repaired.data.habitObservations?.[0].status).toBe('pending_confirm')
  })

  it('弄不了与申诉只改状态，不改 repairDeadline', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const help = applyHabitSignalOp(created, 'habit.help', { id: 'h1', at: AT })
    expect(help.data.habitObservations?.[0].status).toBe('pending_help')
    expect(help.data.habitObservations?.[0].repairDeadline).toBe(
      created.habitObservations?.[0].repairDeadline
    )
    const disputed = applyHabitSignalOp(created, 'habit.dispute', { id: 'h1', at: AT })
    expect(disputed.data.habitObservations?.[0].status).toBe('disputed')
  })

  it('弄不了之后孩子可以再试试，退回待收拾', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const help = applyHabitSignalOp(created, 'habit.help', { id: 'h1', at: AT }).data
    const retry = applyHabitSignalOp(help, 'habit.retry', { id: 'h1', at: AT })
    expect(retry.changed).toBe(true)
    expect(retry.data.habitObservations?.[0].status).toBe('pending_repair')
    const again = applyHabitSignalOp(retry.data, 'habit.retry', { id: 'h1', at: AT })
    expect(again.duplicate).toBe(true)
  })

  it('家长确认一起弄好了，按家长身份算修复', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const help = applyHabitSignalOp(created, 'habit.help', { id: 'h1', at: AT }).data
    const confirmed = applyHabitSignalOp(help, 'habit.confirm', { id: 'h1', at: AT })
    expect(confirmed.changed).toBe(true)
    expect(confirmed.data.habitObservations?.[0].status).toBe('repaired')
    expect(confirmed.data.habitObservations?.[0].repairedBy).toBe('parent')
  })

  it('撤销已终态记录按重复处理，不报错', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const first = applyHabitSignalOp(created, 'habit.revoke', { id: 'h1', at: AT })
    expect(first.data.habitObservations?.[0].status).toBe('revoked')
    const second = applyHabitSignalOp(first.data, 'habit.revoke', { id: 'h1', at: AT })
    expect(second.duplicate).toBe(true)
  })

  it('缺 childId 的脏数据会拒绝', () => {
    const data = seed()
    expect(() => applyHabitCreateOp(data, { ...observation(), childId: '' })).toThrow()
  })

  it('家长免除只改状态，重复推送按重复处理', () => {
    const data = seed()
    const created = applyHabitCreateOp(data, observation()).data
    const excused = applyHabitSignalOp(created, 'habit.excuse', { id: 'h1', at: AT })
    expect(excused.changed).toBe(true)
    expect(excused.data.habitObservations?.[0].status).toBe('excused')
    const again = applyHabitSignalOp(excused.data, 'habit.excuse', { id: 'h1', at: AT })
    expect(again.duplicate).toBe(true)
  })

  it('整批撤销一次回滚同批次的多孩子记录', () => {
    const data = seed()
    const first = observation('h1')
    const second = {
      ...observation('h2'),
      childId: 'child_xiaoyue',
      batchId: 'batch_1'
    }
    let next = applyHabitCreateOp(data, { ...first, batchId: 'batch_1' }).data
    next = applyHabitCreateOp(next, second).data
    const outcome = applyHabitRevokeBatchOp(next, { batchId: 'batch_1', at: AT })
    expect(outcome.changed).toBe(true)
    expect(outcome.data.habitObservations?.every((item) => item.status === 'revoked')).toBe(true)
    const again = applyHabitRevokeBatchOp(outcome.data, { batchId: 'batch_1', at: AT })
    expect(again.duplicate).toBe(true)
  })

  it('启停公约只改 enabled，重复推送不重复改', () => {
    const data = seed()
    const ruleId = data.habitRules[0].id
    const off = applyHabitRuleToggleOp(data, { id: ruleId, enabled: false })
    expect(off.changed).toBe(true)
    expect(off.data.habitRules?.find((item) => item.id === ruleId)?.enabled).toBe(false)
    const again = applyHabitRuleToggleOp(off.data, { id: ruleId, enabled: false })
    expect(again.duplicate).toBe(true)
  })
})

