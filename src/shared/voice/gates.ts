/**
 * 出声闸门：预合成语音和实时语音是两套预算，这里只管前者。
 *
 * 产品口径（《角色语音包方案》第 7 章）：
 * - 主动出声每天最多 8 次、两次至少隔 90 秒；
 * - 孩子自己点的（priority 3）不占主动额度，也不受免打扰时段限制——
 *   他既然伸手点了，就是想听；夜里想彻底安静用静音开关；
 * - 同一句 30 秒内不重播，避免连点变成复读机。
 */

export const VOICE_DAILY_LIMIT = 8
export const VOICE_MIN_GAP_MS = 90_000
export const VOICE_SAME_LINE_MS = 30_000

/** 3 = 孩子点的；2 = 打卡/进化这类事件；1 = 主动引导 */
export type VoicePriority = 1 | 2 | 3

export interface VoiceGateState {
  /** 本地日期 YYYY-M-D，跨天清零 */
  day: string
  /** 今天主动出声次数（priority < 3） */
  plays: number
  /** 上一次出声时间 */
  lastAt: number
  /** 最近说过的句子，用于同句去重 */
  recent: { id: string; at: number }[]
}

export type VoiceBlockReason =
  | 'disabled'
  | 'muted'
  | 'quiet'
  | 'busy'
  | 'repeat'
  | 'daily-cap'
  | 'gap'
  | 'missing'

export interface VoiceGateRequest {
  now: number
  id: string
  priority: VoicePriority
  /** 角色开关（家长端） */
  enabled: boolean
  /** 全局静音 */
  muted: boolean
  /** 免打扰时段 */
  quiet: boolean
  /** 正在按住说话 / 正在播报 / 终端忙 */
  busy: boolean
}

export interface VoiceGateDecision {
  ok: boolean
  reason?: VoiceBlockReason
}

export function voiceDayKey(now: number): string {
  const date = new Date(now)
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`
}

export function emptyVoiceGateState(now: number): VoiceGateState {
  return { day: voiceDayKey(now), plays: 0, lastAt: 0, recent: [] }
}

/** 跨天清零；顺手丢掉过期的去重记录 */
export function rollVoiceGateState(state: VoiceGateState, now: number): VoiceGateState {
  const day = voiceDayKey(now)
  const recent = state.recent.filter((item) => now - item.at < VOICE_SAME_LINE_MS)
  if (state.day === day) {
    return recent.length === state.recent.length ? state : { ...state, recent }
  }
  return { day, plays: 0, lastAt: 0, recent }
}

export function canPlayVoice(state: VoiceGateState, request: VoiceGateRequest): VoiceGateDecision {
  if (!request.enabled) return { ok: false, reason: 'disabled' }
  if (request.muted) return { ok: false, reason: 'muted' }
  // 免打扰只拦"自己跳出来说话"；孩子主动点的照常出声，否则点了没反应像坏了
  if (request.quiet && request.priority < 3) return { ok: false, reason: 'quiet' }
  if (request.busy) return { ok: false, reason: 'busy' }

  const rolled = rollVoiceGateState(state, request.now)
  if (request.priority < 3) {
    const repeated = rolled.recent.some(
      (item) => item.id === request.id && request.now - item.at < VOICE_SAME_LINE_MS
    )
    if (repeated) return { ok: false, reason: 'repeat' }
    if (rolled.plays >= VOICE_DAILY_LIMIT) return { ok: false, reason: 'daily-cap' }
    if (rolled.lastAt && request.now - rolled.lastAt < VOICE_MIN_GAP_MS) {
      return { ok: false, reason: 'gap' }
    }
  }
  return { ok: true }
}

/** 记一次出声；主动出声才计数 */
export function markVoicePlayed(
  state: VoiceGateState,
  request: VoiceGateRequest
): VoiceGateState {
  const rolled = rollVoiceGateState(state, request.now)
  const recent = [...rolled.recent, { id: request.id, at: request.now }].slice(-12)
  return {
    day: rolled.day,
    plays: rolled.plays + (request.priority < 3 ? 1 : 0),
    // 只有主动出声才刷新"间隔"，否则孩子点一下就会把打卡庆祝挤掉
    lastAt: request.priority < 3 ? request.now : rolled.lastAt,
    recent
  }
}
