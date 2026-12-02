/**
 * 学习板块纯逻辑：桌面端与手机端共用同一份实现，保证学情统计与 FSRS 调度结果一致。
 * 原位于 src/renderer/src/lib/study.ts 与 studySchedule.ts，下沉到 @shared 供手机端复用；
 * 桌面端对应文件改为从这里 re-export，行为保持不变。
 */
import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'
import type { ChildStage } from './epic'
import {
  STUDY_STAGE_LABELS,
  STUDY_SUBJECTS,
  type StudyHomework,
  type StudyKnowledgeCard,
  type StudyRating,
  type StudyScore,
  type StudySubjectOption
} from './study'
import { localDayKey, startOfWeek, uid } from './date'

export { resolveChildStage } from './study'

export function stageLabelOf(stage: ChildStage): string {
  return STUDY_STAGE_LABELS[stage] ?? STUDY_STAGE_LABELS.lower
}

/** 该学段可选的学科建议；学段之外的自定义学科仍可手填 */
export function subjectsForStage(stage: ChildStage): StudySubjectOption[] {
  return STUDY_SUBJECTS.filter((subject) => subject.stages.includes(stage))
}

export function subjectEmoji(subject: string): string {
  return STUDY_SUBJECTS.find((item) => item.name === subject)?.emoji ?? '📘'
}

export function homeworkOf(list: StudyHomework[] | undefined, childId: string): StudyHomework[] {
  return (list ?? []).filter((item) => item.childId === childId)
}

export function scoresOf(list: StudyScore[] | undefined, childId: string): StudyScore[] {
  return (list ?? []).filter((item) => item.childId === childId)
}

export function knowledgeOf(
  list: StudyKnowledgeCard[] | undefined,
  childId: string
): StudyKnowledgeCard[] {
  return (list ?? []).filter((item) => item.childId === childId)
}

export function scoreRate(score: StudyScore): number {
  return score.fullScore > 0 ? Math.max(0, Math.min(1, score.score / score.fullScore)) : 0
}

export interface KnowledgeStat {
  name: string
  /** 0–1 */
  mastery: number
  /** 复习/样本次数 */
  samples: number
  due?: string
  dueToday: boolean
  reps: number
}

export interface SubjectStudyStat {
  subject: string
  assigned: number
  done: number
  /** 0–1 */
  completionRate: number
  /** 0–1，没有成绩时为 null */
  avgScoreRate: number | null
  latestScoreRate: number | null
  trend: 'up' | 'down' | 'flat'
  knowledge: KnowledgeStat[]
}

export interface StudySummary {
  subjects: SubjectStudyStat[]
  overall: {
    assigned: number
    done: number
    completionRate: number
    avgScoreRate: number | null
  }
  dueCount: number
}

interface KnowledgeSample {
  rate: number
  done: boolean
}

/** 没有 FSRS 卡片时的兜底掌握度：成绩得分率与作业完成情况加权 */
export function masteryOfSamples(samples: KnowledgeSample[]): number {
  if (samples.length === 0) return 0
  const total = samples.reduce((sum, sample) => {
    const completion = sample.done ? 1 : 0.4
    return sum + sample.rate * 0.7 + completion * 0.3
  }, 0)
  return Math.max(0, Math.min(1, total / samples.length))
}

