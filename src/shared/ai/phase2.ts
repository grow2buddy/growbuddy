import { asString, asStringArray, parseJsonLoose } from './json'

export interface HomeworkReviewResult {
  score?: number
  strengths: string[]
  mistakes: string[]
  tips: string[]
  encouragement: string
}

export interface DeskCheckResult {
  overall: string
  found: string[]
  missing: string[]
  suggestions: string[]
}

export interface SchoolReminderResult {
  title: string
  items: string[]
  clothing: string
  notes: string
}

function clampScore(value: unknown): number | undefined {
  const score = Number(value)
  if (!Number.isFinite(score)) return undefined
  return Math.max(1, Math.min(5, Math.round(score)))
}

export function parseHomeworkReview(text: string): HomeworkReviewResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  return {
    score: clampScore(parsed.score),
    strengths: asStringArray(parsed.strengths, 3, 120),
    mistakes: asStringArray(parsed.mistakes, 3, 120),
    tips: asStringArray(parsed.tips, 2, 120),
    encouragement: asString(parsed.encouragement, 120)
  }
}

export function parseDeskCheck(text: string): DeskCheckResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  return {
    overall: asString(parsed.overall, 20) || '未判断',
    found: asStringArray(parsed.found, 5, 60),
    missing: asStringArray(parsed.missing, 3, 60),
    suggestions: asStringArray(parsed.suggestions, 2, 120)
  }
}

export function parseSchoolReminder(text: string): SchoolReminderResult | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  return {
    title: asString(parsed.title, 40) || '今日上学提醒',
    items: asStringArray(parsed.items, 5, 60),
    clothing: asString(parsed.clothing, 60),
    notes: asString(parsed.notes, 60)
  }
}

export function parseEpicStageHint(text: string): string | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  return asString(parsed.hint, 120) || null
}
