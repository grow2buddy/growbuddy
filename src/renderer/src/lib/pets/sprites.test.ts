import { describe, expect, it } from 'vitest'
import {
  petExpressionFile,
  petExpressionSetKey,
  petMainSpriteFile,
  petSpriteFile
} from './sprites'

describe('pets2d sprite mapping', () => {
  it('maps adult fox stages to the aligned fox-5 key art', () => {
    expect(petSpriteFile('fox', 4)).toContain('/pets2d/fox-5.webp')
    expect(petSpriteFile('fox', 5)).toContain('/pets2d/fox-5.webp')
    expect(petMainSpriteFile('fox')).toContain('/pets2d/fox.webp')
  })

  it('maps expression overlays for every aligned fox key stage', () => {
    expect(petExpressionSetKey('fox', 0)).toBe('fox-0')
    expect(petExpressionFile('fox', 1, 'happy')).toContain('/pets2d/fox-0-happy.webp')
    expect(petExpressionSetKey('fox', 2)).toBe('fox-2')
    expect(petExpressionFile('fox', 3, 'sleepy')).toContain('/pets2d/fox-2-sleepy.webp')
    expect(petExpressionSetKey('fox', 4)).toBe('fox-5')
    expect(petExpressionFile('fox', 5, 'blink')).toContain('/pets2d/fox-5-blink.webp')
  })

  it('uses fallback main art for cat, dog and bunny adult expressions', () => {
    expect(petExpressionSetKey('cat', 5)).toBe('cat')
    expect(petExpressionFile('cat', 4, 'happy')).toContain('/pets2d/cat-happy.webp')
    expect(petExpressionFile('dog', 5, 'sleepy')).toContain('/pets2d/dog-sleepy.webp')
    expect(petExpressionFile('bunny', 5, 'blink')).toContain('/pets2d/bunny-blink.webp')
  })

  it('does not provide expression layers for unaligned forms or plants', () => {
    expect(petExpressionFile('cabbage', 2, 'happy')).toBeNull()
    expect(petExpressionSetKey('wheat', 3)).toBeNull()
  })
})
