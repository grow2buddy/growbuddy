import { describe, expect, it } from 'vitest'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '@shared/study'
import {
  homeworkDayStats,
  homeworkInPeriod,
  homeworkMonthCalendar,
  homeworkOf,
  homeworkPeriod,
  masteryOfSamples,
  periodHomeworkStats,
  periodLabel,
  resolveChildStage,
  scoreRate,
  scoresOf,
  shiftHomeworkPeriod,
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

  it('同一知识点的不同写法合并成一条，待复习按合并后计', () => {
    const summary = summarizeStudy(
      {
        knowledge: [
          card({ id: 'k1', name: '分数加减法', stability: 18, reps: 4, due: '2026-12-20T00:00:00.000Z' }),
          card({ id: 'k2', name: '分数加减', stability: 3, reps: 2, due: '2026-11-29T00:00:00.000Z' })
        ]
      },
      'c1',
      '2026-11-30'
    )
    const math = summary.subjects[0]
    expect(math.knowledge).toHaveLength(1)
    // 展示名取更短的写法，掌握度取更好的那张，复习次数累加
    expect(math.knowledge[0].name).toBe('分数加减')
    expect(math.knowledge[0].reps).toBe(6)
    expect(math.knowledge[0].mastery).toBeCloseTo(18 / 21)
    expect(math.knowledge[0].dueToday).toBe(true)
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

describe('作业时间视图', () => {
  const today = '2026-12-02'

  it('按天视图只覆盖当天，并能前后翻动', () => {
    const day = homeworkPeriod('day', today)
    expect(day.start).toBe(today)
    expect(day.end).toBe(today)
    expect(periodLabel(day, today)).toBe('今天')
    expect(periodLabel(homeworkPeriod('day', shiftHomeworkPeriod('day', today, -1)), today)).toBe('昨天')
    expect(periodLabel(homeworkPeriod('day', shiftHomeworkPeriod('day', today, 1)), today)).toBe('明天')
    expect(periodLabel(homeworkPeriod('day', '2026-11-29'), today)).toBe('11月29日 周日')
  })

  it('每日统计补齐没有作业的日期，月历覆盖完整周', () => {
    const list = [
      homework({ id: 'a', date: '2026-12-01', status: 'done' }),
      homework({ id: 'b', date: '2026-12-01', status: 'assigned' }),
      homework({ id: 'c', date: '2026-12-02', status: 'done' }),
      homework({ id: 'd', date: '2026-11-30', status: 'done' })
    ]
    const week = homeworkPeriod('week', today)
    const stats = homeworkDayStats(list, week.start, week.end)
    expect(stats).toHaveLength(7)
    const dec1 = stats.find((item) => item.date === '2026-12-01')
    expect(dec1).toEqual({ date: '2026-12-01', total: 2, done: 1 })
    expect(stats.find((item) => item.date === '2026-12-03')).toEqual({
      date: '2026-12-03',
      total: 0,
      done: 0
    })

    const calendar = homeworkMonthCalendar(today)
    expect(calendar.start).toBe('2026-11-30')
    expect(calendar.end).toBe('2027-01-03')
    expect(calendar.days).toHaveLength(35)
    expect(calendar.days.filter((item) => item.inMonth)).toHaveLength(31)
  })

  it('周视图按周一到周日归档，并能前后翻动', () => {
    const week = homeworkPeriod('week', today)
    expect(week.start).toBe('2026-11-30')
    expect(week.end).toBe('2026-12-06')
    expect(periodLabel(week, today)).toBe('本周')

    const previous = homeworkPeriod('week', shiftHomeworkPeriod('week', today, -1))
    expect(previous.start).toBe('2026-11-23')
    expect(periodLabel(previous, today)).toBe('上周')
  })

  it('月视图覆盖整月，跨年翻动正确', () => {
    const month = homeworkPeriod('month', today)
    expect(month.start).toBe('2026-12-01')
    expect(month.end).toBe('2026-12-31')
    expect(periodLabel(month, today)).toBe('本月')

    const next = homeworkPeriod('month', shiftHomeworkPeriod('month', today, 1))
    expect(next.start).toBe('2027-01-01')
    expect(next.end).toBe('2027-01-31')
  })

  it('学期视图把 9 月到次年 1 月归为秋季学期，2 到 8 月归为春季学期', () => {
    const autumn = homeworkPeriod('semester', '2026-12-02')
    expect(autumn.key).toBe('2026-autumn')
    expect(autumn.start).toBe('2026-09-01')
    expect(autumn.end).toBe('2027-01-31')

    const january = homeworkPeriod('semester', '2027-01-05')
    expect(january.key).toBe('2026-autumn')

    const spring = homeworkPeriod('semester', '2026-04-10')
    expect(spring.key).toBe('2026-spring')
    expect(spring.end).toBe('2026-08-31')
  })

  it('周期筛选与完成统计按布置日期归属', () => {
    const list = [
      homework({ id: 'a', date: '2026-11-30', status: 'done' }),
      homework({ id: 'b', date: '2026-12-06', status: 'assigned' }),
      homework({ id: 'c', date: '2026-12-07', status: 'done' }),
      homework({ id: 'd', date: '2026-11-29', status: 'done' })
    ]
    const week = homeworkPeriod('week', today)
    expect(homeworkInPeriod(list, week).map((item) => item.id)).toEqual(['a', 'b'])
    expect(periodHomeworkStats(list, week)).toEqual({ done: 1, total: 2 })
    expect(homeworkPeriod('all', today).view).toBe('all')
    expect(homeworkInPeriod(list, homeworkPeriod('all', today))).toHaveLength(4)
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
