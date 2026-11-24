export const BOARD_SIZE = 4

export type Board = number[][]
export type Direction = 'up' | 'down' | 'left' | 'right'

export interface MoveResult {
  board: Board
  moved: boolean
  gained: number
}

export function createEmptyBoard(size = BOARD_SIZE): Board {
  return Array.from({ length: size }, () => Array<number>(size).fill(0))
}

export function cloneBoard(board: Board): Board {
  return board.map((row) => [...row])
}

export function emptyCells(board: Board): Array<{ row: number; col: number }> {
  const cells: Array<{ row: number; col: number }> = []
  board.forEach((row, rowIndex) => {
    row.forEach((value, colIndex) => {
      if (value === 0) cells.push({ row: rowIndex, col: colIndex })
    })
  })
  return cells
}

export function addRandomTile(
  board: Board,
  random: () => number = Math.random
): { board: Board; added: { row: number; col: number; value: number } | null } {
  const cells = emptyCells(board)
  if (cells.length === 0) return { board, added: null }
  const cell = cells[Math.min(cells.length - 1, Math.floor(random() * cells.length))]
  const value = random() < 0.9 ? 2 : 4
  const next = cloneBoard(board)
  next[cell.row][cell.col] = value
  return { board: next, added: { ...cell, value } }
}

function mergeLine(line: number[]): { line: number[]; gained: number; moved: boolean } {
  const compact = line.filter((value) => value !== 0)
  const merged: number[] = []
  let gained = 0
  for (let index = 0; index < compact.length; index += 1) {
    if (compact[index] === compact[index + 1]) {
      const value = compact[index] * 2
      merged.push(value)
      gained += value
      index += 1
    } else {
      merged.push(compact[index])
    }
  }
  while (merged.length < line.length) merged.push(0)
  const moved = merged.some((value, index) => value !== line[index])
  return { line: merged, gained, moved }
}

function moveLeft(board: Board): MoveResult {
  let gained = 0
  let moved = false
  const next = board.map((row) => {
    const result = mergeLine(row)
    gained += result.gained
    moved = moved || result.moved
    return result.line
  })
  return { board: next, moved, gained }
}

function reverseRows(board: Board): Board {
  return board.map((row) => [...row].reverse())
}

function transpose(board: Board): Board {
  return board[0].map((_, colIndex) => board.map((row) => row[colIndex]))
}

export function move(board: Board, direction: Direction): MoveResult {
  if (direction === 'left') return moveLeft(board)
  if (direction === 'right') {
    const result = moveLeft(reverseRows(board))
    return { ...result, board: reverseRows(result.board) }
  }
  if (direction === 'up') {
    const result = moveLeft(transpose(board))
    return { ...result, board: transpose(result.board) }
  }
  const result = moveLeft(reverseRows(transpose(board)))
  return { ...result, board: transpose(reverseRows(result.board)) }
}

export function canMove(board: Board): boolean {
  if (emptyCells(board).length > 0) return true
  for (let row = 0; row < board.length; row += 1) {
    for (let col = 0; col < board[row].length; col += 1) {
      const value = board[row][col]
      if (row + 1 < board.length && board[row + 1][col] === value) return true
      if (col + 1 < board[row].length && board[row][col + 1] === value) return true
    }
  }
  return false
}

export function maxTile(board: Board): number {
  return board.reduce((max, row) => Math.max(max, ...row), 0)
}
