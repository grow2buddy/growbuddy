import { describe, expect, it } from 'vitest'
import {
  addRandomTile,
  canMove,
  createEmptyBoard,
  maxTile,
  move,
  type Board
} from './merge2048'

describe('2048 逻辑', () => {
  it('创建 4×4 空棋盘', () => {
    const board = createEmptyBoard()
    expect(board).toHaveLength(4)
    expect(board.every((row) => row.length === 4 && row.every((v) => v === 0))).toBe(true)
  })

  it('向左合并相同数字并累计得分', () => {
    const board: Board = [
      [2, 2, 2, 2],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]
    const result = move(board, 'left')
    expect(result.board[0]).toEqual([4, 4, 0, 0])
    expect(result.gained).toBe(8)
    expect(result.moved).toBe(true)
  })

  it('无法移动时 moved 为 false', () => {
    const board: Board = [
      [2, 4, 8, 16],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]
    const result = move(board, 'left')
    expect(result.moved).toBe(false)
    expect(result.gained).toBe(0)
  })

  it('向右移动会把方块推到最右侧', () => {
    const board: Board = [
      [2, 2, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ]
    expect(move(board, 'right').board[0]).toEqual([0, 0, 0, 4])
  })

  it('向上和向下移动会按列合并', () => {
    const board: Board = [
      [2, 0, 0, 0],
      [2, 0, 0, 0],
      [4, 0, 0, 0],
      [4, 0, 0, 0]
    ]
    expect(move(board, 'up').board.map((row) => row[0])).toEqual([4, 8, 0, 0])
    expect(move(board, 'down').board.map((row) => row[0])).toEqual([0, 0, 4, 8])
  })

  it('随机块只落在空格，数值为 2 或 4', () => {
    const board = createEmptyBoard()
    const result = addRandomTile(board, () => 0)
    expect(result.added).toEqual({ row: 0, col: 0, value: 2 })
    expect(result.board[0][0]).toBe(2)
  })

  it('棋盘满且没有相邻相同数字时无法移动', () => {
    const board: Board = [
      [2, 4, 2, 4],
      [4, 2, 4, 2],
      [2, 4, 2, 4],
      [4, 2, 4, 2]
    ]
    expect(canMove(board)).toBe(false)
  })

  it('有相邻相同数字时仍可移动', () => {
    const board: Board = [
      [2, 2, 4, 8],
      [4, 8, 16, 32],
      [2, 4, 8, 16],
      [4, 8, 16, 32]
    ]
    expect(canMove(board)).toBe(true)
  })

  it('读取最大数字块', () => {
    const board = createEmptyBoard()
    board[1][2] = 128
    board[3][0] = 16
    expect(maxTile(board)).toBe(128)
  })
})
