/** 家长端无操作自动退出的分钟数上限，与设置里输入框保持一致 */
export const PARENT_IDLE_MAX_MINUTES = 120

/** 把设置里的分钟数换算成毫秒；0、负数、非法值一律当作关闭 */
export function parentIdleExitMs(minutes: number | null | undefined): number {
  const value = Number(minutes)
  if (!Number.isFinite(value) || value <= 0) return 0
  const clamped = Math.min(PARENT_IDLE_MAX_MINUTES, Math.max(1, Math.round(value)))
  return clamped * 60_000
}

/** 家长端是否已经闲置到该自动退回孩子端 */
export function shouldExitParentMode(
  lastActiveAt: number,
  now: number,
  minutes: number | null | undefined
): boolean {
  const idleMs = parentIdleExitMs(minutes)
  if (idleMs <= 0) return false
  return now - lastActiveAt >= idleMs
}
