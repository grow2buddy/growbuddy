import { describe, expect, it } from 'vitest'
import {
  SPROUT_FAIL_FALLBACK,
  SPROUT_FAIL_TEXT,
  sproutFailText,
  type SproutFailCode
} from './failures'

/**
 * 方案 7.8 的失败矩阵，逐个码对一遍。
 * 这张表是「孩子听到什么」的唯一来源，漏一个码孩子就会听到通用兜底。
 */
const MATRIX: Array<[SproutFailCode, RegExp]> = [
  ['TooShort', /短/],
  ['NoSpeech', /听清/],
  ['AsrFailed', /吵|听不明白/],
  ['NotConfigured', /云端|点的/],
  ['Limited', /明天/],
  ['NoModel', /不会/],
  ['TerminalBusy', /灯|等/],
  ['MicBlocked', /麦克风/],
  ['Network', /网络/],
  ['SynthFailed', /文字|哑/],
  ['desktop_offline', /电脑/],
  ['Empty', /听到/]
]

describe('失败矩阵话术', () => {
  it('方案里的每个码都有自己的一句话', () => {
    for (const [code, pattern] of MATRIX) {
      const text = sproutFailText(code)
      expect(text, code).toBeTruthy()
      expect(text, code).toMatch(pattern)
      expect(text).not.toBe(SPROUT_FAIL_FALLBACK)
    }
  })

  it('每个码的话都不一样（不能复制粘贴串了）', () => {
    const all = Object.values(SPROUT_FAIL_TEXT)
    expect(new Set(all).size).toBe(all.length)
  })

  it('未知码与空值走通用兜底', () => {
    expect(sproutFailText('SomethingElse')).toBe(SPROUT_FAIL_FALLBACK)
    expect(sproutFailText(undefined)).toBe(SPROUT_FAIL_FALLBACK)
    expect(sproutFailText(null)).toBe(SPROUT_FAIL_FALLBACK)
    expect(sproutFailText('')).toBe(SPROUT_FAIL_FALLBACK)
  })

  it('原型链上的名字不能被当成码', () => {
    // 'constructor' / 'toString' 这类如果直接用 in 判断会误命中
    expect(sproutFailText('constructor')).toBe(SPROUT_FAIL_FALLBACK)
    expect(sproutFailText('toString')).toBe(SPROUT_FAIL_FALLBACK)
  })

  it('话术都是短句，不带 Markdown 和错误码本身', () => {
    for (const [code, text] of Object.entries(SPROUT_FAIL_TEXT)) {
      expect(text.length, code).toBeLessThanOrEqual(30)
      expect(text).not.toMatch(/[*_`#]/)
      expect(text, code).not.toContain(code)
    }
  })
})
