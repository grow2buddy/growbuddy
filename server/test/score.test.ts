import { describe, expect, it } from 'vitest'
import {
  classifyWord,
  countHanChars,
  finalizeRecite,
  isHanWord,
  summarizeRecite
} from '../src/soe/score.js'

const han = (word: string, accuracy: number, matchTag = 0) => ({ word, accuracy, matchTag })

/**
 * 望庐山瀑布真机那一遍的原始数据（SOE 逐字返回，家长回听觉得没背错）。
 * 两个字返回 -1 + tag 3（引擎没评出来），其余 26 个字 81–98。
 */
const PUBU_WORDS = [
  han('日', -1, 3),
  han('照', 98.4),
  han('香', 96.3),
  han('炉', 95.5),
  han('生', 98.0),
  han('紫', 98.0),
  han('烟', 96.3),
  han('遥', 87.8),
  han('看', -1, 3),
  han('瀑', 97.6),
  han('布', 98.2),
  han('挂', 96.2),
  han('前', 97.7),
  han('川', 98.5),
  han('飞', 97.9),
  han('流', 97.7),
  han('直', 94.1),
  han('下', 97.5),
  han('三', 98.0),
  han('千', 98.4),
  han('尺', 88.3),
  han('疑', 97.2),
  han('是', 95.7),
  han('银', 96.7),
  han('河', 98.8),
  han('落', 81.4),
  han('九', 92.7),
  han('天', 98.6)
]

describe('单字归类', () => {
  it('-1 是「没评出来」，不是 0 分', () => {
    expect(classifyWord(han('日', -1, 3))).toBe('unclear')
  })

  it('漏读即使没给分也算真的错', () => {
    expect(classifyWord(han('寒', -1, 2))).toBe('wrong')
  })

  it('分数低于 60 才算读错，60–84 只提示音准', () => {
    expect(classifyWord(han('落', 39))).toBe('wrong')
    expect(classifyWord(han('落', 81.4))).toBe('weak')
    expect(classifyWord(han('河', 98.8))).toBe('ok')
  })
})

describe('字级分数收敛', () => {
  it('全是正常字时平均分就是字级均分', () => {
    const summary = summarizeRecite([han('床', 100), han('前', 90)])
    expect(summary).toMatchObject({ count: 2, scored: 2, mistakes: 0, unclear: 0, weak: 0 })
    expect(summary?.average).toBe(95)
  })

  it('漏读算错并按 0 分进均分，-1 的替换字既不进分子也不进分母', () => {
    const summary = summarizeRecite([
      han('床', 100),
      han('前', -1, 2),
      han('明', -1, 3),
      han('月', -1, 4),
      han('光', 90)
    ])
    // 前 漏读 → 错；明 是 -1 替换 → 没评出来；月 是 -1 未录入 → 没评出来
    expect(summary?.count).toBe(5)
    expect(summary?.mistakes).toBe(1)
    expect(summary?.unclear).toBe(2)
    expect(summary?.scored).toBe(3)
    // (100 + 0 + 90) / 3
    expect(summary?.average).toBeCloseTo(63.33, 2)
  })

  it('85 分以上不再列成音准问题', () => {
    const summary = summarizeRecite([han('径', 89), han('舟', 89), han('雪', 99)])
    expect(summary?.mistakes).toBe(0)
    expect(summary?.weak).toBe(0)
    expect(summary?.average).toBeCloseTo(92.33, 2)
  })

  it('81–84 分的字算音准偏差，不阻断过关', () => {
    const summary = summarizeRecite([han('落', 81.4), han('雪', 99)])
    expect(summary?.mistakes).toBe(0)
    expect(summary?.weak).toBe(1)
  })

  it('「*」这类增读占位项不参与统计', () => {
    const summary = summarizeRecite([han('径', 89), han('*', 0, 1), han('雪', 99)])
    expect(summary?.count).toBe(2)
    expect(summary?.mistakes).toBe(0)
  })

  it('没有字级结果时返回 null，交给调用方退回建议分', () => {
    expect(summarizeRecite([])).toBeNull()
    expect(summarizeRecite(undefined)).toBeNull()
    expect(summarizeRecite([han('*', 0, 1)])).toBeNull()
  })

  it('望庐山瀑布那一遍：两个字没评出来，均分仍是 95.8', () => {
    const summary = summarizeRecite(PUBU_WORDS)
    expect(summary?.count).toBe(28)
    expect(summary?.scored).toBe(26)
    expect(summary?.mistakes).toBe(0)
    expect(summary?.unclear).toBe(2)
    expect(summary?.average).toBeCloseTo(95.8, 1)
  })

  it('汉字判定与原文计数', () => {
    expect(isHanWord('雪')).toBe(true)
    expect(isHanWord('*')).toBe(false)
    expect(isHanWord('，')).toBe(false)
    expect(countHanChars('千山鸟飞绝，万径人踪灭。')).toBe(10)
  })
})

