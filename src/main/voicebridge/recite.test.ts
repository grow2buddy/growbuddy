import { describe, expect, it } from 'vitest'
import { reciteFeedback } from './recite'

/**
 * 背诵回话：真机上 4 分那一条不能再说成「17 个字读错了」。
 * 《静夜思》原文 20 字，错了 17 个，基本就是没开口。
 */

const JINGYESI = '床前明月光疑是地上霜举头望明月低头思故乡'

describe('背诵回话', () => {
  it('几乎没听清时不报错字数，改成带着念第一句', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 4, pass: false, missCount: 17, unclearCount: 0, weakCount: 0 }
    })
    expect(feedback.text).toContain('没听清')
    expect(feedback.text).toContain('床前明月光')
    expect(feedback.text).not.toContain('17 个字读错了')
    expect(feedback.emotion).toBe('calm')
  })

  it('分很低但错字比例不高时同样按没听清处理', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 18, pass: false, missCount: 2, unclearCount: 1, weakCount: 0 }
    })
    expect(feedback.text).toContain('没听清')
  })

  it('过关时保留原来的鼓励话术与开心的表情', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 94, pass: true, missCount: 0, unclearCount: 1, weakCount: 0 }
    })
    expect(feedback.text).toBe('《静夜思》这一遍 94 分。过关啦，很稳！')
    expect(feedback.emotion).toBe('happy')
  })

  it('背了一半就报具体的错字数，让孩子知道差在哪', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 55, pass: false, missCount: 3, unclearCount: 0, weakCount: 2 }
    })
    expect(feedback.text).toContain('3 个字读错了')
    expect(feedback.text).toContain('再来一遍')
  })

  it('只有字音不准时如实说音不准，不说读错', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 62, pass: false, missCount: 0, unclearCount: 0, weakCount: 2 }
    })
    expect(feedback.text).toContain('2 个字音不太准')
    expect(feedback.text).not.toContain('读错')
  })

  it('没给第一句时用原文开头带着念', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '   ',
      evaluation: { score: 4, pass: false, missCount: 17, unclearCount: 0, weakCount: 0 }
    })
    expect(feedback.text).toContain('床前明月光疑')
  })

  it('刚好 25 分不算「没听清」，别把正常评分吞掉', () => {
    const feedback = reciteFeedback({
      title: '静夜思',
      refText: JINGYESI,
      firstLine: '床前明月光，',
      evaluation: { score: 25, pass: false, missCount: 0, unclearCount: 0, weakCount: 1 }
    })
    expect(feedback.text).toContain('25 分')
    expect(feedback.text).not.toContain('没听清')
  })
})
