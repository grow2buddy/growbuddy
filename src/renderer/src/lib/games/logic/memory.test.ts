import { describe, expect, it } from 'vitest'
import { createDeck, createGame, flip, isDone, resolveMismatch, type MemoryState } from './memory'

function findPair(state: MemoryState, pairId: number): [number, number] {
  const indices = state.cards
    .map((card, index) => ({ card, index }))
    .filter((item) => item.card.pairId === pairId)
    .map((item) => item.index)
  return [indices[0], indices[1]]
}

describe('记忆翻牌规则', () => {
  it('牌堆包含成对卡片', () => {
    const deck = createDeck(8, () => 0.3)
    expect(deck).toHaveLength(16)
    expect(new Set(deck.map((card) => card.pairId)).size).toBe(8)
    expect(deck.every((card) => deck.filter((item) => item.pairId === card.pairId).length === 2)).toBe(
      true
    )
  })

  it('翻开相同图案会配对成功', () => {
    const game = createGame(2, () => 0.5)
    const [first, second] = findPair(game, 0)
    const afterFirst = flip(game, first)
    expect(afterFirst.first).toBe(first)
    const afterSecond = flip(afterFirst, second)
    expect(afterSecond.matchedPairs).toBe(1)
    expect(afterSecond.locked).toBe(false)
    expect(afterSecond.cards[first].matched).toBe(true)
    expect(afterSecond.cards[second].matched).toBe(true)
  })

  it('配对失败会锁定，延时后翻回', () => {
    const game = createGame(2, () => 0.5)
    const [first] = findPair(game, 0)
    const [other] = findPair(game, 1)
    const afterFirst = flip(game, first)
    const afterSecond = flip(afterFirst, other)
    expect(afterSecond.locked).toBe(true)
    expect(afterSecond.moves).toBe(1)
    expect(flip(afterSecond, findPair(game, 1)[1])).toBe(afterSecond)

    const resolved = resolveMismatch(afterSecond)
    expect(resolved.locked).toBe(false)
    expect(resolved.cards[first].flipped).toBe(false)
    expect(resolved.cards[other].flipped).toBe(false)
  })

  it('配对全部完成后判定结束', () => {
    let game = createGame(2, () => 0.5)
    for (let pairId = 0; pairId < 2; pairId += 1) {
      const [first, second] = findPair(game, pairId)
      game = flip(flip(game, first), second)
    }
    expect(isDone(game)).toBe(true)
    expect(game.moves).toBe(2)
  })
})
