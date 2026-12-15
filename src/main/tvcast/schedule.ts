/** 电视投屏的纯函数：时间匹配与数值约束，便于单元测试 */

import type { TvPushSlot, TvPushSlotKind } from '../../shared/types'

export const TV_CAST_GRACE_MINUTES = 10
export const TV_CAST_MIN_REFRESH_SECONDS = 10
export const TV_CAST_MAX_REFRESH_SECONDS = 300
/** 视频模式下最短刷新周期，避免过于频繁地重新编码和切换画面 */
export const VIDEO_MIN_REFRESH_SECONDS = 30
/** 视频比刷新周期多出的缓冲时长，防止新视频还没接上旧视频就播完 */
export const VIDEO_EXTRA_SECONDS = 90
/** 电视连续无响应多少次后自动停止投屏（约 3 分钟），避免离线时反复渲染和编码 4K 视频 */
export const MAX_CAST_FAILURE_STREAK = 6

/**
 * 自动投屏失败后的重试间隔：首次 30 秒，每连续失败一次翻倍，最长 5 分钟。
 * 电视被关机或断网时不再每 30 秒重试一次，既省电也少刷告警。
 */
export const AUTO_RETRY_BASE_MS = 30_000
export const AUTO_RETRY_MAX_MS = 300_000

export function autoRetryDelayMs(failStreak: number): number {
  if (!Number.isFinite(failStreak) || failStreak <= 0) return AUTO_RETRY_BASE_MS
  const steps = Math.min(8, Math.floor(failStreak))
  return Math.min(AUTO_RETRY_MAX_MS, AUTO_RETRY_BASE_MS * 2 ** (steps - 1))
}

/**
 * 首次推流是异步的，期间会话可能已被 stopSession 中止（电视关机、家长停止）。
 * 只有当前 session 仍指向刚创建的会话对象时，才允许继续挂定时器。
 */
export function canAttachSessionTimers<T>(created: T, active: T | null | undefined): boolean {
  return created !== null && created !== undefined && created === active
}

export function shouldStopCastAfterFailures(streak: number): boolean {
  return streak >= MAX_CAST_FAILURE_STREAK
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

export function localDateKey(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

/** 把 HH:mm 转成当天第几分钟，非法值返回 null */
export function minutesOfTime(value: string): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

/**
 * 找出此刻应当触发的投屏时间点。
 * 允许迟到 graceMinutes 分钟内补投，已触发过的 key 会跳过。
 */
export function dueCastSlot(
  now: Date,
  times: string[],
  fired: Set<string>,
  graceMinutes = TV_CAST_GRACE_MINUTES
): { key: string; time: string } | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  for (const time of times) {
    const target = minutesOfTime(time)
    if (target === null) continue
    const diff = nowMinutes - target
    if (diff < 0 || diff > graceMinutes) continue
    const key = `${localDateKey(now)} ${time}`
    if (fired.has(key)) continue
    return { key, time }
  }
  return null
}

export function clampRefreshSeconds(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 30
  return Math.min(
    TV_CAST_MAX_REFRESH_SECONDS,
    Math.max(TV_CAST_MIN_REFRESH_SECONDS, Math.round(num))
  )
}

/** 是否为周六或周日 */
export function isWeekend(now: Date): boolean {
  const day = now.getDay()
  return day === 0 || day === 6
}

/**
 * 找出此刻应当触发的分时段引导推送。
 * 仅识别启用的时段，允许迟到 graceMinutes 分钟内补投，当天同一段只触发一次。
 */
export function duePushSlot(
  now: Date,
  slots: TvPushSlot[],
  fired: Set<string>,
  graceMinutes = TV_CAST_GRACE_MINUTES
): { key: string; slot: TvPushSlot } | null {
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  for (const slot of slots) {
    if (!slot.enabled) continue
    const target = minutesOfTime(slot.time)
    if (target === null) continue
    const diff = nowMinutes - target
    if (diff < 0 || diff > graceMinutes) continue
    const key = `push:${localDateKey(now)} ${slot.kind}`
    if (fired.has(key)) continue
    return { key, slot }
  }
  return null
}

/**
 * 在场校验闸门。
 * requirePresent 关闭时不校验；开启后按真实在场状态决定是否拦截。
 * 在场信号源尚未接入（present === null）时不拦截：既不把无信号误判为有人，
 * 也避免在没有传感器时把到点推送全部挡掉。接入人体传感器后传入真实布尔即可。
 */
export function presenceGate(requirePresent: boolean, present: boolean | null): boolean {
  if (!requirePresent) return true
  if (present === null) return true
  return present
}

/** 按当前时刻兜底判断所属引导时段；不在覆盖区间返回 null */
export function pushSegmentOf(now: Date): TvPushSlotKind | null {
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (minutes >= 6 * 60 && minutes < 11 * 60) return 'morning'
  if (minutes >= 11 * 60 && minutes < 17 * 60) return 'afternoon'
  if (minutes >= 17 * 60 && minutes < 22 * 60) return 'evening'
  return null
}

/** 视频模式实际使用的刷新周期 */
export function videoRefreshSeconds(value: unknown): number {
  return Math.max(VIDEO_MIN_REFRESH_SECONDS, clampRefreshSeconds(value))
}

/** 每次编码的视频时长 = 刷新周期 + 缓冲 */
export function videoSegmentSeconds(value: unknown): number {
  return videoRefreshSeconds(value) + VIDEO_EXTRA_SECONDS
}

export function clampDurationMinutes(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return 30
  return Math.min(240, Math.max(0, Math.round(num)))
}

/** 根据时长计算结束时间，0 表示不自动结束 */
export function sessionEndsAt(startedAt: number, durationMinutes: number): number | null {
  const minutes = clampDurationMinutes(durationMinutes)
  return minutes > 0 ? startedAt + minutes * 60_000 : null
}

/** 有正在进行的计时、且没有被家长手动关闭过，才自动开始投屏 */
export function shouldStartTimerCast(input: {
  autoCast: boolean
  hasRenderer: boolean
  casting: boolean
  runningTimerIds: string[]
  dismissed: Set<string>
}): boolean {
  if (!input.autoCast || !input.hasRenderer || input.casting) return false
  return input.runningTimerIds.some((id) => !input.dismissed.has(id))
}

/** 由计时触发的投屏，在所有计时结束后自动停止 */
export function shouldStopTimerCast(input: {
  timerTriggered: boolean
  runningTimerIds: string[]
}): boolean {
  return input.timerTriggered && input.runningTimerIds.length === 0
}

/** 有正在进行的闯关、且没有被家长手动关闭过，才自动开始投屏 */
export function shouldStartEpicCast(input: {
  autoCast: boolean
  hasRenderer: boolean
  casting: boolean
  activeEpic: boolean
  dismissed: boolean
}): boolean {
  if (!input.autoCast || !input.hasRenderer || input.casting) return false
  return input.activeEpic && !input.dismissed
}

/** 由闯关触发的投屏，在关卡关闭后自动停止 */
export function shouldStopEpicCast(input: {
  epicTriggered: boolean
  activeEpic: boolean
}): boolean {
  return input.epicTriggered && !input.activeEpic
}
