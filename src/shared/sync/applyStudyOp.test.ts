import { describe, expect, it } from 'vitest'
import type { AppData } from '../types'
import type { StudyHomework } from '../study'
import { applyStudyHomeworkOp, applyStudyKnowledgeReviewOp } from './applyStudyOp'

function emptyData(): AppData {
  return {
    schemaVersion: 21,
    children: [],
    avatar: '',
    activities: [],
    checkins: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    ledger: [],
    goals: [],
    timerEvents: [],
    story: [],
    media: [],
    studyHomework: [],
    studyScores: [],
    studyKnowledge: [],
    medalAdjustments: [],
    reminders: [],
    tasks: [],
    memories: [],
    timers: []
  } as unknown as AppData
}

function homework(id: string, updatedAt: string): StudyHomework {
  return {
    id,
    childId: 'c1',
    stage: 'lower',
    subject: '语文',
    title: '朗读课文',
    date: '2026-12-01',
    status: 'assigned',
    knowledgePoints: [],
    at: '2026-12-01T08:00:00.000Z',
    by: 'child',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt
  }
}

describe('applyStudyHomeworkOp', () => {
  it('新建作业写入 studyHomework，changed 为 true', () => {
    const data = emptyData()
    const out = applyStudyHomeworkOp(data, homework('hw1', '2026-12-01T08:00:00.000Z'))
    expect(out.changed).toBe(true)
    expect(out.duplicate).toBe(false)
    expect(out.data.studyHomework).toHaveLength(1)
    expect(out.data.studyHomework?.[0].id).toBe('hw1')
  })

  it('按 updatedAt 幂等：同一记录重试返回 duplicate，不重复写入', () => {
    const data = emptyData()
    const record = homework('hw1', '2026-12-01T08:00:00.000Z')
    const first = applyStudyHomeworkOp(data, record)
    expect(first.data.studyHomework).toHaveLength(1)

    const second = applyStudyHomeworkOp(first.data, record)
    expect(second.duplicate).toBe(true)
    expect(second.changed).toBe(false)
    expect(second.data.studyHomework).toHaveLength(1)
  })

  it('updatedAt 更新的同一 id 视为编辑，覆盖原记录', () => {
    const data = emptyData()
    const created = applyStudyHomeworkOp(data, homework('hw1', '2026-12-01T08:00:00.000Z'))
    const edited = homework('hw1', '2026-12-01T09:00:00.000Z')
    edited.title = '朗读课文（更新）'
    const out = applyStudyHomeworkOp(created.data, edited)
    expect(out.changed).toBe(true)
    expect(out.duplicate).toBe(false)
    expect(out.data.studyHomework).toHaveLength(1)
    expect(out.data.studyHomework?.[0].title).toBe('朗读课文（更新）')
  })

  it('缺少必填字段时抛错', () => {
    const data = emptyData()
    expect(() => applyStudyHomeworkOp(data, { ...homework('hw1', 'x'), title: '  ' })).toThrow()
  })
})

describe('applyStudyKnowledgeReviewOp', () => {
  it('首次复习创建知识点卡片，reps 为 1', () => {
    const data = emptyData()
    const out = applyStudyKnowledgeReviewOp(data, {
      childId: 'c1',
      subject: '语文',
      name: '生字',
      rating: 'good',
      at: '2026-12-01T08:00:00.000Z'
    })
    expect(out.changed).toBe(true)
    expect(out.data.studyKnowledge).toHaveLength(1)
    expect(out.data.studyKnowledge?.[0].reps).toBe(1)
  })

  it('同一复习事件（at 相同）重试返回 duplicate，reps 不重复累计', () => {
    const data = emptyData()
    const payload = {
      childId: 'c1',
      subject: '语文',
      name: '生字',
      rating: 'good' as const,
      at: '2026-12-01T08:00:00.000Z'
    }
    const first = applyStudyKnowledgeReviewOp(data, payload)
    expect(first.data.studyKnowledge?.[0].reps).toBe(1)

    const second = applyStudyKnowledgeReviewOp(first.data, payload)
    expect(second.duplicate).toBe(true)
    expect(second.changed).toBe(false)
    expect(second.data.studyKnowledge?.[0].reps).toBe(1)
  })

  it('不同 at 的两次复习累计 reps 为 2', () => {
    const data = emptyData()
    const base = { childId: 'c1', subject: '语文', name: '生字', rating: 'good' as const }
    const first = applyStudyKnowledgeReviewOp(data, { ...base, at: '2026-12-01T08:00:00.000Z' })
    const second = applyStudyKnowledgeReviewOp(first.data, { ...base, at: '2026-12-02T08:00:00.000Z' })
    expect(second.data.studyKnowledge?.[0].reps).toBe(2)
  })

  it('缺少参数时抛错', () => {
    const data = emptyData()
    expect(() =>
      applyStudyKnowledgeReviewOp(data, { childId: 'c1', subject: '语文', name: '' })
    ).toThrow()
  })

  it('同一知识点的不同写法写到同一张卡上，不新增第二张', () => {
    const data = emptyData()
    const first = applyStudyKnowledgeReviewOp(data, {
      childId: 'c1',
      subject: '数学',
      name: '分数加减',
      rating: 'good',
      at: '2026-12-01T08:00:00.000Z'
    })
    const second = applyStudyKnowledgeReviewOp(first.data, {
      childId: 'c1',
      subject: '数学',
      name: '分数加减法',
      rating: 'good',
      at: '2026-12-02T08:00:00.000Z'
    })
    expect(second.data.studyKnowledge).toHaveLength(1)
    expect(second.data.studyKnowledge?.[0].name).toBe('分数加减')
    expect(second.data.studyKnowledge?.[0].reps).toBe(2)
  })
})
