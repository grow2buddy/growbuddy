import { describe, expect, it } from 'vitest'
import { checkWin, createBoard, findBestMove, isFull, scorePoint } from './gomoku'

describe('五子棋逻辑', () => {
  it('横向五连获胜', () => {
    const board = createBoard()
    for (let x = 3; x <= 7; x += 1) board[7][x] = 1
    expect(checkWin(board, 7, 7, 1)).toBe(true)
    expect(checkWin(board, 3, 7, 1)).toBe(true)
  })

  it('竖向和斜向五连获胜', () => {
    const vertical = createBoard()
    for (let y = 2; y <= 6; y += 1) vertical[y][4] = 2
    expect(checkWin(vertical, 4, 6, 2)).toBe(true)

    const diagonal = createBoard()
    for (let index = 0; index < 5; index += 1) diagonal[index][index] = 1
    expect(checkWin(diagonal, 4, 4, 1)).toBe(true)
  })

  it('四连不算获胜', () => {
    const board = createBoard()
    for (let x = 3; x <= 6; x += 1) board[7][x] = 1
    expect(checkWin(board, 6, 7, 1)).toBe(false)
  })

  it('棋盘下满时 isFull 为 true', () => {
    const board = createBoard(2)
    board[0][0] = 1
    board[0][1] = 2
    board[1][0] = 2
    board[1][1] = 1
    expect(isFull(board)).toBe(true)
  })

  it('空棋盘从中心开局', () => {
    const move = findBestMove(createBoard(), 2)
    expect(move).toEqual({ x: 7, y: 7 })
  })

  it('优先堵住对方的四连', () => {
    const board = createBoard()
    for (let x = 3; x <= 6; x += 1) board[7][x] = 1
    const move = findBestMove(board, 2)
    expect(move && (move.x === 2 || move.x === 7)).toBe(true)
    expect(move?.y).toBe(7)
  })

  it('优先补成自己的五连', () => {
    const board = createBoard()
    for (let x = 3; x <= 6; x += 1) board[7][x] = 2
    const move = findBestMove(board, 2)
    expect(move && (move.x === 2 || move.x === 7)).toBe(true)
  })

  it('落子点会获得威胁分', () => {
    const board = createBoard()
    for (let x = 3; x <= 5; x += 1) board[7][x] = 1
    expect(scorePoint(board, 6, 7, 1)).toBeGreaterThan(0)
  })
})
