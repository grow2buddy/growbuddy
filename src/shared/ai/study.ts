import { asString, asStringArray, parseJsonLoose } from './json'
import { normalizeKnowledgePoints } from '../study'

export interface StudyHomeworkReviewResult {
  score?: number
  strengths: string[]
  mistakes: string[]
  tips: string[]
  encouragement: string
  knowledgePoints: { name: string; mastery: 'strong' | 'weak' }[]
  /** 结构化的下一步：讲解、口头练习、家长怎么陪 */
  actions: StudyActionPlan
}

export type StudyHomeworkDifficulty = 'easy' | 'normal' | 'hard'

/**
 * AI 输出的可执行动作。
 * 点评/解读这类描述性文字看完就完了，这三样才是能立刻用起来的部分：
 * 一句讲解、三道口头练习、给家长的辅导提示。
 */
export interface StudyActionPlan {
  /** 一句话讲清这个知识点，可直接念给孩子听 */
  explain: string
  /** 3 道同类口头练习，不需要纸笔 */
  drills: string[]
  /** 给家长的辅导提示：怎么问、别怎么说 */
  parentTips: string[]
}

/** 刚记录作业时的 AI 解读结果：讲练什么、难点与完成建议，不评价孩子 */
export interface StudyHomeworkBriefResult {
  summary: string
  difficulty: StudyHomeworkDifficulty
  focus: string[]
  tips: string[]
  encouragement: string
  actions: StudyActionPlan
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

export function emptyStudyActions(): StudyActionPlan {
  return { explain: '', drills: [], parentTips: [] }
}

/** 兼容旧数据：早于本版本生成的洞察没有 actions 字段 */
export function studyActionsOf(
  result: { actions?: Partial<StudyActionPlan> | null } | null | undefined
): StudyActionPlan {
  const actions = result?.actions
  if (!actions) return emptyStudyActions()
  return {
    explain: actions.explain ?? '',
    drills: Array.isArray(actions.drills) ? actions.drills : [],
    parentTips: Array.isArray(actions.parentTips) ? actions.parentTips : []
  }
}

/**
 * 解析结构化动作。
 * 既兼容 {"actions":{...}} 的嵌套写法，也兼容队列直接平铺三个字段的老格式；
 * 模型少给字段时返回空数组而不是报错，页面按有无分别渲染。
 */
export function parseStudyActions(parsed: Record<string, unknown>): StudyActionPlan {
  const raw =
    parsed.actions && typeof parsed.actions === 'object' && !Array.isArray(parsed.actions)
      ? (parsed.actions as Record<string, unknown>)
      : parsed
  return {
    explain: asString(raw.explain, 120),
    drills: asStringArray(raw.drills, 3, 60),
    parentTips: asStringArray(raw.parentTips, 2, 120)
  }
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
    knowledgePoints,
    actions: parseStudyActions(parsed)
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
    encouragement: asString(parsed.encouragement, 120),
    actions: parseStudyActions(parsed)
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
