import { describe, expect, it } from 'vitest'
import { levelFromRms, RECITE_SAMPLE_RATE } from './wavRecorder'

describe('levelFromRms（音量条刻度）', () => {
  it('静音和底噪按 0 处理，音量条不亮', () => {
    expect(levelFromRms(0)).toBe(0)
    expect(levelFromRms(0.0002)).toBe(0)
    expect(levelFromRms(Number.NaN)).toBe(0)
  })

  it('正常说话落在中间区间，越大越亮', () => {
    const whisper = levelFromRms(0.01) // 约 -40dB
    const talk = levelFromRms(0.06) // 约 -24dB
    const loud = levelFromRms(0.3) // 约 -10dB
    expect(whisper).toBeGreaterThan(0.1)
    expect(talk).toBeGreaterThan(whisper)
    expect(loud).toBeGreaterThan(talk)
    expect(loud).toBeLessThanOrEqual(1)
  })

  it('爆音封顶在 1，不会越界', () => {
    expect(levelFromRms(1)).toBe(1)
    expect(levelFromRms(4)).toBe(1)
  })
})

describe('录音格式常量', () => {
  it('腾讯云 SOE 要 16k 采样', () => {
    expect(RECITE_SAMPLE_RATE).toBe(16000)
  })
})
