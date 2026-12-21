import { describe, expect, it } from 'vitest'
import {
  RECITE_METER_BARS,
  reciteMeterLabel,
  reciteMeterLit,
  reciteMeterTone
} from './reciteMeterModel'

describe('reciteMeterTone', () => {
  it('小声、正常、爆音三种情况分得开', () => {
    expect(reciteMeterTone(0.02, 0.03)).toBe('quiet')
    expect(reciteMeterTone(0.55, 0.6)).toBe('good')
    expect(reciteMeterTone(0.8, 0.95)).toBe('loud')
  })

  it('爆音优先于音量大小：峰值顶格时就算当前音量不大也提醒', () => {
    expect(reciteMeterTone(0.3, 0.92)).toBe('loud')
  })

  it('非法数值当作没声音，不会把音量条点满', () => {
    expect(reciteMeterTone(Number.NaN, Number.NaN)).toBe('quiet')
  })
})

describe('reciteMeterLit', () => {
  it('格子数与音量成比例，且封顶不越界', () => {
    expect(reciteMeterLit(0)).toBe(0)
    expect(reciteMeterLit(0.5)).toBe(RECITE_METER_BARS / 2)
    expect(reciteMeterLit(1)).toBe(RECITE_METER_BARS)
    expect(reciteMeterLit(2)).toBe(RECITE_METER_BARS)
  })
})

describe('reciteMeterLabel', () => {
  it('全尺寸说完整一句话，紧凑模式只留短提示', () => {
    expect(reciteMeterLabel('quiet')).toContain('大声')
    expect(reciteMeterLabel('good')).toContain('声音刚好')
    expect(reciteMeterLabel('loud')).toContain('麦克风')
    expect(reciteMeterLabel('quiet', true).length).toBeLessThan(reciteMeterLabel('quiet').length)
    expect(reciteMeterLabel('good', true)).toBe('刚好')
  })
})
