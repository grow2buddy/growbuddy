import { asString, asStringArray, parseJsonLoose } from './json'
import { normalizeKnowledgePoints } from '../study'

export interface StudyHomeworkReviewResult {
  score?: number
  strengths: string[]
  mistakes: string[]
  tips: string[]
  encouragement: string
  knowledgePoints: { name: string; mastery: 'strong' | 'weak' }[]
}

export type StudyHomeworkDifficulty = 'easy' | 'normal' | 'hard'

/** 刚记录作业时的 AI 解读结果：讲练什么、难点与完成建议，不评价孩子 */
export interface StudyHomeworkBriefResult {
  summary: string
  difficulty: StudyHomeworkDifficulty
  focus: string[]
  tips: string[]
  encouragement: string
}

export interface ScoreCardItem {
  subject: string
  score: number
  fullScore: number
  rank?: number
}

export interface ScoreCardResult {
  examName: string
  date: string
  items: ScoreCardItem[]
  warnings: string[]
}

function clampScore(value: unknown): number | undefined {
  const score = Number(value)
  if (!Number.isFinite(score)) return undefined
  return Math.max(1, Math.min(5, Math.round(score)))
}

export function parseStudyHomeworkReview(text: string): StudyHomeworkReviewResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  const rawPoints = Array.isArray(parsed.knowledgePoints) ? parsed.knowledgePoints : []
  const knowledgePoints: { name: string; mastery: 'strong' | 'weak' }[] = []
  const seen = new Set<string>()
  for (const item of rawPoints) {
    if (!item || typeof item !== 'object') continue
    const raw = item as { name?: unknown; mastery?: unknown }
    const name = asString(raw.name, 8)
    if (!name || seen.has(name)) continue
    seen.add(name)
    knowledgePoints.push({
      name,
      mastery: raw.mastery === 'weak' ? 'weak' : 'strong'
    })
    if (knowledgePoints.length >= 8) break
  }
  return {
    score: clampScore(parsed.score),
    strengths: asStringArray(parsed.strengths, 3, 120),
    mistakes: asStringArray(parsed.mistakes, 3, 120),
    tips: asStringArray(parsed.tips, 2, 120),
    encouragement: asString(parsed.encouragement, 120),
    knowledgePoints
  }
}

export function parseStudyHomeworkBrief(text: string): StudyHomeworkBriefResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  const summary = asString(parsed.summary, 200)
  const difficulty: StudyHomeworkDifficulty =
    parsed.difficulty === 'easy' || parsed.difficulty === 'hard' ? parsed.difficulty : 'normal'
  const focus = asStringArray(parsed.focus, 3, 120)
  const tips = asStringArray(parsed.tips, 3, 120)
  if (!summary && focus.length === 0 && tips.length === 0) return null
  return {
    summary,
    difficulty,
    focus,
    tips,
    encouragement: asString(parsed.encouragement, 120)
  }
}

export function parseScoreCard(text: string): ScoreCardResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  const rawItems = Array.isArray(parsed.items) ? parsed.items : []
  const items: ScoreCardItem[] = []
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue
    const raw = item as {
      subject?: unknown
      score?: unknown
      fullScore?: unknown
      rank?: unknown
    }
    const subject = asString(raw.subject, 12)
    if (!subject) continue
    const score = Math.round(Number(raw.score))
    const fullScore = Math.round(Number(raw.fullScore) || 100)
    if (
      !Number.isFinite(score) ||
      !Number.isFinite(fullScore) ||
      fullScore <= 0 ||
      fullScore > 1000 ||
      score < 0 ||
      score > fullScore
    ) {
      continue
    }
    const rank = Math.round(Number(raw.rank))
    items.push({
      subject,
      score,
      fullScore,
      ...(Number.isFinite(rank) && rank > 0 ? { rank } : {})
    })
    if (items.length >= 20) break
  }
  const date = asString(parsed.date, 10)
  return {
    examName: asString(parsed.examName, 20) || '考试成绩',
    date: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '',
    items,
    warnings: asStringArray(parsed.warnings, 5, 120)
  }
}

/** 把 AI 返回的知识点合并进已有标签，保持去重与数量上限 */
export function mergeReviewKnowledgePoints(
  existing: string[] | undefined,
  review: { name: string }[]
): string[] {
  return normalizeKnowledgePoints([...(existing ?? []), ...review.map((item) => item.name)])
}
