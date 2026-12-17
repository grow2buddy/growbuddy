import type { CoachAction, CoachActionType, CoachFacts } from './types'

export interface CoachModelOutput {
  message: string
  action: CoachAction
  evidence: string[]
}

export type CoachValidationResult =
  | { ok: true; value: CoachModelOutput }
  | { ok: false; reason: string }

const MESSAGE_MAX = 80
const TITLE_MAX = 20
const STEP_MAX = 20
const STEPS_MAX = 3

/** 排名、兄弟姐妹比较与诊断式表述一律拒绝 */
const FORBIDDEN_PHRASES = [
  '排名',
  '名次',
  '倒数',
  '比哥哥',
  '比姐姐',
  '比弟弟',
  '比妹妹',
  '诊断',
  '多动症',
  '自闭症',
  '抑郁症',
  '焦虑症'
]

function stripFence(raw: string): string {
  const text = raw.trim()
  if (!text.startsWith('```')) return text
  return text
    .replace(/^```[a-zA-Z]*\s*/, '')
    .replace(/```$/, '')
    .trim()
}

function normalizeNumber(value: string): string {
  const num = Number(value)
  if (!Number.isFinite(num)) return value
  return String(num)
}

/** facts 允许的数字：数值本身 + 字符串里的数字片段（日期、百分比等） */
export function allowedNumbersFromFacts(facts: CoachFacts, extra: string[] = []): Set<string> {
  const allowed = new Set<string>()
  const push = (text: string): void => {
    for (const match of text.match(/-?\d+(?:\.\d+)?/g) ?? []) {
      allowed.add(normalizeNumber(match))
    }
  }
  for (const value of Object.values(facts)) {
    if (typeof value === 'number') {
      allowed.add(normalizeNumber(String(value)))
    } else if (typeof value === 'string') {
      push(value)
    }
  }
  for (const text of extra) push(text)
  return allowed
}

/** evidence 指向的 facts 字段必须真实存在，允许带 facts. 前缀 */
export function resolveEvidencePath(facts: CoachFacts, path: string): string | null {
  const key = path.trim().replace(/^facts\./, '')
  if (!key || !(key in facts)) return null
  return key
}

function validTime(time: string): boolean {
  if (!/^\d{1,2}:\d{2}$/.test(time)) return false
  const [hour, minute] = time.split(':').map(Number)
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
}

/**
 * 二次校验：数字必须来自 facts、姓名必须一致、动作合法且唯一、长度受限。
 * 任何一项不通过都返回原因，由调用方降级到本地模板。
 */
export function validateCoachOutput(
  raw: string,
  input: {
    facts: CoachFacts
    allowedActions: CoachActionType[]
    defaultTime: string
    /** 其他孩子姓名：出现即拒绝，避免兄弟姐妹对比 */
    otherChildNames?: string[]
  }
): CoachValidationResult {
  const text = stripFence(raw)
  if (!text) return { ok: false, reason: 'empty' }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'not_json' }
  }
  if (!parsed || typeof parsed !== 'object') return { ok: false, reason: 'not_json' }
  const record = parsed as Record<string, unknown>

  const message = typeof record.message === 'string' ? record.message.trim() : ''
  if (!message) return { ok: false, reason: 'message_empty' }
  if (message.length > MESSAGE_MAX) return { ok: false, reason: 'message_too_long' }

  const rawAction = record.action
  if (!rawAction || typeof rawAction !== 'object') return { ok: false, reason: 'action_missing' }
  const actionRecord = rawAction as Record<string, unknown>
  const actionType = actionRecord.type
  if (actionType !== 'task' && actionType !== 'reminder' && actionType !== 'none') {
    return { ok: false, reason: 'action_type_invalid' }
  }
  if (!input.allowedActions.includes(actionType)) {
    return { ok: false, reason: 'action_type_not_allowed' }
  }
  const title = typeof actionRecord.title === 'string' ? actionRecord.title.trim() : ''
  if (!title) return { ok: false, reason: 'action_title_empty' }
  if (title.length > TITLE_MAX) return { ok: false, reason: 'action_title_too_long' }

  const rawSteps = actionRecord.steps
  const steps = Array.isArray(rawSteps) ? rawSteps : []
  if (steps.length > STEPS_MAX) return { ok: false, reason: 'steps_too_many' }
  for (const step of steps) {
    if (typeof step !== 'string') return { ok: false, reason: 'step_invalid' }
    if (step.trim().length > STEP_MAX) return { ok: false, reason: 'step_too_long' }
  }

  const time = typeof actionRecord.time === 'string' ? actionRecord.time.trim() : ''
  if (!validTime(time)) return { ok: false, reason: 'time_invalid' }

  const childId = typeof actionRecord.childId === 'string' ? actionRecord.childId : ''
  if (childId !== input.facts.childId) return { ok: false, reason: 'child_mismatch' }

  const fullText = [message, title, ...steps].join('\n')
  for (const name of input.otherChildNames ?? []) {
    const trimmed = name.trim()
    if (trimmed && fullText.includes(trimmed)) return { ok: false, reason: 'sibling_name' }
  }
  for (const phrase of FORBIDDEN_PHRASES) {
    if (fullText.includes(phrase)) return { ok: false, reason: `forbidden_phrase:${phrase}` }
  }

  const allowedNumbers = allowedNumbersFromFacts(input.facts, [input.defaultTime, time])
  for (const match of fullText.match(/-?\d+(?:\.\d+)?/g) ?? []) {
    if (!allowedNumbers.has(normalizeNumber(match))) {
      return { ok: false, reason: `unknown_number:${match}` }
    }
  }

  const rawEvidence = record.evidence
  if (!Array.isArray(rawEvidence) || rawEvidence.length === 0) {
    return { ok: false, reason: 'evidence_missing' }
  }
  const evidence: string[] = []
  for (const item of rawEvidence) {
    if (typeof item !== 'string') return { ok: false, reason: 'evidence_invalid' }
    const key = resolveEvidencePath(input.facts, item)
    if (!key) return { ok: false, reason: 'evidence_unknown' }
    evidence.push(key)
  }

  return {
    ok: true,
    value: {
      message,
      action: {
        type: actionType,
        title,
        steps: steps.map((step) => String(step).trim()).filter(Boolean),
        time,
        childId
      },
      evidence
    }
  }
}
