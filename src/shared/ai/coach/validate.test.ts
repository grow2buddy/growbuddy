import { describe, expect, it } from 'vitest'
import type { CoachFacts } from './types'
import { validateCoachOutput } from './validate'

const facts: CoachFacts = {
  childId: 'c1',
  childName: '小满',
  trigger: 'inactive_3d',
  daysInactive: 3,
  lastDate: '2026-12-14',
  lastActivityName: '阅读'
}

const input = {
  facts,
  allowedActions: ['task'] as ('task' | 'reminder' | 'none')[],
  defaultTime: '19:30',
  otherChildNames: ['小月']
}

function output(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    message: '小满已经 3 天没有打卡，上次是 2026-12-14 的「阅读」。',
    action: {
      type: 'task',
      title: '今晚先做阅读',
      steps: ['从阅读开始'],
      time: '19:30',
      childId: 'c1'
    },
    evidence: ['daysInactive', 'lastActivityName'],
    ...overrides
  })
}

describe('教练输出校验', () => {
  it('合法输出通过，evidence 归一化', () => {
    const result = validateCoachOutput(output({ evidence: ['facts.daysInactive'] }), input)
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.action.type).toBe('task')
      expect(result.value.evidence).toEqual(['daysInactive'])
    }
  })

  it('出现 facts 没有的数字直接拒绝', () => {
    const result = validateCoachOutput(
      output({ message: '小满已经 5 天没有打卡，今晚补两次。' }),
      input
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toContain('unknown_number')
  })

  it('出现另一个孩子姓名直接拒绝', () => {
    const result = validateCoachOutput(
      output({ message: '小满比小月少打了 3 天卡。' }),
      input
    )
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe('sibling_name')
  })

  it('动作类型非法或不在允许范围时拒绝', () => {
    const invalid = validateCoachOutput(
      output({ action: { type: 'reward', title: '发奖励', steps: [], time: '19:30', childId: 'c1' } }),
      input
    )
    expect(invalid.ok).toBe(false)

    const notAllowed = validateCoachOutput(
      output({ action: { type: 'reminder', title: '提醒', steps: [], time: '19:30', childId: 'c1' } }),
      input
    )
    expect(notAllowed.ok).toBe(false)
  })

  it('超长文案与非法时间被拒绝', () => {
    const long = validateCoachOutput(output({ message: '很'.repeat(81) }), input)
    expect(long.ok).toBe(false)
    const time = validateCoachOutput(
      output({ action: { type: 'task', title: '做事', steps: [], time: '25:00', childId: 'c1' } }),
      input
    )
    expect(time.ok).toBe(false)
  })

  it('evidence 指向不存在的字段、排名与诊断式表述均拒绝', () => {
    const evidence = validateCoachOutput(output({ evidence: ['notExists'] }), input)
    expect(evidence.ok).toBe(false)
    expect(validateCoachOutput(output({ message: '小满排名靠后，需要加练。' }), input).ok).toBe(
      false
    )
    expect(validateCoachOutput(output({ message: '小满可能有注意力问题，建议诊断。' }), input).ok).toBe(
      false
    )
  })

  it('解析失败与非 JSON 返回原因', () => {
    const broken = validateCoachOutput('not json', input)
    expect(broken.ok).toBe(false)
    if (!broken.ok) expect(broken.reason).toBe('not_json')
  })
})
