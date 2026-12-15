import { describe, expect, it } from 'vitest'
import {
  RECITE_SEGMENT_CHARS,
  mergeSegmentResults,
  reciteMisses,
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
