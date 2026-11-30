import type { SyncParts } from '@shared/sync/types'
import type { Timer } from '@shared/types'

/** 从奖励库和兑换记录里收集可选的屏幕时间设备名，保持出现顺序并去重 */
export function screenDeviceOptions(parts: SyncParts | null): string[] {
  if (!parts) return []
  const seen = new Set<string>()
  const add = (value?: string) => {
    const device = value?.trim()
    if (device) seen.add(device)
  }
  for (const reward of parts.meta.rewards ?? []) {
    if (reward.type === 'screen') add(reward.device)
  }
  for (const record of parts.redemptions ?? []) {
    if (record.type === 'screen') add(record.device)
  }
  return [...seen]
}

/** 找到本机设备上状态仍为 running 的兑换屏幕时间计时；多条命中时取最新开始的一条 */
export function pickRunningScreenTimer(
  timers: Timer[] | undefined,
  device: string
): Timer | null {
  const target = device.trim()
  if (!target) return null
  const matched = (timers ?? [])
    .filter(
      (timer) =>
        timer.status === 'running' &&
        timer.source === 'reward' &&
        (timer.device ?? '').trim() === target
    )
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
  return matched[0] ?? null
}

/** 找到本机设备当前仍在倒计时内的兑换屏幕时间计时；到点后返回 null */
export function pickActiveScreenTimer(
  timers: Timer[] | undefined,
  device: string,
  now = Date.now()
): Timer | null {
  const timer = pickRunningScreenTimer(timers, device)
  if (!timer) return null
  const endsAt = Date.parse(timer.endsAt)
  return Number.isFinite(endsAt) && endsAt > now ? timer : null
}

/** 剩余毫秒，用于桌面 App 内横幅和悬浮窗文案 */
export function screenTimeRemainingMs(timer: Timer, now = Date.now()): number {
  const endsAt = Date.parse(timer.endsAt)
  if (!Number.isFinite(endsAt)) return 0
  return Math.max(0, endsAt - now)
}

/** 倒计时文案：超过 1 小时显示 h:mm:ss，否则 mm:ss */
export function formatScreenTimeRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const mm = String(minutes).padStart(2, '0')
  const ss = String(seconds).padStart(2, '0')
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`
}
