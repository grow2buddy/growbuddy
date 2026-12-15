import { describe, expect, it } from 'vitest'
import {
  RECITE_MAX_MISSES,
  RECITE_PASS_SCORE,
  RECITE_SEGMENT_CHARS,
  mergeSegmentResults,
  reciteMissDetails,
  reciteMissLabel,
  reciteMisses,
  sanitizeMissDetails,
  splitPoemSegments
} from './speech'
import type { SpeechEvaluateResult } from './speech'

const result = (over: Partial<SpeechEvaluateResult> = {}): SpeechEvaluateResult => ({
  ok: true,
  score: 80,
  accuracy: 80,
  fluency: 80,
  completion: 0.9,
  pass: true,
  words: [],
  ...over
})

describe('splitPoemSegments', () => {
  it('keeps a short poem as a single segment', () => {
    const segments = splitPoemSegments(['床前明月光，', '疑是地上霜。'])
    expect(segments).toEqual(['床前明月光，疑是地上霜。'])
  })

  it('splits a long poem without breaking lines', () => {
    const lines = Array.from({ length: 20 }, () => '这是一句七个字的诗句，')
    const segments = splitPoemSegments(lines)
    expect(segments.length).toBeGreaterThan(1)
    for (const segment of segments) {
      expect(segment.length).toBeLessThanOrEqual(RECITE_SEGMENT_CHARS)
    }
    expect(segments.join('')).toBe(lines.join(''))
  })

  it('hard-splits a single over-long line', () => {
    const line = '字'.repeat(260)
    const segments = splitPoemSegments([line])
    expect(segments.length).toBe(3)
    expect(segments.join('')).toBe(line)
  })

  it('drops blank lines', () => {
    expect(splitPoemSegments(['', '  ', '春眠不觉晓。'])).toEqual(['春眠不觉晓。'])
  })
})

describe('mergeSegmentResults', () => {
  it('averages all passed segments', () => {
    const merged = mergeSegmentResults([result({ score: 60 }), result({ score: 90 })])
    expect(merged.score).toBe(75)
    expect(merged.pass).toBe(true)
    expect(merged.completion).toBeCloseTo(0.9)
  })

  it('fails the whole poem when one segment fails', () => {
    const merged = mergeSegmentResults([result(), result({ pass: false, score: 40 })])
    expect(merged.pass).toBe(false)
  })

  it('fails when any segment errored', () => {
    const merged = mergeSegmentResults([result(), result({ ok: false, score: 0 })])
    expect(merged.pass).toBe(false)
  })

  it('dedupes misses across segments', () => {
    const merged = mergeSegmentResults([
      result({ words: [{ word: '风', matchTag: 2, accuracy: 0 }] }),
      result({ words: [{ word: '风', matchTag: 2, accuracy: 0 }, { word: '雨', matchTag: 3, accuracy: 0 }] })
    ])
    expect(merged.misses).toEqual(['风', '雨'])
  })
})

describe('reciteMisses', () => {
  it('flags missing and misread words only', () => {
    const misses = reciteMisses(
      result({
        words: [
          { word: '春', matchTag: 0, accuracy: 95 },
          { word: '眠', matchTag: 2, accuracy: 0 },
          { word: '晓', matchTag: 3, accuracy: 20 }
        ]
      })
    )
    expect(misses).toEqual(['眠', '晓'])
  })
})

