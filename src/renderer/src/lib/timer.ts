import type {
  AppData,
  Timer,
  TimerAction,
  TimerCreatedBy,
  TimerSource
} from '@shared/types'
import { uid } from './date'

export interface NewTimerInput {
  title: string
  emoji?: string
  minutes: number
  childId?: string | null
  source?: TimerSource
  createdBy?: TimerCreatedBy
  action?: TimerAction
  device?: string
  redemptionId?: string
  startedAt?: number
}

/** 统一构造入口：手动、兑换自动触发和将来其他自动触发都走这里 */
export function buildTimer(input: NewTimerInput): Timer {
  const minutes = Math.min(240, Math.max(1, Math.round(Number(input.minutes) || 1)))
  const started = input.startedAt ?? Date.now()
  return {
    id: uid('timer'),
    childId: input.childId ?? null,
    title: input.title.trim().slice(0, 20) || '计时器',
    emoji: input.emoji?.trim() || '⏱️',
    minutes,
    startedAt: new Date(started).toISOString(),
    endsAt: new Date(started + minutes * 60_000).toISOString(),
    status: 'running',
    source: input.source ?? 'manual',
    createdBy: input.createdBy ?? 'child',
    action: input.action ?? 'none',
    device: input.device?.trim() || undefined,
    redemptionId: input.redemptionId
  }
}

export function timerDurationMs(timer: Timer): number {
  const start = Date.parse(timer.startedAt)
  const end = Date.parse(timer.endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, end - start)
}

export function timerRemainingMs(timer: Timer, now = Date.now()): number {
  const end = Date.parse(timer.endsAt)
  if (!Number.isFinite(end)) return 0
  return Math.max(0, end - now)
}

export function isTimerEnded(timer: Timer, now = Date.now()): boolean {
  return timerRemainingMs(timer, now) <= 0
}

/** 0-100，已用时间占比；用于倒计时进度条 */
export function timerProgress(timer: Timer, now = Date.now()): number {
  const duration = timerDurationMs(timer)
  if (duration <= 0) return 100
  const remaining = timerRemainingMs(timer, now)
  return Math.min(100, Math.max(0, ((duration - remaining) / duration) * 100))
}

export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  }
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** 当前需要展示的计时：进行中的，以及刚结束还没确认的 */
export function visibleTimers(data: AppData | null, now = Date.now()): Timer[] {
  if (!data) return []
  return (data.timers ?? [])
    .filter((timer) => {
      if (timer.status === 'running') return true
      if (timer.status !== 'finished') return false
      const ended = Date.parse(timer.endedAt ?? timer.endsAt)
      return Number.isFinite(ended) && now - ended < 5 * 60 * 1000
    })
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))
}
