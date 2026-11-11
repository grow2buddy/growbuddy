import type { AppData, ScreenSession } from '@shared/types'

export function sessionDurationMs(session: ScreenSession): number {
  const start = Date.parse(session.startedAt)
  const end = Date.parse(session.endsAt)
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0
  return Math.max(0, end - start)
}

export function sessionRemainingMs(session: ScreenSession, now = Date.now()): number {
  const end = Date.parse(session.endsAt)
  if (!Number.isFinite(end)) return 0
  return Math.max(0, end - now)
}

export function isSessionEnded(session: ScreenSession, now = Date.now()): boolean {
  return sessionRemainingMs(session, now) <= 0
}

/** 0-100，已用时间占比；用于倒计时进度条 */
export function sessionProgress(session: ScreenSession, now = Date.now()): number {
  const duration = sessionDurationMs(session)
  if (duration <= 0) return 100
  const remaining = sessionRemainingMs(session, now)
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
export function visibleSessions(data: AppData | null, now = Date.now()): ScreenSession[] {
  if (!data) return []
  return (data.screenSessions ?? [])
    .filter((session) => {
      if (session.status === 'running') return true
      if (session.status !== 'finished') return false
      const ended = Date.parse(session.endedAt ?? session.endsAt)
      return Number.isFinite(ended) && now - ended < 5 * 60 * 1000
    })
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))
}