describe('reciteMissDetails', () => {
  const refText = '春眠不觉晓，处处闻啼鸟。'

  it('locates each missed character in the original text with context', () => {
    const details = reciteMissDetails(
      result({
        words: [
          { word: '春', matchTag: 0, accuracy: 96 },
          { word: '眠', matchTag: 2, accuracy: 0 },
          { word: '不觉晓', matchTag: 3, accuracy: 18 }
        ]
      }),
      refText
    )
    expect(details).toHaveLength(2)
    expect(details[0]).toMatchObject({ word: '眠', index: 1, kind: 'missing', context: '春眠不觉' })
    expect(details[1]).toMatchObject({ word: '不觉晓', index: 2, kind: 'wrong' })
    expect(details[1].context).toBe('春眠不觉晓')
  })

  it('treats tag 0 but low accuracy as weak', () => {
    const details = reciteMissDetails(
      result({ words: [{ word: '啼', matchTag: 0, accuracy: 71.4 }] }),
      refText
    )
    expect(details).toHaveLength(1)
    expect(details[0].kind).toBe('weak')
    expect(details[0].accuracy).toBe(71)
    expect(details[0].index).toBe(8)
  })

  it('skips the * placeholder inserted for extra reading', () => {
    const details = reciteMissDetails(
      result({
        words: [
          { word: '春', matchTag: 0, accuracy: 96 },
          { word: '*', matchTag: 1, accuracy: 0 },
          { word: '眠', matchTag: 3, accuracy: 0 }
        ]
      }),
      refText
    )
    expect(details.map((miss) => miss.word)).toEqual(['眠'])
  })

  it('cleans * out of historical records before showing them', () => {
    const legacy = [
      { word: '径', index: 6, kind: 'weak' as const, accuracy: 89, context: '万径人' },
      { word: '*', index: -1, kind: 'wrong' as const, accuracy: 0, context: '' }
    ]
    expect(sanitizeMissDetails(legacy).map((miss) => miss.word)).toEqual(['径'])
    expect(sanitizeMissDetails(undefined)).toEqual([])
    expect(sanitizeMissDetails(null)).toEqual([])
  })

  it('keeps characters that are read well out of the list', () => {
    const details = reciteMissDetails(
      result({ words: [{ word: '鸟', matchTag: 0, accuracy: RECITE_PASS_SCORE }] }),
      refText
    )
    expect(details).toEqual([])
  })

  it('handles a word that is not in the original text', () => {
    const details = reciteMissDetails(
      result({ words: [{ word: '鹅', matchTag: 3, accuracy: 10 }] }),
      refText
    )
    expect(details[0]).toMatchObject({ word: '鹅', index: -1, kind: 'wrong', context: '' })
  })

  it('caps the number of reported misses', () => {
    const words = Array.from({ length: RECITE_MAX_MISSES + 5 }, (_, index) => ({
      word: `字${index}`,
      matchTag: 2,
      accuracy: 0
    }))
    expect(reciteMissDetails(result({ words }), '')).toHaveLength(RECITE_MAX_MISSES)
  })

  it('treats a -1 accuracy on tag 0 as an unheard character, not a negative score', () => {
    const details = reciteMissDetails(
      result({ words: [{ word: '觉', matchTag: 0, accuracy: -1 }] }),
      refText
    )
    expect(details[0]).toMatchObject({ word: '觉', index: 3, kind: 'missing', accuracy: 0 })
  })

  it('labels each kind in plain Chinese', () => {
    expect(reciteMissLabel('missing')).toBe('漏了')
    expect(reciteMissLabel('wrong')).toBe('读错')
    expect(reciteMissLabel('weak')).toBe('没读准')
  })
})

describe('mergeSegmentResults miss details', () => {
  it('collects details per segment with the right source text', () => {
    const merged = mergeSegmentResults(
      [
        result({ words: [{ word: '眠', matchTag: 2, accuracy: 0 }] }),
        result({ words: [{ word: '啼', matchTag: 0, accuracy: 40 }] })
      ],
      ['春眠不觉晓。', '处处闻啼鸟。']
    )
    expect(merged.missDetails).toHaveLength(2)
    expect(merged.missDetails[0]).toMatchObject({ word: '眠', index: 1, kind: 'missing' })
    expect(merged.missDetails[1]).toMatchObject({ word: '啼', index: 3, kind: 'weak' })
    expect(merged.misses).toEqual(['眠', '啼'])
  })

  it('returns empty details when nothing is wrong', () => {
    const merged = mergeSegmentResults([result({ words: [{ word: '春', matchTag: 0, accuracy: 99 }] })], [
      '春眠不觉晓。'
    ])
    expect(merged.missDetails).toEqual([])
  })
})
