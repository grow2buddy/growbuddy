import { describe, expect, it } from 'vitest'
import { nextPollDelayMs, TV_POLL_MAX_BACKOFF_MS } from './polling'

describe('nextPollDelayMs', () => {
  it('只加载一次的模式不排下一次', () => {
    expect(nextPollDelayMs(0, 3)).toBe(0)
  })

  it('连通时按原间隔轮询', () => {
    expect(nextPollDelayMs(10_000, 0)).toBe(10_000)
  })

  it('连续失败按次数翻倍', () => {
    expect(nextPollDelayMs(10_000, 1)).toBe(20_000)
    expect(nextPollDelayMs(10_000, 2)).toBe(40_000)
    expect(nextPollDelayMs(10_000, 3)).toBe(60_000)
  })

  it('最长不超过 60 秒，极端次数也不会溢出', () => {
    expect(nextPollDelayMs(10_000, 4)).toBe(TV_POLL_MAX_BACKOFF_MS)
    expect(nextPollDelayMs(10_000, 100)).toBe(TV_POLL_MAX_BACKOFF_MS)
    expect(nextPollDelayMs(5_000, -2)).toBe(5_000)
  })
})
