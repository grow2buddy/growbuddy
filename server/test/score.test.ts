import { describe, expect, it } from 'vitest'
import { countHanChars, finalizeRecite, isHanWord, summarizeRecite } from '../src/soe/score.js'

const han = (word: string, accuracy: number, matchTag = 0) => ({ word, accuracy, matchTag })

describe('字级分数收敛', () => {
  it('全是正常字时平均分就是字级均分', () => {
    const summary = summarizeRecite([han('床', 100), han('前', 90)], 90)
    expect(summary).toEqual({ count: 2, average: 95, blocking: 0, weak: 0 })
  })

  it('漏读 / 错读 / 未检出都按 0 分算进平均，并计入阻断数', () => {
    const summary = summarizeRecite(
      [han('床', 100), han('前', -1, 2), han('明', -1, 3), han('月', -1, 4), han('光', 90)],
      90
    )
    expect(summary?.blocking).toBe(3)
    expect(summary?.count).toBe(5)
    expect(summary?.average).toBe(38)
  })

  it('低于过关线但读出来了算「没读准」，不阻断过关', () => {
    const summary = summarizeRecite([han('径', 89), han('舟', 89), han('雪', 99)], 90)
    expect(summary?.blocking).toBe(0)
    expect(summary?.weak).toBe(2)
    expect(summary?.average).toBeCloseTo(92.33, 2)
  })

  it('「*」这类增读占位项不参与统计', () => {
    const summary = summarizeRecite([han('径', 89), han('*', 0, 1), han('雪', 99)], 90)
    expect(summary?.count).toBe(2)
    expect(summary?.blocking).toBe(0)
  })

  it('没有字级结果时返回 null，交给调用方退回建议分', () => {
    expect(summarizeRecite([], 90)).toBeNull()
    expect(summarizeRecite(undefined, 90)).toBeNull()
    expect(summarizeRecite([han('*', 0, 1)], 90)).toBeNull()
  })

  it('《江雪》真机那一遍：总分不再高于明细', () => {
    // 真机截图：总 95 分过关，明细里却有 2 个 89、1 个读错 0 分
    const words = ['千', '山', '鸟', '飞', '绝', '万', '径', '人', '踪', '灭', '孤', '舟', '蓑', '笠', '翁', '独', '钓', '寒', '江', '雪']
      .map((word) => han(word, 96))
    words[6] = han('径', 89)
    words[11] = han('舟', 89)
    words[17] = han('寒', -1, 3)
    const summary = summarizeRecite(words, 90)
    expect(summary?.blocking).toBe(1)
    expect(summary?.weak).toBe(2)
    // (18 * 96 + 89 * 2) / 20
    expect(summary?.average).toBeCloseTo(90.5, 1)
  })

  it('汉字判定与原文计数', () => {
    expect(isHanWord('雪')).toBe(true)
    expect(isHanWord('*')).toBe(false)
    expect(isHanWord('，')).toBe(false)
    expect(countHanChars('千山鸟飞绝，万径人踪灭。')).toBe(10)
  })
})

describe('收口后的分数与过关', () => {
  const finalize = (words: ReturnType<typeof han>[], options: { suggestedScore?: number; completion?: number } = {}) =>
    finalizeRecite({
      suggestedScore: options.suggestedScore ?? 96,
      accuracy: 96,
      completion: options.completion ?? 1,
      summary: summarizeRecite(words, 90),
      passScore: 90
    })

  it('每个字都对时分数不高于字级均分', () => {
    const verdict = finalize([han('床', 100), han('前', 94)])
    expect(verdict.score).toBe(96)
    expect(verdict.pass).toBe(true)
    expect(verdict.blocking).toBe(0)
  })

  it('有两个 89 分的「没读准」还能过，但分数被拉到字级均分', () => {
    const verdict = finalize([han('径', 89), han('舟', 89), han('雪', 99)])
    expect(verdict.score).toBeCloseTo(92.3, 1)
    expect(verdict.pass).toBe(true)
    expect(verdict.weak).toBe(2)
  })

  it('只要有一个字读错，分数就压在过关线以下', () => {
    // 《江雪》真机那一遍：建议分 95，字级均分 90.5，但「寒」是错读
    const words = Array.from('千山鸟飞绝万径人踪灭孤舟蓑笠翁独钓寒江雪').map((word) => han(word, 96))
    words[6] = han('径', 89)
    words[11] = han('舟', 89)
    words[17] = han('寒', -1, 3)
    const verdict = finalize(words, { suggestedScore: 95 })
    expect(verdict.score).toBe(89)
    expect(verdict.pass).toBe(false)
    expect(verdict.blocking).toBe(1)
  })

  it('完整度不够时分数过线也不算过', () => {
    const verdict = finalize([han('床', 100), han('前', 96)], { completion: 0.5 })
    expect(verdict.score).toBe(96)
    expect(verdict.pass).toBe(false)
  })

  it('没有字级结果时退回建议分', () => {
    const verdict = finalizeRecite({
      suggestedScore: 88.5,
      accuracy: 90,
      completion: 0.96,
      summary: null,
      passScore: 90
    })
    expect(verdict.score).toBe(88.5)
    expect(verdict.accuracy).toBe(90)
    expect(verdict.pass).toBe(false)
  })
})
