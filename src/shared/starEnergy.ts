/**
 * 星能（⭐）纯函数模块：状态 / 流水规范化、学习产出幂等与日限、扣款与退款。
 *
 * 设计口径（见 docs/buddy.md §7）：
 * - 唯一来源是学习板块，每日总产出上限 5；分动作日限由规则控制。
 * - 产出以 `(childId, sourceKind, sourceId)` 唯一约束防重，重放同步 / 修改原记录不重复发奖。
 * - 余额、当日总数、分类次数与流水必须可对账；任何一步校验失败都不写业务记录。
 * - 本模块只做纯计算，不碰存储、同步与网络；桌面裁决与移动端预检共用同一套规则。
 */

import type {
  StarEnergyLog,
  StarEnergyRules,
  StarEnergyState,
  StarEnergyStudyKind,
} from './types'
import { nowISO, todayKey, uid } from './date'

/** 四类学习动作的默认产出规则：点数 + 分类日限；总日限固定 5 */
export const DEFAULT_STAR_ENERGY_RULES: StarEnergyRules = {
  dailyCap: 5,
  kinds: {
    studyHomework: { points: 1, dailyLimit: 2 },
    studyKnowledge: { points: 1, dailyLimit: 2 },
    studyScores: { points: 1, dailyLimit: 1 },
    reciteAttempts: { points: 1, dailyLimit: 1 }
  }
}

const STUDY_KINDS: StarEnergyStudyKind[] = [
  'studyHomework',
  'studyKnowledge',
  'studyScores',
  'reciteAttempts'
]

function nonNegativeInt(value: unknown, fallback: number): number {
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) return fallback
  return n
}

/** 规范化家长侧规则：非法、负数、非整数或未知动作一律回落默认值 */
export function normalizeStarEnergyRules(input: unknown): StarEnergyRules {
  const source = (input && typeof input === 'object' ? input : {}) as Partial<StarEnergyRules>
  const rulesKinds = (source.kinds && typeof source.kinds === 'object' ? source.kinds : {}) as Record<
    string,
    { points?: unknown; dailyLimit?: unknown } | undefined
  >
  const kinds = { ...DEFAULT_STAR_ENERGY_RULES.kinds }
  for (const kind of STUDY_KINDS) {
    const entry = rulesKinds[kind]
    kinds[kind] = {
      points: nonNegativeInt(entry?.points, DEFAULT_STAR_ENERGY_RULES.kinds[kind].points),
      dailyLimit: nonNegativeInt(entry?.dailyLimit, DEFAULT_STAR_ENERGY_RULES.kinds[kind].dailyLimit)
    }
  }
  return {
    dailyCap: Math.max(1, nonNegativeInt(source.dailyCap, DEFAULT_STAR_ENERGY_RULES.dailyCap)),
    kinds
  }
}

/** 取某动作的默认 / 配置点数 */
export function pointsFor(rules: StarEnergyRules, kind: StarEnergyStudyKind): number {
  return rules.kinds[kind]?.points ?? DEFAULT_STAR_ENERGY_RULES.kinds[kind].points
}

/** 取某动作的分类日限 */
export function dailyLimitFor(rules: StarEnergyRules, kind: StarEnergyStudyKind): number {
  return rules.kinds[kind]?.dailyLimit ?? DEFAULT_STAR_ENERGY_RULES.kinds[kind].dailyLimit
}

function emptyByKind(): Record<StarEnergyStudyKind, number> {
  return {
    studyHomework: 0,
    studyKnowledge: 0,
    studyScores: 0,
    reciteAttempts: 0
  }
}

/** 规范化单条星能状态；跨日计数由读取方在产出 / 扣款前按 today 重置 */
export function normalizeStarEnergyState(raw: unknown, fallbackChildId: string, today: string): StarEnergyState {
  const base: StarEnergyState = {
    childId: fallbackChildId,
    starEnergy: 0,
    starEnergyDate: today,
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: emptyByKind()
  }
  if (!raw || typeof raw !== 'object') return base
  const input = raw as Partial<StarEnergyState>
  const childId = typeof input.childId === 'string' && input.childId ? input.childId : fallbackChildId
  const byKind = { ...emptyByKind() }
  const rawByKind = input.starEnergyEarnedByKind
  if (rawByKind && typeof rawByKind === 'object') {
    for (const kind of STUDY_KINDS) {
      byKind[kind] = nonNegativeInt(rawByKind[kind], 0)
    }
  }
  const state: StarEnergyState = {
    childId,
    starEnergy: nonNegativeInt(input.starEnergy, 0),
    starEnergyDate: typeof input.starEnergyDate === 'string' && input.starEnergyDate ? input.starEnergyDate : today,
    starEnergyEarnedToday: nonNegativeInt(input.starEnergyEarnedToday, 0),
    starEnergyEarnedByKind: byKind
  }
  return rollDayIfNeeded(state, today) ?? state
}

