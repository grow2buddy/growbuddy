import { describe, expect, it } from 'vitest'
import type { AssistantTask, Insight, TaskRun } from '@shared/types'
import { filterFreshInsights, insightClosure, insightDedupeKey } from './insightPolicy'

let seq = 0
function insight(overrides: Partial<Insight>): Insight {
  seq += 1
  return {
    id: `i${seq}`,
    childId: 'c1',
    kind: 'parentSuggestion',
    audience: 'parent',
    title: '建议',
    content: '内容',
    date: '2026-12-06',
    at: '2026-12-06T10:00:00.000Z',
    read: false,
    dismissed: false,
    ...overrides
  }
}

describe('insightDedupeKey', () => {
  it('忽略标题前缀与标点空白后归并同主题', () => {
    const a = insight({ title: '任务建议：亲子阅读', content: '每天共读 15 分钟' })
    const b = insight({ title: '亲子阅读', content: '每天共读15分钟。' })
    expect(insightDedupeKey(a)).toBe(insightDedupeKey(b))
  })
})

describe('filterFreshInsights', () => {
  const opts = { today: '2026-12-06', maxParentPerDay: 2 }

  it('既有未读同主题时不再叠加', () => {
    const existing = [insight({ title: '整理房间', content: '把物品放回原位' })]
    const fresh = [insight({ title: '整理房间', content: '把物品放回原位' })]
    expect(filterFreshInsights(fresh, existing, opts)).toHaveLength(0)
  })

  it('家长向每日限量，优先保留任务建议', () => {
    const fresh = [
      insight({ kind: 'parentSuggestion', title: '阅读建议', content: '多读书' }),
      insight({ kind: 'taskPlan', title: '任务建议：共读', content: '睡前共读' }),
      insight({ kind: 'parentSuggestion', title: '整理建议', content: '收拾书桌' })
    ]
    const kept = filterFreshInsights(fresh, [], opts)
    expect(kept).toHaveLength(2)
    expect(kept.some((item) => item.kind === 'taskPlan')).toBe(true)
  })

  it('同批次同主题只保留一条', () => {
    const fresh = [
      insight({ title: '练习：口算', content: '每天口算一页' }),
      insight({ title: '练习：口算', content: '每天口算一页。' })
    ]
    expect(filterFreshInsights(fresh, [], opts)).toHaveLength(1)
  })

  it('孩子向鼓励与每日小结不受家长限量影响', () => {
    const fresh = [
      insight({ audience: 'child', kind: 'encouragement', title: '小芽想对你说', content: '加油' }),
      insight({ kind: 'habitSummary', title: '本周成长小结', content: '整体不错' }),
      insight({ kind: 'parentSuggestion', title: '建议一', content: '甲' }),
      insight({ kind: 'parentSuggestion', title: '建议二', content: '乙' }),
      insight({ kind: 'parentSuggestion', title: '建议三', content: '丙' })
    ]
    const kept = filterFreshInsights(fresh, [], opts)
    expect(kept.some((item) => item.kind === 'encouragement')).toBe(true)
    expect(kept.some((item) => item.kind === 'habitSummary')).toBe(true)
    expect(kept.filter((item) => item.audience === 'parent' && item.kind !== 'habitSummary')).toHaveLength(2)
  })
})

describe('insightClosure', () => {
  it('统计未采纳、已采纳与已完成闭环', () => {
    const insights: Insight[] = [
      insight({ id: 'x1' }),
      insight({ id: 'x2', adoptedTaskId: 't1' }),
      insight({ id: 'x3', adoptedTaskId: 't2' }),
      insight({ id: 'x4', adoptedTaskId: 't3' })
    ]
    const tasks: AssistantTask[] = [
      { id: 't1', status: 'done', doneAt: '2026-12-06T09:00:00.000Z' } as AssistantTask,
      { id: 't2', status: 'active' } as AssistantTask
    ]
    const runs: TaskRun[] = [{ id: 'r1', taskId: 't3', status: 'done', date: '2026-12-06', at: '', childId: null }]
    const closure = insightClosure(insights, tasks, runs)
    expect(closure.total).toBe(4)
    expect(closure.adopted).toBe(3)
    expect(closure.completed).toBe(2)
  })
})
