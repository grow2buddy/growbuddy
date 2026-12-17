import type { SproutSettings } from '../types'
import type {
  SproutBudget,
  SproutHiddenReason,
  SproutPage,
  SproutState
} from './types'

/**
 * 出场策略：所有「该不该说话、还能说几次」的判断都收在这里。
 * 组件和状态机都不自己数数，免得同一份配额在三个地方各算一遍。
 */

/** 每 10 分钟最多几轮语音 */
export const VOICE_TURNS_PER_WINDOW = 3
/** 语音窗口长度 */
export const VOICE_WINDOW_MS = 10 * 60 * 1000
/** 每天最多几轮语音 */
export const VOICE_TURNS_PER_DAY = 40
/** 两轮之间的最短间隔：防连点、也给孩子一点反应时间 */
export const VOICE_COOLDOWN_MS = 20 * 1000
/** 静置多久入睡 */
export const SLEEP_AFTER_MS = 3 * 60 * 1000
/** 连点判定窗口 */
export const TAP_WINDOW_MS = 1600
/** 点击冷却 */
export const TAP_COOLDOWN_MS = 1200

/** 看板 / 家长端 / 游戏 / 关卡里一律不出现 */
export const HIDDEN_PAGES: SproutPage[] = []

export function localDayKey(now: number): string {
  const date = new Date(now)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function emptyBudget(now: number): SproutBudget {
  return {
    day: localDayKey(now),
    bubbles: 0,
    voiceTurns: 0,
    cooldownUntil: 0,
    recentTurns: [],
    introduced: []
  }
}

/** 跨天清零；顺手把过期的语音窗口一起丢掉 */
export function rollBudget(budget: SproutBudget, now: number): SproutBudget {
  const day = localDayKey(now)
  const recent = (budget.recentTurns ?? []).filter((at) => now - at < VOICE_WINDOW_MS)
  if (budget.day === day) {
    return recent.length === budget.recentTurns.length ? budget : { ...budget, recentTurns: recent }
  }
  return {
    day,
    bubbles: 0,
    voiceTurns: 0,
    cooldownUntil: 0,
    recentTurns: [],
    introduced: []
  }
}

/** "21:30" → 1290；格式不对返回 null */
export function parseHm(value: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((value ?? '').trim())
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/** 免打扰时段，支持跨午夜（21:30 → 07:00） */
export function isQuietWindow(now: number, from: string, to: string): boolean {
  const start = parseHm(from)
  const end = parseHm(to)
  if (start === null || end === null || start === end) return false
  const date = new Date(now)
  const minutes = date.getHours() * 60 + date.getMinutes()
  if (start < end) return minutes >= start && minutes < end
  return minutes >= start || minutes < end
}

export function isQuiet(settings: SproutSettings, now: number): boolean {
  return isQuietWindow(now, settings.sleepFrom, settings.sleepTo)
}

export function bubbleAllowance(settings: SproutSettings, budget: SproutBudget): number {
  if (!settings.guideEnabled) return 0
  return Math.max(0, settings.dailyBubbles - budget.bubbles)
}

export function canBubble(settings: SproutSettings, budget: SproutBudget): boolean {
  return bubbleAllowance(settings, budget) > 0
}

/** 这一页今天还没介绍过？ */
export function shouldIntroduce(
  settings: SproutSettings,
  budget: SproutBudget,
  page: SproutPage
): boolean {
  if (!settings.guideEnabled) return false
  return !budget.introduced.includes(page)
}

export function markIntroduced(budget: SproutBudget, page: SproutPage): SproutBudget {
  if (budget.introduced.includes(page)) return budget
  return { ...budget, introduced: [...budget.introduced, page] }
}

/** 语音冷却剩余毫秒；0 表示可以说话 */
export function voiceCooldownLeft(budget: SproutBudget, now: number): number {
  const hard = Math.max(0, budget.cooldownUntil - now)
  const recent = (budget.recentTurns ?? []).filter((at) => now - at < VOICE_WINDOW_MS)
  if (recent.length < VOICE_TURNS_PER_WINDOW) return hard
  // 窗口已满：要等到最早那一轮滑出窗口
  const earliest = Math.min(...recent)
  return Math.max(hard, earliest + VOICE_WINDOW_MS - now)
}

export function canSpeak(budget: SproutBudget, now: number): boolean {
  if (budget.voiceTurns >= VOICE_TURNS_PER_DAY) return false
  return voiceCooldownLeft(budget, now) <= 0
}

export function markVoiceTurn(budget: SproutBudget, now: number): SproutBudget {
  const recent = [...(budget.recentTurns ?? []).filter((at) => now - at < VOICE_WINDOW_MS), now]
  return {
    ...budget,
    voiceTurns: budget.voiceTurns + 1,
    cooldownUntil: now + VOICE_COOLDOWN_MS,
    recentTurns: recent
  }
}

/** 语音入口是否该置灰：没开、云端不可用、或者今天聊满了 */
export function voiceEntryState(
  settings: SproutSettings,
  budget: SproutBudget,
  now: number,
  ready: { cloudReady: boolean }
): 'ready' | 'cooldown' | 'exhausted' | 'unavailable' | 'disabled' {
  if (!settings.voiceEnabled) return 'disabled'
  if (!ready.cloudReady) return 'unavailable'
  if (budget.voiceTurns >= VOICE_TURNS_PER_DAY) return 'exhausted'
  if (voiceCooldownLeft(budget, now) > 0) return 'cooldown'
  return 'ready'
}

/** 外部隐藏原因 → 当前该不该显示 */
export function resolveHidden(
  settings: SproutSettings,
  external: SproutHiddenReason | null | undefined,
  phase: SproutState['phase']
): SproutHiddenReason | null {
  if (!settings.enabled) return 'disabled'
  if (external) return external
  if (phase === 'hidden') return 'disabled'
  return null
}
