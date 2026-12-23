import { describe, expect, it } from 'vitest'
import { hasQuestionBody, wantsPractice } from './practice'

describe('出练习题的判定', () => {
  it('认出要题的几种说法', () => {
    expect(wantsPractice('出一道练习题')).toBe(true)
    expect(wantsPractice('给我出个题')).toBe(true)
    expect(wantsPractice('练习一下')).toBe(true)
    expect(wantsPractice('这周表现怎么样')).toBe(false)
  })

  it('只有问句没有答案，算没给题', () => {
    expect(hasQuestionBody('好嘞，来一道五年级的应用题，慢慢想～')).toBe(false)
    expect(hasQuestionBody('小明有 12 颗糖，分给 3 人，每人几颗？')).toBe(false)
    expect(hasQuestionBody('小明有 12 颗糖，分给 3 人，每人几颗？\n答案：4 颗')).toBe(true)
  })
})
