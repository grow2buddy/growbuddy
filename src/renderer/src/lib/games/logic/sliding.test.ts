import { describe, expect, it } from 'vitest'
import {
  blankIndex,
  createPuzzle,
  createSolved,
  isSolved,
  moveDirection,
  moveTile,
  type SlidingState
} from './sliding'

describe('数字华容道规则', () => {
  it('3×3 初始状态为 1..8 加空格', () => {
    const tiles = createSolved(3)
    expect(tiles).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 0])
    expect(isSolved(tiles)).toBe(true)
  })

  it('打乱后数字集合不变且不是已解状态', () => {
    const state = createPuzzle(4, () => 0.37)
    expect(state.tiles.slice().sort((a, b) => a - b)).toEqual(
      createSolved(4).slice().sort((a, b) => a - b)
    )
    expect(isSolved(state.tiles)).toBe(false)
  })

  it('只能移动与空格相邻的方块', () => {
    const state: SlidingState = { size: 3, tiles: createSolved(3), moves: 0 }
    const unchanged = moveTile(state, 0)
    expect(unchanged.moves).toBe(0)

    const moved = moveTile(state, 7)
    expect(moved.moves).toBe(1)
    expect(blankIndex(moved.tiles)).toBe(7)
  })

  it('方向移动遵循“方块朝该方向滑入空格”', () => {
    const state: SlidingState = { size: 3, tiles: createSolved(3), moves: 0 }
    const left = moveDirection(state, 'left')
    expect(left.moves).toBe(1)
    expect(left.tiles[7]).toBe(0)

    const back = moveDirection(left, 'right')
    expect(back.tiles).toEqual(createSolved(3))
    expect(back.moves).toBe(2)
  })

  it('边界方向不会移动', () => {
    const state: SlidingState = { size: 3, tiles: createSolved(3), moves: 0 }
    expect(moveDirection(state, 'right').moves).toBe(0)
    expect(moveDirection(state, 'down').moves).toBe(0)
  })
})
