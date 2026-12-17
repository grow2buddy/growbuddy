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

  it('maps cat, dog and bunny juvenile and growth stages separately', () => {
    expect(petExpressionSetKey('cat', 0)).toBe('cat-0')
    expect(petExpressionFile('cat', 1, 'blink')).toContain('/pets2d/cat-0-blink.webp')
    expect(petExpressionSetKey('cat', 2)).toBe('cat-2')
    expect(petExpressionFile('cat', 3, 'happy')).toContain('/pets2d/cat-2-happy.webp')

    expect(petExpressionSetKey('dog', 0)).toBe('dog-0')
    expect(petExpressionFile('dog', 1, 'sleepy')).toContain('/pets2d/dog-0-sleepy.webp')
    expect(petExpressionSetKey('dog', 2)).toBe('dog-2')
    expect(petExpressionFile('dog', 3, 'blink')).toContain('/pets2d/dog-2-blink.webp')

    expect(petExpressionSetKey('bunny', 0)).toBe('bunny-0')
    expect(petExpressionFile('bunny', 1, 'happy')).toContain('/pets2d/bunny-0-happy.webp')
    expect(petExpressionSetKey('bunny', 2)).toBe('bunny-2')
    expect(petExpressionFile('bunny', 3, 'sleepy')).toContain('/pets2d/bunny-2-sleepy.webp')
  })

  it('maps every key growth stage for plant expressions', () => {
    expect(petExpressionSetKey('cabbage', 0)).toBe('cabbage-0')
    expect(petExpressionFile('cabbage', 1, 'blink')).toContain('/pets2d/cabbage-1-blink.webp')
    expect(petExpressionSetKey('cabbage', 2)).toBe('cabbage-2')
    expect(petExpressionFile('cabbage', 3, 'happy')).toContain('/pets2d/cabbage-happy.webp')

    expect(petExpressionFile('carrot', 0, 'sleepy')).toContain('/pets2d/carrot-0-sleepy.webp')
    expect(petExpressionFile('carrot', 1, 'happy')).toContain('/pets2d/carrot-1-happy.webp')
    expect(petExpressionFile('carrot', 2, 'blink')).toContain('/pets2d/carrot-2-blink.webp')
    expect(petExpressionSetKey('carrot', 3)).toBe('carrot')

    expect(petExpressionFile('wheat', 0, 'blink')).toContain('/pets2d/wheat-0-blink.webp')
    expect(petExpressionFile('wheat', 1, 'sleepy')).toContain('/pets2d/wheat-1-sleepy.webp')
    expect(petExpressionFile('wheat', 2, 'happy')).toContain('/pets2d/wheat-2-happy.webp')
    expect(petExpressionFile('wheat', 3, 'blink')).toContain('/pets2d/wheat-blink.webp')
  })

  it('does not provide expression layers for unknown forms', () => {
    expect(petExpressionFile('unknown-species', 2, 'happy')).toBeNull()
  })
})
