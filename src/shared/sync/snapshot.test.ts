import { describe, expect, it } from 'vitest'
import type { AppData, Insight, StarEnergyLog, StarEnergyState } from '../types'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '../study'
import { buildPart } from './snapshot'
import type { SyncStarEnergyPart, SyncStudyPart } from './types'

function dayKey(offsetDays: number): string {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return d.toISOString().slice(0, 10)
}

function dataWithStudy(opts: {
  homework?: StudyHomework[]
  scores?: StudyScore[]
  knowledge?: StudyKnowledgeCard[]
  insights?: Insight[]
}): AppData {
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
    studyHomework: opts.homework ?? [],
    studyScores: opts.scores ?? [],
    studyKnowledge: opts.knowledge ?? [],
    insights: opts.insights ?? [],
    medalAdjustments: [],
    reminders: [],
    tasks: [],
    memories: [],
    timers: []
  } as unknown as AppData
}

function hw(id: string, date: string): StudyHomework {
  return {
    id,
    childId: 'c1',
    stage: 'lower',
    subject: '语文',
    title: '作业',
    date,
    status: 'done',
    knowledgePoints: [],
    at: `${date}T08:00:00.000Z`,
    by: 'child',
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`
  }
}

function score(id: string, date: string): StudyScore {
  return {
    id,
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    examName: '单元测验',
    score: 90,
    fullScore: 100,
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'parent',
    createdAt: `${date}T08:00:00.000Z`,
    updatedAt: `${date}T08:00:00.000Z`
  }
}

describe('buildPart study', () => {
  it('组装 study 分区，包含 homework / scores / knowledge', () => {
    const data = dataWithStudy({
      homework: [hw('hw1', dayKey(0))],
      scores: [score('s1', dayKey(0))],
      knowledge: [
        {
          id: 'k1',
          childId: 'c1',
          subject: '语文',
          name: '生字',
          due: dayKey(0),
          stability: 1,
          difficulty: 5,
          elapsedDays: 0,
          scheduledDays: 1,
          reps: 1,
          lapses: 0,
          state: 2,
          lastReview: dayKey(0),
          createdAt: dayKey(0),
          updatedAt: dayKey(0)
        }
      ]
    })
    const part = buildPart(data, 'study') as SyncStudyPart
    expect(part.homework).toHaveLength(1)
    expect(part.scores).toHaveLength(1)
    expect(part.knowledge).toHaveLength(1)
  })

  it('按时间窗口过滤：作业仅保留近 180 天，成绩近 365 天，知识点全量保留', () => {
    const data = dataWithStudy({
      homework: [hw('recent', dayKey(0)), hw('old', dayKey(-200))],
      scores: [score('recent', dayKey(0)), score('old', dayKey(-400))],
      knowledge: []
    })
    const part = buildPart(data, 'study') as SyncStudyPart
    expect(part.homework.map((h) => h.id)).toEqual(['recent'])
    expect(part.scores.map((s) => s.id)).toEqual(['recent'])
  })

  it('AI 点评只下发未隐藏的作业类洞察，并过滤一年前的记录', () => {
    const insight = (id: string, kind: Insight['kind'], at: string, dismissed = false): Insight => ({
      id,
      childId: 'c1',
      kind,
      audience: 'child',
      title: '点评',
      content: '',
      refId: 'hw1',
      date: at.slice(0, 10),
      at,
      read: true,
      dismissed
    })
    const nowIso = new Date().toISOString()
    const oldIso = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000).toISOString()
    const data = dataWithStudy({
      insights: [
        insight('review', 'studyReview', nowIso),
        insight('hidden', 'studyReview', nowIso, true),
        insight('other', 'habitSummary', nowIso),
        insight('old', 'studyBrief', oldIso)
      ]
    })
    const part = buildPart(data, 'study') as SyncStudyPart
    expect(part.insights?.map((item) => item.id)).toEqual(['review'])
  })
})

describe('buildPart starEnergy', () => {
  const state: StarEnergyState = {
    childId: 'c1',
    starEnergy: 9,
    starEnergyDate: '2026-12-20',
    starEnergyEarnedToday: 3,
    starEnergyEarnedByKind: { studyHomework: 2, studyKnowledge: 1, studyScores: 0, reciteAttempts: 0 }
  }
  const log: StarEnergyLog = {
    id: 'sl1',
    childId: 'c1',
    direction: 'earn',
    sourceKind: 'studyHomework',
    sourceId: 'hw1',
    amount: 1,
    date: '2026-12-20',
    at: '2026-12-20T10:00:00.000Z'
  }

  it('透传星能状态与流水', () => {
    const data = dataWithStudy({})
    data.starEnergyStates = [state]
    data.starEnergyLogs = [log]
    const part = buildPart(data, 'starEnergy') as SyncStarEnergyPart
    expect(part.states).toEqual([state])
    expect(part.logs).toEqual([log])
  })

  it('缺省时下发空星能分区', () => {
    const part = buildPart(dataWithStudy({}), 'starEnergy') as SyncStarEnergyPart
    expect(part.states).toEqual([])
    expect(part.logs).toEqual([])
  })
})