/** 跨日重置：只清当日计数，不动余额与流水；空态原样返回 */
export function rollDayIfNeeded(state: StarEnergyState | null | undefined, today: string): StarEnergyState | null | undefined {
  if (!state) return state
  if (state.starEnergyDate === today) return state
  return {
    ...state,
    starEnergyDate: today,
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: emptyByKind()
  }
}

/** 规范化状态数组（按孩子去重，保留第一条） */
export function normalizeStarEnergyStates(input: unknown, today: string): StarEnergyState[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<string>()
  const out: StarEnergyState[] = []
  for (const raw of input) {
    const state = normalizeStarEnergyState(raw, '', today)
    if (!state.childId || seen.has(state.childId)) continue
    seen.add(state.childId)
    out.push(state)
  }
  return out
}

/** 规范化单条流水；结构不合法返回 null */
export function normalizeStarEnergyLog(raw: unknown): StarEnergyLog | null {
  if (!raw || typeof raw !== 'object') return null
  const input = raw as Partial<StarEnergyLog>
  const amount = nonNegativeInt(input.amount, 0)
  if (!input.id || typeof input.id !== 'string') return null
  if (!input.childId || typeof input.childId !== 'string') return null
  if (!input.sourceId || typeof input.sourceId !== 'string') return null
  const direction = input.direction === 'spend' || input.direction === 'refund' ? input.direction : 'earn'
  if (amount <= 0) return null
  return {
    id: input.id,
    childId: input.childId,
    direction,
    sourceKind: (input.sourceKind as StarEnergyLog['sourceKind']) ?? 'studyHomework',
    sourceId: input.sourceId,
    amount,
    date: typeof input.date === 'string' && input.date ? input.date : todayKey(),
    at: typeof input.at === 'string' && input.at ? input.at : nowISO(),
    relatedLogId: typeof input.relatedLogId === 'string' ? input.relatedLogId : undefined
  }
}

/** 规范化流水数组（过滤非法项） */
export function normalizeStarEnergyLogs(input: unknown): StarEnergyLog[] {
  if (!Array.isArray(input)) return []
  const out: StarEnergyLog[] = []
  for (const raw of input) {
    const log = normalizeStarEnergyLog(raw)
    if (log) out.push(log)
  }
  return out
}

/** 取指定孩子的状态（未规范化时按空态兜底） */
export function findStarEnergyState(states: StarEnergyState[], childId: string): StarEnergyState | undefined {
  return states.find((state) => state.childId === childId)
}

/** 当前余额，缺省 0 */
export function starEnergyBalance(states: StarEnergyState[], childId: string): number {
  return findStarEnergyState(states, childId)?.starEnergy ?? 0
}

/** 是否已为该学习事件发过奖（幂等键：孩子 + 动作 + 来源 id） */
function alreadyEarned(logs: StarEnergyLog[], childId: string, kind: StarEnergyStudyKind, sourceId: string): boolean {
  return logs.some(
    (log) =>
      log.direction === 'earn' &&
      log.childId === childId &&
      log.sourceKind === kind &&
      log.sourceId === sourceId
  )
}

export type EarnBlockReason = 'duplicate' | 'daily-cap' | 'kind-cap'

export interface EarnResult {
  states: StarEnergyState[]
  logs: StarEnergyLog[]
  earned: number
  reason?: EarnBlockReason
}

export interface EarnInput {
  childId: string
  kind: StarEnergyStudyKind
  sourceId: string
  rules: StarEnergyRules
  today?: string
  at?: string
}

/**
 * 学习产出星能。纯函数：返回新的 states / logs，不改入参。
 * - 重复事件（幂等键命中）→ 不发奖，reason = duplicate
 * - 达到总日限 → 不发奖，reason = daily-cap
 * - 达到分类日限 → 不发奖，reason = kind-cap
 * - 正常产出：余额、当日总数、分类计数与流水同增。
 */
