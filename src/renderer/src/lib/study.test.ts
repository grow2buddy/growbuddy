import { describe, expect, it } from 'vitest'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '@shared/study'
import {
  homeworkOf,
  masteryOfSamples,
  resolveChildStage,
  scoreRate,
  scoresOf,
  stageLabelOf,
  subjectsForStage,
  summarizeStudy,
  weekHomeworkStats
} from './study'

function homework(overrides: Partial<StudyHomework>): StudyHomework {
  return {
    id: 'h1',
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    title: '口算',
    date: '2026-11-30',
    status: 'assigned',
    at: '2026-11-30T08:00:00.000Z',
    by: 'child',
    createdAt: '2026-11-30T08:00:00.000Z',
    updatedAt: '2026-11-30T08:00:00.000Z',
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
    date: '2026-11-20',
    score: 80,
    fullScore: 100,
    at: '2026-11-20T08:00:00.000Z',
    by: 'parent',
    createdAt: '2026-11-20T08:00:00.000Z',
    updatedAt: '2026-11-20T08:00:00.000Z',
    ...overrides
  }
}

function card(overrides: Partial<StudyKnowledgeCard>): StudyKnowledgeCard {
  return {
    id: 'k1',
    childId: 'c1',
    subject: '数学',
    name: '两位数进位',
    due: '2026-12-05T00:00:00.000Z',
    stability: 10,
    difficulty: 5,
    elapsedDays: 1,
    scheduledDays: 4,
    reps: 2,
    lapses: 0,
    state: 2,
    lastReview: '2026-11-30T00:00:00.000Z',
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-30T00:00:00.000Z',
    ...overrides
  }
}

describe('学情本地统计', () => {
  it('按孩子过滤作业与成绩', () => {
    const list = [homework({ id: 'a' }), homework({ id: 'b', childId: 'c2' })]
    expect(homeworkOf(list, 'c1')).toHaveLength(1)
    expect(scoresOf([score({}), score({ id: 's2', childId: 'c2' })], 'c1')).toHaveLength(1)
  })

  it('专科统计完成率、得分率与趋势', () => {
    const summary = summarizeStudy(
      {
        homework: [
          homework({ id: 'h1', status: 'done' }),
          homework({ id: 'h2', status: 'assigned' })
        ],
        scores: [
          score({ id: 's1', date: '2026-11-10', score: 60 }),
          score({ id: 's2', date: '2026-11-20', score: 90 })
        ]
      },
      'c1',
      '2026-11-30'
    )
    const math = summary.subjects.find((item) => item.subject === '数学')
    expect(math?.assigned).toBe(2)
    expect(math?.done).toBe(1)
    expect(math?.completionRate).toBe(0.5)
    expect(math?.avgScoreRate).toBeCloseTo(0.75)
    expect(math?.latestScoreRate).toBeCloseTo(0.9)
    expect(math?.trend).toBe('up')
    expect(summary.overall.avgScoreRate).toBeCloseTo(0.75)
  })

  it('有 FSRS 卡片时以卡片掌握度为准，并标记待复习', () => {
    const summary = summarizeStudy(
      {
        homework: [homework({ status: 'done', knowledgePoints: ['两位数进位'] })],
        knowledge: [card({ due: '2026-11-01T00:00:00.000Z', stability: 3 })]
      },
      'c1',
      '2026-11-30'
    )
    const point = summary.subjects[0].knowledge.find((item) => item.name === '两位数进位')
    expect(point?.mastery).toBeCloseTo(3 / 21)
    expect(point?.dueToday).toBe(true)
    expect(summary.dueCount).toBe(1)
  })

  it('没有卡片时用作业与成绩样本兜底', () => {
    const summary = summarizeStudy(
      {
        homework: [
          homework({ id: 'h1', status: 'done', knowledgePoints: ['单位换算'] }),
          homework({ id: 'h2', status: 'assigned', knowledgePoints: ['单位换算'] })
        ],
        scores: [score({ score: 90, fullScore: 100, knowledgePoints: ['单位换算'] })]
      },
      'c1',
      '2026-11-30'
    )
    const point = summary.subjects[0].knowledge.find((item) => item.name === '单位换算')
    expect(point?.reps).toBe(0)
    expect(point?.mastery).toBeGreaterThan(0.5)
    expect(masteryOfSamples([])).toBe(0)
  })

  it('空数据返回空统计', () => {
    const summary = summarizeStudy({}, 'c1', '2026-11-30')
    expect(summary.subjects).toEqual([])
    expect(summary.overall).toEqual({
      assigned: 0,
      done: 0,
      completionRate: 0,
      avgScoreRate: null
    })
    expect(summary.dueCount).toBe(0)
  })

  it('本周完成数从周一开始统计', () => {
    const stats = weekHomeworkStats(
      [
        homework({ id: 'h1', date: '2026-11-30', status: 'done' }),
        homework({ id: 'h2', date: '2026-11-24', status: 'done' }),
        homework({ id: 'h3', date: '2026-11-23', status: 'done' })
      ],
      '2026-11-30'
    )
    expect(stats.total).toBe(1)
    expect(stats.done).toBe(1)
  })

  it('本周统计不把上周日算进来', () => {
    const stats = weekHomeworkStats(
      [
        homework({ id: 'sun', date: '2026-11-29', status: 'done' }),
        homework({ id: 'mon', date: '2026-11-30', status: 'done' })
      ],
      '2026-11-30'
    )
    expect(stats.total).toBe(1)
    expect(stats.done).toBe(1)
  })

  it('到期判断按本地日期，不提前一天', () => {
    const input = {
      homework: [homework({ status: 'done', knowledgePoints: ['两位数进位'] })],
      knowledge: [card({ due: new Date(2026, 11, 2, 7, 0).toISOString() })]
    }
    const before = summarizeStudy(input, 'c1', '2026-12-01')
    expect(before.subjects[0].knowledge[0].dueToday).toBe(false)
    expect(before.dueCount).toBe(0)

    const on = summarizeStudy(input, 'c1', '2026-12-02')
    expect(on.subjects[0].knowledge[0].dueToday).toBe(true)
    expect(on.dueCount).toBe(1)
  })
})