function trendOf(rates: number[]): 'up' | 'down' | 'flat' {
  if (rates.length < 2) return 'flat'
  const latest = rates[rates.length - 1]
  const previous = rates[rates.length - 2]
  if (latest - previous >= 0.05) return 'up'
  if (previous - latest >= 0.05) return 'down'
  return 'flat'
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

/**
 * 学情汇总：全部在本地计算，按学科聚合作业完成率、成绩趋势与知识点掌握度。
 * 有 FSRS 卡片时以卡片稳定度为准；没有卡片时用作业/成绩样本兜底。
 */
export function summarizeStudy(
  input: {
    homework?: StudyHomework[]
    scores?: StudyScore[]
    knowledge?: StudyKnowledgeCard[]
  },
  childId: string,
  today: string
): StudySummary {
  const homework = homeworkOf(input.homework, childId)
  const scores = scoresOf(input.scores, childId)
  const cards = knowledgeOf(input.knowledge, childId)

  const names: string[] = []
  const ensure = (subject: string) => {
    if (!names.includes(subject)) names.push(subject)
  }
  homework.forEach((item) => ensure(item.subject))
  scores.forEach((item) => ensure(item.subject))
  cards.forEach((item) => ensure(item.subject))

  // 兜底样本：知识点 -> 得分率与完成情况
  const samples = new Map<string, KnowledgeSample[]>()
  const keyOf = (subject: string, name: string) => `${subject}\u0000${name}`
  for (const item of homework) {
    const done = item.status !== 'assigned'
    for (const name of item.knowledgePoints ?? []) {
      const key = keyOf(item.subject, name)
      const list = samples.get(key) ?? []
      list.push({ rate: done ? 1 : 0.4, done })
      samples.set(key, list)
    }
  }
  for (const item of scores) {
    const rate = scoreRate(item)
    for (const name of item.knowledgePoints ?? []) {
      const key = keyOf(item.subject, name)
      const list = samples.get(key) ?? []
      list.push({ rate, done: true })
      samples.set(key, list)
    }
  }

  let dueCount = 0
  const subjects: SubjectStudyStat[] = names.map((subject) => {
    const subjectHomework = homework.filter((item) => item.subject === subject)
    const assigned = subjectHomework.length
    const done = subjectHomework.filter((item) => item.status !== 'assigned').length
    const subjectScores = [...scores]
      .filter((item) => item.subject === subject)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
    const rates = subjectScores.map(scoreRate)
    const avgScoreRate = mean(rates)
    const latestScoreRate = rates.length > 0 ? rates[rates.length - 1] : null

    const subjectCards = cards.filter((item) => item.subject === subject)
    const cardNames = new Set(subjectCards.map((item) => item.name))
    const knowledge: KnowledgeStat[] = subjectCards
      .map((card) => {
        const dueToday = isKnowledgeDue(card, today)
        if (dueToday) dueCount += 1
        return {
          name: card.name,
          mastery: masteryOfCard(card),
          samples: card.reps,
          due: card.due,
          dueToday,
          reps: card.reps
        }
      })
      .sort((a, b) => b.mastery - a.mastery)
    // 还没有卡片的旧知识点，用样本兜底展示
    for (const [key, list] of samples) {
      const [sampleSubject, name] = key.split('\u0000')
      if (sampleSubject !== subject || cardNames.has(name)) continue
      knowledge.push({
        name,
        mastery: masteryOfSamples(list),
        samples: list.length,
        dueToday: false,
        reps: 0
      })
    }

    return {
      subject,
      assigned,
      done,
      completionRate: assigned > 0 ? done / assigned : 0,
      avgScoreRate,
      latestScoreRate,
      trend: trendOf(rates),
      knowledge
    }
  })

  // 学科顺序：先按预置目录，再按自定义学科出现顺序
  const order = new Map(STUDY_SUBJECTS.map((item, index) => [item.name, index]))
  subjects.sort((a, b) => {
    const left = order.get(a.subject) ?? 999
    const right = order.get(b.subject) ?? 999
    if (left !== right) return left - right
    return a.subject.localeCompare(b.subject, 'zh-Hans-CN')
  })

  const allRates = scores.map(scoreRate)
  const allAssigned = homework.length
  const allDone = homework.filter((item) => item.status !== 'assigned').length
  return {
    subjects,
    overall: {
      assigned: allAssigned,
      done: allDone,
      completionRate: allAssigned > 0 ? allDone / allAssigned : 0,
      avgScoreRate: mean(allRates)
    },
    dueCount
  }
}

/** 本周（周一为起点）完成的作业数 */
export function weekHomeworkStats(
  homework: StudyHomework[],
  today: string
): { done: number; total: number } {
  const start = startOfWeek(today)
  const inWeek = homework.filter((item) => item.date >= start && item.date <= today)
  return {
    done: inWeek.filter((item) => item.status !== 'assigned').length,
    total: inWeek.length
  }
}

/* ------------------------------- FSRS 调度 ------------------------------- */

/** 关闭 fuzz 保证结果可复现；关闭短时学习步骤，按天安排下一次复习更适合作业场景 */
const scheduler = fsrs({ enable_fuzz: false, enable_short_term: false })

const RATING_MAP: Record<StudyRating, Grade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy
}

function toFsrsCard(card: StudyKnowledgeCard): Card {
  const due = new Date(card.due)
  const lastReview = card.lastReview ? new Date(card.lastReview) : undefined
  return {
    due: Number.isFinite(due.getTime()) ? due : new Date(),
    stability: card.stability,
    difficulty: card.difficulty,
    scheduled_days: card.scheduledDays,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state as Card['state'],
    last_review:
      lastReview && Number.isFinite(lastReview.getTime()) ? lastReview : undefined,
    learning_steps: 0
  }
}

export interface ReviewKnowledgeInput {
  existing?: StudyKnowledgeCard
  childId: string
  subject: string
  name: string
  rating: StudyRating
  /** 复习时间 ISO，缺省为现在 */
  at?: string
}

/**
 * 按 FSRS 计算一次复习后的知识点卡片。
 * 只负责卡片本身，调用方负责写入 store；页面与 store 不依赖 ts-fsrs 细节。
 */
export function reviewKnowledgeCard(input: ReviewKnowledgeInput): StudyKnowledgeCard {
  const now = input.at ? new Date(input.at) : new Date()
  const current = Number.isFinite(now.getTime()) ? now : new Date()
  const base = input.existing ? toFsrsCard(input.existing) : createEmptyCard(current)
  const { card } = scheduler.next(base, current, RATING_MAP[input.rating])
  const lastReview = card.last_review ?? current
  const elapsedDays = Math.max(
    0,
    Math.round((current.getTime() - lastReview.getTime()) / 86_400_000)
  )
  return {
    id: input.existing?.id ?? uid('know'),
    childId: input.childId,
    subject: input.subject,
    name: input.name,
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsedDays,
    scheduledDays: card.scheduled_days,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    lastReview: lastReview.toISOString(),
    createdAt: input.existing?.createdAt ?? current.toISOString(),
    updatedAt: current.toISOString()
  }
}

/** 掌握度 = 记忆稳定度 / 21 天，夹在 0–1 */
export function masteryOfCard(card?: StudyKnowledgeCard): number {
  if (!card) return 0
  return Math.max(0, Math.min(1, card.stability / 21))
}

export type MasteryLevel = 'solid' | 'ok' | 'weak'

export function masteryLevel(value: number): MasteryLevel {
  if (value >= 0.85) return 'solid'
  if (value >= 0.7) return 'ok'
  return 'weak'
}

/** 得分率映射为复习评分：越高说明这次掌握得越好 */
export function ratingForScore(score: number, fullScore: number): StudyRating {
  const rate = fullScore > 0 ? score / fullScore : 0
  if (rate >= 0.85) return 'easy'
  if (rate >= 0.7) return 'good'
  if (rate >= 0.6) return 'hard'
  return 'again'
}

/** 是否是今天或更早需要复习 */
export function isKnowledgeDue(card: StudyKnowledgeCard, today: string): boolean {
  return localDayKey(card.due) <= today
}
