import { describe, expect, it } from 'vitest'
import {
  TETRIS_COLS,
  TETRIS_ROWS,
  clearLines,
  collides,
  createGame,
  emptyBoard,
  hardDrop,
  move,
  rotate,
  shapeFor,
  type TetrisState
} from './tetris'

describe('俄罗斯方块基础规则', () => {
  it('初始化 10×20 棋盘并生成当前方块', () => {
    const state = createGame(() => 0.5)
    expect(state.board).toHaveLength(TETRIS_ROWS)
    expect(state.board[0]).toHaveLength(TETRIS_COLS)
    expect(state.over).toBe(false)
    expect(state.score).toBe(0)
    expect(state.level).toBe(1)
    expect(state.piece.type).toBeTruthy()
  })

  it('旋转后形状仍为方阵', () => {
    for (const type of ['I', 'O', 'T', 'S', 'Z', 'J', 'L'] as const) {
      for (let rotation = 0; rotation < 4; rotation += 1) {
        const shape = shapeFor(type, rotation)
        expect(shape.length).toBe(shape[0].length)
      }
    }
  })

  it('左右移动不会越界', () => {
    let state = createGame(() => 0.5)
    for (let index = 0; index < 20; index += 1) state = move(state, -1)
    expect(state.piece.x).toBeGreaterThanOrEqual(0)
    for (let index = 0; index < 30; index += 1) state = move(state, 1)
    expect(state.piece.x).toBeLessThan(TETRIS_COLS)
  })

  it('旋转不会把方块推出棋盘', () => {
    const state = { ...createGame(() => 0.5), piece: { type: 'T' as const, rotation: 0, x: 0, y: 0 } }
    const rotated = rotate(state)
    expect(collides(rotated.board, rotated.piece)).toBe(false)
  })

  it('硬降后方块落到底部并锁定', () => {
    const state = hardDrop(createGame(() => 0.5))
    const filled = state.board.flat().filter((cell) => cell !== 0)
    expect(filled.length).toBeGreaterThan(0)
    expect(state.piece.y).toBe(0)
  })

  it('满行会被清除', () => {
    const board = emptyBoard()
    for (let x = 0; x < TETRIS_COLS; x += 1) board[0][x] = 'I'
    board[1][0] = 'T'
    const result = clearLines(board)
    expect(result.cleared).toBe(1)
    expect(result.board).toHaveLength(TETRIS_ROWS)
    expect(result.board[1][0]).toBe('T')
    expect(result.board.every((row) => row[1] === 0)).toBe(true)
  })

  it('锁定并消行后计分与等级推进', () => {
    const board = emptyBoard()
    for (let x = 2; x < TETRIS_COLS; x += 1) board[TETRIS_ROWS - 1][x] = 'I'
    const state: TetrisState = {
      board,
      piece: { type: 'O', rotation: 0, x: 0, y: TETRIS_ROWS - 2 },
      queue: ['T', 'L', 'S'],
      bag: ['Z', 'J', 'I'],
      score: 0,
      lines: 0,
      level: 1,
      over: false
    }
    const next = hardDrop(state)
    expect(next.lines).toBe(1)
    expect(next.score).toBe(100)
    expect(next.board[TETRIS_ROWS - 1][0]).toBe('O')
  })

  it('顶部被占满时判定结束', () => {
    const board = emptyBoard()
    for (let x = 0; x < TETRIS_COLS; x += 1) board[0][x] = 'I'
    expect(collides(board, { type: 'O', rotation: 0, x: 4, y: 0 })).toBe(true)
  })
})
