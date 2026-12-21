import { describe, expect, it } from 'vitest'
import { finalizeRecite, RECITE_PASS_SCORE, resolveRecitePassScore } from './recite-score'

describe('家长端过关分数', () => {
  it('没设置时用默认 90 分', () => {
    expect(resolveRecitePassScore(undefined)).toBe(90)
    expect(resolveRecitePassScore(null)).toBe(90)
    expect(resolveRecitePassScore(Number.NaN)).toBe(90)
    expect(resolveRecitePassScore(Number.POSITIVE_INFINITY)).toBe(90)
  })

  it('合法值原样保留，小数四舍五入到整数分', () => {
    expect(resolveRecitePassScore(80)).toBe(80)
    expect(resolveRecitePassScore(75)).toBe(75)
    expect(resolveRecitePassScore(88.6)).toBe(89)
  })

  it('越界值夹到 60–100，避免家长手滑填出没意义的线', () => {
    expect(resolveRecitePassScore(0)).toBe(60)
    expect(resolveRecitePassScore(59)).toBe(60)
    expect(resolveRecitePassScore(120)).toBe(100)
  })

  it('默认口径与服务端一致：不传时就是 90', () => {
    expect(resolveRecitePassScore()).toBe(RECITE_PASS_SCORE)
  })

  it('调低到 80 分后，85 分且无错字判过关', () => {
    const verdict = finalizeRecite({
      suggestedScore: 85,
      accuracy: 88,
      completion: 1,
      summary: { count: 20, scored: 20, average: 88, mistakes: 0, unclear: 0, weak: 2 },
      passScore: resolveRecitePassScore(80)
    })
    expect(verdict.pass).toBe(true)
    expect(verdict.reason).toBe('pass')
  })

  it('即使调低到 60 分，读错字仍然直接不过', () => {
    const verdict = finalizeRecite({
      suggestedScore: 96,
      accuracy: 95,
      completion: 1,
      summary: { count: 20, scored: 20, average: 96, mistakes: 1, unclear: 0, weak: 0 },
      passScore: resolveRecitePassScore(60)
    })
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('mistakes')
  })
})
