/** 电视端轮询节奏的纯函数，不含 React 与网络依赖，便于单元测试 */

/** 电视断线后的最长重试间隔：电脑端关机时不再每 5–10 秒打一次 */
export const TV_POLL_MAX_BACKOFF_MS = 60_000

/**
 * 第 n 次连续失败后的下次拉取延迟：随失败次数翻倍，翻倍最多 4 次并封顶 60 秒。
 * 电脑端临时重启（几秒内）仍能快速接上；电脑端整天不开机时也不会持续刷日志、占带宽。
 */
export function nextPollDelayMs(intervalMs: number, failStreak: number): number {
  if (intervalMs <= 0) return 0
  const steps = Math.min(4, Math.max(0, Math.floor(failStreak)))
  return Math.min(TV_POLL_MAX_BACKOFF_MS, intervalMs * 2 ** steps)
}
