import { describe, expect, it } from 'vitest'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from './study'
import { buildStudyWeeklyReport, weekWindow } from './study-report'

function homework(overrides: Partial<StudyHomework>): StudyHomework {
  return {
    id: 'h1',
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    title: '口算',
    date: '2026-12-14',
    status: 'assigned',
    at: '2026-12-14T08:00:00.000Z',
    by: 'child',
    createdAt: '2026-12-14T08:00:00.000Z',
    updatedAt: '2026-12-14T08:00:00.000Z',
    ...overrides
  }
}

function score(overrides: Partial<StudyScore>): StudyScore {
  return {
    id: 's1',
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    examName: '单元测验',
    date: '2026-12-15',
    score: 90,
    fullScore: 100,
    at: '2026-12-15T08:00:00.000Z',
    by: 'parent',
    createdAt: '2026-12-15T08:00:00.000Z',
    updatedAt: '2026-12-15T08:00:00.000Z',
    ...overrides
  }
}

function card(overrides: Partial<StudyKnowledgeCard>): StudyKnowledgeCard {
  return {
    id: 'k1',
    childId: 'c1',
    subject: '数学',
    name: '分数加减',
    due: '2026-12-16T00:00:00.000Z',
    stability: 10,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 4,
    reps: 2,
    lapses: 0,
    state: 2,
    lastReview: '2026-12-15T02:00:00.000Z',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-12-15T02:00:00.000Z',
    ...overrides
  }
}

describe('周报时间窗口', () => {
  it('周一为一周起点，含前后两周边界', () => {
    const window = weekWindow('2026-12-17')
    expect(window.weekStart).toBe('2026-12-14')
    expect(window.weekEnd).toBe('2026-12-20')
    expect(window.prevStart).toBe('2026-12-07')
    expect(window.prevEnd).toBe('2026-12-13')
  })

  it('周日仍算当周最后一天', () => {
    const window = weekWindow('2026-12-20')
    expect(window.weekStart).toBe('2026-12-14')
    expect(window.weekEnd).toBe('2026-12-20')
  })
})

