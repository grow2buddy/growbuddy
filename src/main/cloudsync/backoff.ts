/**
 * 云端中继的重连退避。
 *
 * 只有一条规则值得单独抽出来：指数退避 + 抖动。
 * 家里断网再恢复时，手机、电视、电脑可能同时重连；如果大家按同一个节奏
 * 1s / 2s / 4s 撞上去，很容易在服务端恢复的瞬间形成一波尖峰。
 * 抖动让每台设备错开 20% 左右，肉眼仍是"很快就重连上了"。
 */
export interface BackoffOptions {
  initialMs?: number
  maxMs?: number
  factor?: number
  /** 抖动比例，0.2 表示 ±20% */
  jitter?: number
  random?: () => number
}

export const DEFAULT_BACKOFF: Required<Omit<BackoffOptions, 'random'>> = {
  initialMs: 1_000,
  maxMs: 30_000,
  factor: 2,
  jitter: 0.2
}

/** 下一次的基准退避时间（不含量抖动），用于日志与断言 */
export function nextBackoffBase(currentMs: number, options: BackoffOptions = {}): number {
  const { initialMs, maxMs, factor } = { ...DEFAULT_BACKOFF, ...options }
  if (!Number.isFinite(currentMs) || currentMs <= 0) return initialMs
  return Math.min(Math.max(currentMs, initialMs) * factor, maxMs)
}

/** 实际等待时间：在基准值上叠加 ±jitter 的随机抖动，并保证不小于 0 */
export function withJitter(delayMs: number, options: BackoffOptions = {}): number {
  const { jitter, random } = { ...DEFAULT_BACKOFF, ...options }
  const ratio = 1 + (random ? random() : Math.random()) * jitter * 2 - jitter
  return Math.max(0, Math.round(delayMs * ratio))
}
