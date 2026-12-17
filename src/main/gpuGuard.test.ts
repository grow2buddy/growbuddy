import { describe, expect, it } from 'vitest'
import {
  GPU_CRASH_THRESHOLD,
  GPU_CRASH_WINDOW_MS,
  GPU_FALLBACK_TTL_DAYS,
  SLOW_FIRST_FRAME_MS,
  isFallbackActive,
  recordGpuCrash,
  shouldEnableFallback,
  shouldTripSlowFirstFrame
} from './gpuGuard'

const HOUR = 60 * 60 * 1000
const NOW = new Date('2026-12-14T12:00:00+08:00').getTime()

describe('recordGpuCrash', () => {
  it('记录新崩溃并把窗口外的旧记录丢掉', () => {
    const times = recordGpuCrash([NOW - 3 * HOUR, NOW - 10 * 60 * 1000], NOW)

    expect(times).toEqual([NOW - 10 * 60 * 1000, NOW])
  })

  it('空历史只留下本次崩溃', () => {
    expect(recordGpuCrash([], NOW)).toEqual([NOW])
  })

  it('窗口边界上的记录（正好 1 小时前）视为过期', () => {
    expect(recordGpuCrash([NOW - GPU_CRASH_WINDOW_MS], NOW)).toEqual([NOW])
  })
})

describe('shouldEnableFallback', () => {
  it('一小时 3 次即触发降级', () => {
    const times = recordGpuCrash(
      recordGpuCrash(recordGpuCrash([], NOW - 30 * 60 * 1000), NOW - 10 * 60 * 1000),
      NOW
    )

    expect(shouldEnableFallback(times, NOW)).toBe(true)
  })

  it('两次不触发', () => {
    const times = recordGpuCrash(recordGpuCrash([], NOW - 10 * 60 * 1000), NOW)

    expect(shouldEnableFallback(times, NOW)).toBe(false)
  })

  it('跨窗口的零散崩溃累计不到阈值就不降级', () => {
    const times = [NOW - 2 * HOUR, NOW - 90 * 60 * 1000, NOW - 70 * 60 * 1000, NOW]

    expect(shouldEnableFallback(times, NOW)).toBe(false)
  })

  it('阈值常量是 3 次 / 1 小时', () => {
    expect(GPU_CRASH_THRESHOLD).toBe(3)
    expect(GPU_CRASH_WINDOW_MS).toBe(HOUR)
  })
})

describe('isFallbackActive', () => {
  it('7 天内的标记有效', () => {
    const flag = { disabledAt: new Date(NOW - 3 * 24 * HOUR).toISOString(), crashes: 3, reason: 'crashed' }

    expect(isFallbackActive(flag, new Date(NOW))).toBe(true)
  })

  it('超过 7 天自动失效，重新尝试硬件加速', () => {
    const flag = {
      disabledAt: new Date(NOW - (GPU_FALLBACK_TTL_DAYS + 1) * 24 * HOUR).toISOString(),
      crashes: 3,
      reason: 'crashed'
    }

    expect(isFallbackActive(flag, new Date(NOW))).toBe(false)
  })

  it('没有标记、缺少时间或时间不可解析时都不降级', () => {
    expect(isFallbackActive(null)).toBe(false)
    expect(isFallbackActive(undefined)).toBe(false)
    expect(isFallbackActive({})).toBe(false)
    expect(isFallbackActive({ disabledAt: 'not-a-date' })).toBe(false)
  })
})
describe('shouldTripSlowFirstFrame', () => {
  it('明显慢于阈值的首帧才降级', () => {
    expect(shouldTripSlowFirstFrame(SLOW_FIRST_FRAME_MS + 1)).toBe(true)
    expect(shouldTripSlowFirstFrame(4000)).toBe(true)
  })

  it('正常范围不降级：软件渲染约 350ms，一般机器 1s 出头', () => {
    expect(shouldTripSlowFirstFrame(350)).toBe(false)
    expect(shouldTripSlowFirstFrame(1200)).toBe(false)
    expect(shouldTripSlowFirstFrame(SLOW_FIRST_FRAME_MS)).toBe(false)
  })

  it('没量到（null / NaN）时不乱判', () => {
    expect(shouldTripSlowFirstFrame(null)).toBe(false)
    expect(shouldTripSlowFirstFrame(undefined)).toBe(false)
    expect(shouldTripSlowFirstFrame(Number.NaN)).toBe(false)
  })
})