describe('收口后的分数与过关', () => {
  const finalize = (
    words: ReturnType<typeof han>[],
    options: { suggestedScore?: number; completion?: number } = {}
  ) =>
    finalizeRecite({
      suggestedScore: options.suggestedScore ?? 96,
      accuracy: 96,
      completion: options.completion ?? 1,
      summary: summarizeRecite(words),
      passScore: 90
    })

  it('每个字都对时分数不高于字级均分', () => {
    const verdict = finalize([han('床', 100), han('前', 94)])
    expect(verdict.score).toBe(96)
    expect(verdict.pass).toBe(true)
    expect(verdict.mistakes).toBe(0)
    expect(verdict.reason).toBe('pass')
  })

  it('望庐山瀑布那一遍现在应该过关（引擎没评出来的 2 个字不算错）', () => {
    const verdict = finalize(PUBU_WORDS, { suggestedScore: 95.33 })
    expect(verdict.unclear).toBe(2)
    expect(verdict.mistakes).toBe(0)
    expect(verdict.score).toBeCloseTo(95.3, 1)
    expect(verdict.pass).toBe(true)
  })

  it('真的念错一个字就不过关，分数压到 89（分数过线必须等于每个字都对）', () => {
    const words = Array.from('千山鸟飞绝万径人踪灭孤舟蓑笠翁独钓寒江雪').map((word) => han(word, 96))
    words[17] = han('寒', 31, 3)
    const verdict = finalize(words, { suggestedScore: 95 })
    expect(verdict.mistakes).toBe(1)
    expect(verdict.weak).toBe(0)
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('mistakes')
    expect(verdict.score).toBe(89)
  })

  it('没评出来的字不到两成，仍按均分判过关', () => {
    const words = Array.from('千山鸟飞绝万径人踪灭孤舟蓑笠翁独钓寒江雪').map((word) => han(word, 96))
    words[17] = han('寒', -1, 3)
    const verdict = finalize(words, { suggestedScore: 95 })
    expect(verdict.unclear).toBe(1)
    expect(verdict.mistakes).toBe(0)
    expect(verdict.pass).toBe(true)
  })

  it('没评出来的字超过两成时判不过，避免只念几个字也过', () => {
    const words = Array.from('千山鸟飞绝万径人踪灭').map((word) => han(word, 96))
    for (let i = 0; i < 3; i += 1) words[i] = han(words[i].word, -1, 3)
    const verdict = finalize(words, { suggestedScore: 98 })
    expect(verdict.unclear).toBe(3)
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('unclear')
    expect(verdict.score).toBe(89)
  })

  it('完整度不够时分数过线也不算过', () => {
    const verdict = finalize([han('床', 100), han('前', 96)], { completion: 0.5 })
    expect(verdict.score).toBe(96)
    expect(verdict.pass).toBe(false)
    expect(verdict.reason).toBe('completion')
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