describe('学段与学科目录', () => {
  it('初中可看到物理化学，不出现科学', () => {
    const names = subjectsForStage('junior').map((item) => item.name)
    expect(names).toContain('物理')
    expect(names).toContain('化学')
    expect(names).not.toContain('科学')
  })

  it('学段标签与得分率', () => {
    expect(stageLabelOf('upper')).toBe('小学高年级')
    expect(scoreRate(score({ score: 45, fullScore: 60 }))).toBeCloseTo(0.75)
    expect(scoreRate(score({ score: 0, fullScore: 0 }))).toBe(0)
  })
})

describe('孩子年级与学段匹配', () => {
  const today = '2026-11-30'

  it('按年级匹配学段：一二低年级、三四中年级、五六高年级、七至九初中', () => {
    expect(resolveChildStage({ grade: 1 }, today).stage).toBe('lower')
    expect(resolveChildStage({ grade: 3 }, today).stage).toBe('middle')
    expect(resolveChildStage({ grade: 6 }, today).stage).toBe('upper')
    expect(resolveChildStage({ grade: 8 }, today).stage).toBe('junior')
  })

  it('没有年级时按生日推算年龄与学段', () => {
    const info = resolveChildStage({ birthday: '2018-05-01' }, today)
    expect(info.age).toBe(8)
    expect(info.grade).toBe(3)
    expect(info.stage).toBe('middle')
    expect(info.source).toBe('birthday')
  })

  it('生日还没过时年龄少一岁', () => {
    expect(resolveChildStage({ birthday: '2018-12-20' }, today).age).toBe(7)
  })

  it('信息不足时返回空学段，界面据此提示补充', () => {
    const info = resolveChildStage({}, today)
    expect(info.stage).toBeNull()
    expect(info.grade).toBeNull()
    expect(info.source).toBeNull()
  })

  it('没有年级和生日时沿用旧档案里的学段', () => {
    expect(resolveChildStage({ stage: 'upper' }, today).stage).toBe('upper')
  })
})
