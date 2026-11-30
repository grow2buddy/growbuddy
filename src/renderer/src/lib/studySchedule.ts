import { createEmptyCard, fsrs, Rating, type Card, type Grade } from 'ts-fsrs'
import type { StudyKnowledgeCard, StudyRating } from '@shared/study'
import { localDayKey, uid } from './date'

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
