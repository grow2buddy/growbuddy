import { describe, expect, it } from 'vitest'
import {
  adjacentMines,
  createBoard,
  reveal,
  toggleFlag,
  type MinesweeperState
} from './minesweeper'

function withMines(width: number, height: number, mines: Array<[number, number]>): MinesweeperState {
  const state = createBoard(width, height, mines.length)
  mines.forEach(([x, y]) => {
    state.mineMap[y][x] = true
  })
  return { ...state, started: true }
}

describe('扫雷规则', () => {
  it('首次翻牌保证 3×3 范围内无雷', () => {
    const state = reveal(createBoard(8, 8, 10), 3, 3, () => 0.42)
    expect(state.started).toBe(true)
    expect(state.mineMap.flat().filter(Boolean)).toHaveLength(10)
    for (let y = 2; y <= 4; y += 1) {
      for (let x = 2; x <= 4; x += 1) expect(state.mineMap[y][x]).toBe(false)
    }
    expect(state.over).toBe(false)
  })

  it('邻近雷数统计正确', () => {
    const state = withMines(4, 4, [[1, 1]])
    expect(adjacentMines(state, 0, 0)).toBe(1)
    expect(adjacentMines(state, 1, 0)).toBe(1)
    expect(adjacentMines(state, 2, 2)).toBe(1)
    expect(adjacentMines(state, 3, 3)).toBe(0)
  })

  it('空白区域会连续展开并判定胜利', () => {
    const state = withMines(3, 3, [])
    const next = reveal(state, 1, 1)
    expect(next.revealedCount).toBe(9)
    expect(next.won).toBe(true)
    expect(next.over).toBe(true)
  })

  it('踩雷立即结束', () => {
    const state = withMines(4, 4, [[2, 2]])
    const next = reveal(state, 2, 2)
    expect(next.exploded).toBe(true)
    expect(next.over).toBe(true)
    expect(next.won).toBe(false)
  })

  it('插旗后不能翻开，再次插旗可取消', () => {
    const state = withMines(4, 4, [])
    const flagged = toggleFlag(state, 1, 1)
    expect(flagged.flagCount).toBe(1)
    const blocked = reveal(flagged, 1, 1)
    expect(blocked.revealedCount).toBe(0)
    const cleared = toggleFlag(flagged, 1, 1)
    expect(cleared.flagCount).toBe(0)
  })
})
