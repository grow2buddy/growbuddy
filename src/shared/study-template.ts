/**
 * 作业录入的两个小工具：常用模板与连续布置。
 *
 * 模板全部从历史作业里推出来，不新增数据表：同一个标题布置过几次就算「常用」，
 * 一键把学科、标题、要求和知识点填回去，减少每天手打同一句话的摩擦。
 */
import type { StudyHomework } from './study'
import { addDays } from './date'
import { homeworkOf } from './study-logic'

export interface StudyHomeworkTemplate {
  subject: string
  title: string
  content?: string
  knowledgePoints: string[]
  /** 最近一次布置日期 YYYY-MM-DD */
  lastDate: string
  /** 布置过几次 */
  times: number
}

/** 连续布置最多支持的天数，超过这个数一定是误触 */
export const MAX_REPEAT_DAYS = 14

function titleKey(title: string): string {
  return title.normalize('NFKC').replace(/\s+/g, '').toLowerCase()
}

/**
 * 从历史作业里推常用模板。
 * 同标题只保留最近一次的内容；按「最近布置」排序，同学科优先。
 */
export function recentHomeworkTemplates(
  homework: StudyHomework[] | undefined,
  childId: string,
  options?: { subject?: string; limit?: number }
): StudyHomeworkTemplate[] {
  const limit = Math.max(1, Math.min(8, options?.limit ?? 4))
  const list = homeworkOf(homework, childId)
    .filter((item) => item.title?.trim())
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))

  const map = new Map<string, StudyHomeworkTemplate>()
  for (const item of list) {
    const key = titleKey(item.title)
    if (!key) continue
    const existing = map.get(key)
    if (existing) {
      existing.times += 1
      continue
    }
    map.set(key, {
      subject: item.subject,
      title: item.title.trim(),
      content: item.content?.trim() || undefined,
      knowledgePoints: [...(item.knowledgePoints ?? [])],
      lastDate: item.date,
      times: 1
    })
  }

  const templates = Array.from(map.values())
  const subject = options?.subject
  if (!subject) return templates.slice(0, limit)

  const preferred = templates.filter((item) => item.subject === subject)
  const rest = templates.filter((item) => item.subject !== subject)
  return [...preferred, ...rest].slice(0, limit)
}

/** 连续布置的日期列表：从 start 起连续 days 天（含当天） */
export function repeatHomeworkDates(start: string, days: number): string[] {
  const total = Math.max(1, Math.min(MAX_REPEAT_DAYS, Math.floor(days) || 1))
  const dates: string[] = []
  for (let index = 0; index < total; index += 1) dates.push(addDays(start, index))
  return dates
}

/** 连续布置时把截止日期按同样的天数往后挪；没填截止日期就保持空 */
export function shiftRepeatDueDate(dueDate: string | undefined, offset: number): string | undefined {
  if (!dueDate) return undefined
  return addDays(dueDate, offset)
}

/** 重复布置的展示文案，例如「连续 3 天 · 12月18日–12月20日」 */
export function repeatLabel(dates: string[]): string {
  if (dates.length <= 1) return '只布置今天'
  const first = dates[0]
  const last = dates[dates.length - 1]
  const fmt = (key: string) => `${Number(key.slice(5, 7))}月${Number(key.slice(8, 10))}日`
  return `连续 ${dates.length} 天 · ${fmt(first)}–${fmt(last)}`
}