export function applyEarnStarEnergy(
  states: StarEnergyState[],
  logs: StarEnergyLog[],
  input: EarnInput
): EarnResult {
  const today = input.today ?? todayKey()
  const at = input.at ?? nowISO()
  const { childId, kind, sourceId, rules } = input

  if (alreadyEarned(logs, childId, kind, sourceId)) {
    return { states, logs, earned: 0, reason: 'duplicate' }
  }

  const existing = rollDayIfNeeded(findStarEnergyState(states, childId) ?? null, today)
  const base: StarEnergyState = existing ?? {
    childId,
    starEnergy: 0,
    starEnergyDate: today,
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: emptyByKind()
  }

  if (base.starEnergyEarnedToday >= rules.dailyCap) {
    return { states, logs, earned: 0, reason: 'daily-cap' }
  }
  if (base.starEnergyEarnedByKind[kind] >= dailyLimitFor(rules, kind)) {
    return { states, logs, earned: 0, reason: 'kind-cap' }
  }

  const points = Math.min(
    pointsFor(rules, kind),
    rules.dailyCap - base.starEnergyEarnedToday
  )
  if (points <= 0) {
    return { states, logs, earned: 0, reason: 'daily-cap' }
  }

  const nextState: StarEnergyState = {
    ...base,
    starEnergy: base.starEnergy + points,
    starEnergyEarnedToday: base.starEnergyEarnedToday + points,
    starEnergyEarnedByKind: {
      ...base.starEnergyEarnedByKind,
      [kind]: base.starEnergyEarnedByKind[kind] + points
    }
  }
  const nextStates = upsertState(states, nextState)
  const log: StarEnergyLog = {
    id: uid('se'),
    childId,
    direction: 'earn',
    sourceKind: kind,
    sourceId,
    amount: points,
    date: today,
    at
  }
  return { states: nextStates, logs: [...logs, log], earned: points }
}

function upsertState(states: StarEnergyState[], next: StarEnergyState): StarEnergyState[] {
  const idx = states.findIndex((state) => state.childId === next.childId)
  if (idx === -1) return [...states, next]
  const copy = [...states]
  copy[idx] = next
  return copy
}

export interface SpendInput {
  childId: string
  sourceKind: 'reward' | 'theme' | 'petCare'
  sourceId: string
  amount: number
  today?: string
  at?: string
}

export interface SpendResult {
  states: StarEnergyState[]
  logs: StarEnergyLog[]
  ok: boolean
  /** 余额不足时为 true */
  insufficient?: boolean
}

/** 扣款：余额充足才扣；不足原样返回，不允许透支 */
export function applySpendStarEnergy(
  states: StarEnergyState[],
  logs: StarEnergyLog[],
  input: SpendInput
): SpendResult {
  const today = input.today ?? todayKey()
  const at = input.at ?? nowISO()
  const amount = Math.floor(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) {
    return { states, logs, ok: false, insufficient: true }
  }
  const current = rollDayIfNeeded(findStarEnergyState(states, input.childId) ?? null, today)
  const base: StarEnergyState = current ?? {
    childId: input.childId,
    starEnergy: 0,
    starEnergyDate: today,
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: emptyByKind()
  }
  if (base.starEnergy < amount) {
    return { states, logs, ok: false, insufficient: true }
  }
  const nextState: StarEnergyState = { ...base, starEnergy: base.starEnergy - amount }
  const nextStates = upsertState(states, nextState)
  const log: StarEnergyLog = {
    id: uid('se'),
    childId: input.childId,
    direction: 'spend',
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    amount,
    date: today,
    at
  }
  return { states: nextStates, logs: [...logs, log], ok: true }
}

export interface RefundInput {
  childId: string
  sourceKind: 'reward' | 'theme' | 'petCare'
  sourceId: string
  amount: number
  /** 原 spend 流水 id；找不到时可缺省 */
  relatedLogId?: string
  today?: string
  at?: string
}

export interface RefundResult {
  states: StarEnergyState[]
  logs: StarEnergyLog[]
  ok: boolean
}

/** 退款：按原成交快照返还星能；返还额不计入当日产出计数 */
export function applyRefundStarEnergy(
  states: StarEnergyState[],
  logs: StarEnergyLog[],
  input: RefundInput
): RefundResult {
  const today = input.today ?? todayKey()
  const at = input.at ?? nowISO()
  const amount = Math.floor(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) return { states, logs, ok: false }
  const current = rollDayIfNeeded(findStarEnergyState(states, input.childId) ?? null, today)
  const base: StarEnergyState = current ?? {
    childId: input.childId,
    starEnergy: 0,
    starEnergyDate: today,
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: emptyByKind()
  }
  const nextState: StarEnergyState = { ...base, starEnergy: base.starEnergy + amount }
  const nextStates = upsertState(states, nextState)
  const log: StarEnergyLog = {
    id: uid('se'),
    childId: input.childId,
    direction: 'refund',
    sourceKind: input.sourceKind,
    sourceId: input.sourceId,
    amount,
    date: today,
    at,
    relatedLogId: input.relatedLogId
  }
  return { states: nextStates, logs: [...logs, log], ok: true }
}