describe('学习周报', () => {
  it('只统计本周与本孩子，完成率按本周作业算', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [
          homework({ id: 'a', status: 'done' }),
          homework({ id: 'b', status: 'reviewed' }),
          homework({ id: 'c', status: 'assigned' }),
          homework({ id: 'd', date: '2026-12-01', status: 'assigned' }),
          homework({ id: 'e', childId: 'c2', status: 'done' })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.homework.assigned).toBe(3)
    expect(report.homework.done).toBe(2)
    expect(report.homework.completionRate).toBeCloseTo(2 / 3, 6)
    expect(report.homework.overdue).toBe(1)
    expect(report.homework.activeDays).toBe(1)
  })

  it('成绩取平均并和上周比较', () => {
    const report = buildStudyWeeklyReport(
      {
        scores: [
          score({ id: 'a', score: 90 }),
          score({ id: 'b', subject: '语文', score: 70 }),
          score({ id: 'c', date: '2026-12-08', score: 60 })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.scores.count).toBe(2)
    expect(report.scores.avgRate).toBeCloseTo(0.8, 6)
    expect(report.scores.delta).toBeCloseTo(0.2, 6)
    expect(report.scores.best?.subject).toBe('数学')
    expect(report.scores.worst?.subject).toBe('语文')
  })

  it('没有可比的上周数据时 delta 为空', () => {
    const report = buildStudyWeeklyReport({ scores: [score({})] }, 'c1', '2026-12-17')
    expect(report.scores.delta).toBeNull()
  })

  it('复习统计按本地日期落在本周，待复习按周末算', () => {
    const report = buildStudyWeeklyReport(
      {
        knowledge: [
          card({ id: 'a', lastReview: '2026-12-15T02:00:00.000Z', due: '2026-12-16T00:00:00.000Z' }),
          card({
            id: 'b',
            name: '竖式对齐',
            lastReview: '2026-12-08T02:00:00.000Z',
            due: '2026-12-15T00:00:00.000Z'
          }),
          card({
            id: 'c',
            name: '拼音声调',
            subject: '语文',
            lastReview: '2026-12-16T20:00:00.000Z',
            due: '2026-12-30T00:00:00.000Z'
          })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.review.reps).toBe(2)
    expect(report.review.dueGroups).toBe(2)
  })

  it('焦点建议优先提醒逾期作业', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [
          homework({ id: 'a', date: '2026-12-01', status: 'assigned' }),
          homework({ id: 'b', date: '2026-12-02', status: 'assigned' }),
          homework({ id: 'c', status: 'done' })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.focus?.tone).toBe('cautious')
    expect(report.focus?.title).toContain('逾期')
  })

  it('作业够多但某科完成率低时点出具体学科', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [
          homework({ id: 'a', subject: '数学', status: 'done' }),
          homework({ id: 'b', subject: '数学', status: 'done' }),
          homework({ id: 'c', subject: '语文' }),
          homework({ id: 'd', subject: '语文' }),
          homework({ id: 'e', subject: '语文' })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.subjects[0].subject).toBe('语文')
    expect(report.focus?.title).toContain('语文')
    expect(report.focus?.detail).toContain('3 条')
  })

  it('成绩回落时提示翻错题', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [homework({ id: 'a', status: 'done' })],
        scores: [
          score({ id: 'a', date: '2026-12-15', score: 70 }),
          score({ id: 'b', date: '2026-12-08', score: 92 })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.focus?.tone).toBe('steady')
    expect(report.focus?.title).toContain('回落')
  })

  it('全部按时完成且无积压时给出正向焦点与亮点', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [
          homework({ id: 'a', status: 'done' }),
          homework({ id: 'b', status: 'reviewed' })
        ],
        scores: [
          score({ id: 'a', date: '2026-12-15', score: 95 }),
          score({ id: 'b', date: '2026-12-08', score: 80 })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.focus?.tone).toBe('great')
    expect(report.highlights.join(' ')).toContain('全部完成')
    expect(report.highlights.join(' ')).toContain('得分率')
  })

  it('完全没有数据时焦点为空、卡片可显示空态', () => {
    const report = buildStudyWeeklyReport({}, 'c1', '2026-12-17')
    expect(report.focus).toBeNull()
    expect(report.highlights).toEqual([])
    expect(report.homework.completionRate).toBe(0)
    expect(report.scores.avgRate).toBeNull()
  })

  it('学科列表按完成率升序，薄弱知识点来自遗忘次数多的卡片', () => {
    const report = buildStudyWeeklyReport(
      {
        homework: [
          homework({ id: 'a', subject: '数学', status: 'done' }),
          homework({ id: 'b', subject: '语文', status: 'assigned' })
        ],
        knowledge: [
          card({ id: 'k1', subject: '数学', name: '分数加减', lapses: 2, stability: 4 }),
          card({ id: 'k2', subject: '数学', name: '竖式对齐', lapses: 0, stability: 40 })
        ]
      },
      'c1',
      '2026-12-17'
    )
    expect(report.subjects.map((item) => item.subject)).toEqual(['语文', '数学'])
    const math = report.subjects.find((item) => item.subject === '数学')
    expect(math?.weakPoints).toEqual(['分数加减'])
  })

  it('学科环比只和上周同科成绩比', () => {
    const report = buildStudyWeeklyReport(
      {
        scores: [
          score({ id: 'a', subject: '数学', date: '2026-12-15', score: 80 }),
          score({ id: 'b', subject: '数学', date: '2026-12-09', score: 60 }),
          score({ id: 'c', subject: '英语', date: '2026-12-15', score: 90 })
        ]
      },
      'c1',
      '2026-12-17'
    )
    const math = report.subjects.find((item) => item.subject === '数学')
    const english = report.subjects.find((item) => item.subject === '英语')
    expect(math?.scoreDelta).toBeCloseTo(0.2, 6)
    expect(english?.scoreDelta).toBeNull()
  })
})

