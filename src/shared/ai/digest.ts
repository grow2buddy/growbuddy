import type { TaskSchedule, TaskScheduleType } from '../types'
import { asConfidence, asString, asStringArray, parseJsonLoose } from './json'
import { isValidMemoryKind, type IncomingMemory } from './memory'

export interface DigestSuggestion {
  title: string
  content: string
  refId?: string
}

export interface DigestTaskIdea {
  title: string
  reason?: string
  steps: string[]
  schedule: TaskSchedule
}

/** AI 每日/每周总结的落库结果 */
export interface DigestOutcome {
  childId: string
  date: string
  memories: IncomingMemory[]
  summary?: { title: string; content: string }
  suggestions: DigestSuggestion[]
  taskIdeas: DigestTaskIdea[]
  encouragement?: string
  model?: string
}

function asSchedule(value: unknown): TaskSchedule {
  const source = (value ?? {}) as Record<string, unknown>
  const rawType = asString(source.type, 10)
  const type: TaskScheduleType =
    rawType === 'once' || rawType === 'weekly' ? rawType : 'daily'
  const time = asString(source.time, 5)
  const schedule: TaskSchedule = { type }
  if (/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) schedule.time = time
  if (type === 'once') {
    const date = asString(source.date, 10)
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) schedule.date = date
  }
  if (type === 'weekly') {
    const weekdays = Array.isArray(source.weekdays)
      ? source.weekdays
          .map((day) => Number(day))
          .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6)
      : []
    schedule.weekdays = weekdays.length > 0 ? [...new Set(weekdays)] : [1]
  }
  return schedule
}

/** 严格按 schema 解析模型 JSON，字段不合法时丢弃而不是整段失败 */
export function parseDigestOutcome(
  text: string,
  base: { childId: string; date: string; model?: string }
): DigestOutcome | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null

  const memories: IncomingMemory[] = []
  if (Array.isArray(parsed.memories)) {
    for (const item of parsed.memories.slice(0, 5)) {
      const source = (item ?? {}) as Record<string, unknown>
      const kind = source.kind
      const content = asString(source.content, 80)
      if (!isValidMemoryKind(kind) || !content) continue
      memories.push({
        kind,
        content,
        confidence: asConfidence(source.confidence, 0.6),
        evidence: asStringArray(source.evidence, 3, 60)
      })
    }
  }

  const suggestions: DigestSuggestion[] = []
  if (Array.isArray(parsed.suggestions)) {
    for (const item of parsed.suggestions.slice(0, 3)) {
      const source = (item ?? {}) as Record<string, unknown>
      const content = asString(source.content, 300)
      if (!content) continue
      suggestions.push({
        title: asString(source.title, 40) || '项目优化建议',
        content,
        refId: asString(source.refId, 40) || undefined
      })
    }
  }

  const taskIdeas: DigestTaskIdea[] = []
  if (Array.isArray(parsed.taskIdeas)) {
    for (const item of parsed.taskIdeas.slice(0, 2)) {
      const source = (item ?? {}) as Record<string, unknown>
      const title = asString(source.title, 40)
      if (!title) continue
      const steps = asStringArray(source.steps, 5, 60)
      taskIdeas.push({
        title,
        reason: asString(source.reason, 200) || undefined,
        steps: steps.length > 0 ? steps : ['完成一次'],
        schedule: asSchedule(source.schedule)
      })
    }
  }

  const summarySource = (parsed.summary ?? {}) as Record<string, unknown>
  const summaryContent = asString(summarySource.content, 600)
  const encouragement = asString(parsed.encouragement, 120)

  return {
    ...base,
    memories,
    summary: summaryContent
      ? { title: asString(summarySource.title, 40) || '成长小结', content: summaryContent }
      : undefined,
    suggestions,
    taskIdeas,
    encouragement: encouragement || undefined
  }
}
