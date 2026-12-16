import type { MemoryKind, TaskSchedule } from '../types'
import { asString, asStringArray, parseJsonLoose } from './json'
import { isValidMemoryKind } from './memory'

export interface ReminderActionDraft {
  type: 'createReminder'
  title: string
  emoji: string
  times: string[]
  weekdays: number[] | null
  childId: string | null
  channel: 'system' | 'mi' | 'both'
}

export interface TaskActionDraft {
  type: 'createTask'
  title: string
  reason?: string
  steps: string[]
  schedule: TaskSchedule
  childId: string | null
}

export interface MemoryActionDraft {
  type: 'addMemory'
  kind: MemoryKind
  content: string
  tags: string[]
}

/**
 * 以下五类与终端语音小芽共用同一个执行器（`shared/ai/business.ts` 的
 * applyVoiceAction），模型只负责判意图，能不能办、办成什么样由业务函数决定。
 */
export interface CheckinActionDraft {
  type: 'checkin'
  activity: string
}

export interface QueryActionDraft {
  type: 'query'
  kind: 'today' | 'medals' | 'rewards' | 'timers'
}

export interface RedeemActionDraft {
  type: 'redeem'
  reward: string
}

export interface TimerActionDraft {
  type: 'timer'
  minutes: number
  title?: string
}

export interface ReciteActionDraft {
  type: 'recite'
  title: string
}

export type BusinessActionDraft =
  | CheckinActionDraft
  | QueryActionDraft
  | RedeemActionDraft
  | TimerActionDraft
  | ReciteActionDraft

export type AssistantActionDraft =
  | ReminderActionDraft
  | TaskActionDraft
  | MemoryActionDraft
  | BusinessActionDraft

/** 会改动数据的业务动作；query/recite 只回话，不进撤销列表 */
export function isBusinessWriteDraft(
  draft: AssistantActionDraft
): draft is CheckinActionDraft | RedeemActionDraft | TimerActionDraft {
  return draft.type === 'checkin' || draft.type === 'redeem' || draft.type === 'timer'
}

const QUERY_KINDS = ['today', 'medals', 'rewards', 'timers'] as const

export interface AssistantChatReply {
  reply: string
  actions: AssistantActionDraft[]
}

export interface ParseAssistantChatOptions {
  childIds: string[]
  today: string
}

const TIME_PATTERN = /^([01]?\d|2[0-3]):[0-5]\d$/
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function normalizeTime(value: unknown): string | null {
  if (typeof value !== 'string' || !TIME_PATTERN.test(value)) return null
  return value.padStart(5, '0')
}

function parseTimes(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const times = value
    .map((item) => normalizeTime(item))
    .filter((item): item is string => Boolean(item))
  return Array.from(new Set(times)).slice(0, 3)
}

function parseWeekdays(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length === 0) return null
  const days = Array.from(
    new Set(
      value.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6)
    )
  ).sort((a, b) => a - b)
  return days.length > 0 ? days : null
}

function parseChildId(value: unknown, childIds: string[]): string | null {
  return typeof value === 'string' && childIds.includes(value) ? value : null
}

function parseSchedule(value: unknown): TaskSchedule | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  const time = normalizeTime(raw.time) ?? undefined
  if (raw.type === 'daily') return { type: 'daily', time }
  if (raw.type === 'weekly') {
    const weekdays = parseWeekdays(raw.weekdays)
    if (!weekdays) return null
    return { type: 'weekly', weekdays, time }
  }
  if (raw.type === 'once') {
    if (typeof raw.date !== 'string' || !DATE_PATTERN.test(raw.date)) return null
    return { type: 'once', date: raw.date, time }
  }
  return null
}

function parseAction(
  value: unknown,
  options: ParseAssistantChatOptions
): AssistantActionDraft | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  if (raw.type === 'createReminder') {
    const title = asString(raw.title, 30)
    const times = parseTimes(raw.times)
    if (!title || times.length === 0) return null
    return {
      type: 'createReminder',
      title,
      emoji: asString(raw.emoji, 2) || '⏰',
      times,
      weekdays: parseWeekdays(raw.weekdays),
      childId: parseChildId(raw.childId, options.childIds),
      channel:
        raw.channel === 'mi' || raw.channel === 'both' ? raw.channel : 'system'
    }
  }
  if (raw.type === 'createTask') {
    const title = asString(raw.title, 40)
    const schedule = parseSchedule(raw.schedule)
    if (!title || !schedule) return null
    const steps = asStringArray(raw.steps, 5, 40)
    return {
      type: 'createTask',
      title,
      reason: asString(raw.reason, 120) || undefined,
      steps: steps.length > 0 ? steps : ['完成一次'],
      schedule,
      childId: parseChildId(raw.childId, options.childIds)
    }
  }
  if (raw.type === 'addMemory') {
    if (!isValidMemoryKind(raw.kind)) return null
    const content = asString(raw.content, 80)
    if (!content) return null
    return {
      type: 'addMemory',
      kind: raw.kind,
      content,
      tags: asStringArray(raw.tags, 6, 20)
    }
  }
  if (raw.type === 'checkin') {
    const activity = asString(raw.activity, 30)
    if (!activity) return null
    return { type: 'checkin', activity }
  }
  if (raw.type === 'query') {
    const kind = QUERY_KINDS.find((item) => item === raw.kind)
    if (!kind) return null
    return { type: 'query', kind }
  }
  if (raw.type === 'redeem') {
    const reward = asString(raw.reward, 30)
    if (!reward) return null
    return { type: 'redeem', reward }
  }
  if (raw.type === 'timer') {
    const minutes = Number(raw.minutes)
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 120) return null
    const title = asString(raw.title, 20) || undefined
    return { type: 'timer', minutes, title }
  }
  if (raw.type === 'recite') {
    const title = asString(raw.title, 30)
    if (!title) return null
    return { type: 'recite', title }
  }
  return null
}

/** 解析对话输出；非法动作直接丢弃，避免写入脏数据 */
export function parseAssistantChat(
  text: string,
  options: ParseAssistantChatOptions
): AssistantChatReply | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null
  const reply = asString(parsed.reply, 600)
  const actions = Array.isArray(parsed.actions)
    ? parsed.actions
        .map((item) => parseAction(item, options))
        .filter((item): item is AssistantActionDraft => Boolean(item))
        .slice(0, 3)
    : []
  if (!reply && actions.length === 0) return null
  return {
    reply: reply || '好的，已经按你说的安排好了。',
    actions
  }
}
