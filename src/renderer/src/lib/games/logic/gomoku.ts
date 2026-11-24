export const GOMOKU_SIZE = 15

/** 0 空位，1 孩子（黑），2 电脑（白） */
export type Cell = 0 | 1 | 2
export type Player = 1 | 2
export type GomokuBoard = Cell[][]

export interface Point {
  x: number
  y: number
}

const DIRECTIONS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1]
]

export function createBoard(size = GOMOKU_SIZE): GomokuBoard {
  return Array.from({ length: size }, () => Array<Cell>(size).fill(0))
}

function inside(board: GomokuBoard, x: number, y: number): boolean {
  return y >= 0 && y < board.length && x >= 0 && x < board.length
}

export function checkWin(board: GomokuBoard, x: number, y: number, player: Player): boolean {
  if (!inside(board, x, y) || board[y][x] !== player) return false
  for (const [dx, dy] of DIRECTIONS) {
    let count = 1
    for (const sign of [1, -1]) {
      let nx = x + dx * sign
      let ny = y + dy * sign
      while (inside(board, nx, ny) && board[ny][nx] === player) {
        count += 1
        nx += dx * sign
        ny += dy * sign
      }
    }
    if (count >= 5) return true
  }
  return false
}

export function isFull(board: GomokuBoard): boolean {
  return board.every((row) => row.every((cell) => cell !== 0))
}

function openEnds(
  board: GomokuBoard,
  x: number,
  y: number,
  dx: number,
  dy: number,
  player: Player
): { count: number; open: number } {
  const size = board.length
  let count = 1
  let open = 0
  for (const sign of [1, -1]) {
    let nx = x + dx * sign
    let ny = y + dy * sign
    while (inside(board, nx, ny) && board[ny][nx] === player) {
      count += 1
      nx += dx * sign
      ny += dy * sign
    }
    if (inside(board, nx, ny) && nx >= 0 && ny >= 0 && nx < size && ny < size) {
      if (board[ny][nx] === 0) open += 1
    }
  }
  return { count, open }
}

/** 假设在 (x,y) 落子，评估该点在四个方向上的威胁分 */
export function scorePoint(
  board: GomokuBoard,
  x: number,
  y: number,
  player: Player
): number {
  let score = 0
  for (const [dx, dy] of DIRECTIONS) {
    const { count, open } = openEnds(board, x, y, dx, dy, player)
    if (count >= 5) {
      score += 1_000_000
    } else if (count === 4) {
      score += open === 2 ? 100_000 : open === 1 ? 20_000 : 0
    } else if (count === 3) {
      score += open === 2 ? 8_000 : open === 1 ? 1_500 : 0
    } else if (count === 2) {
      score += open === 2 ? 400 : open === 1 ? 80 : 0
    } else if (count === 1) {
      score += open === 2 ? 20 : 5
    }
  }
  return score
}

export function findBestMove(board: GomokuBoard, player: Player): Point | null {
  const size = board.length
  const center = Math.floor(size / 2)
  const hasStone = board.some((row) => row.some((cell) => cell !== 0))
  if (!hasStone) return { x: center, y: center }

  let best: Point | null = null
  let bestScore = -Infinity
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (board[y][x] !== 0) continue
      const attack = scorePoint(board, x, y, player)
      const defend = scorePoint(board, x, y, player === 1 ? 2 : 1)
      const distance = Math.abs(x - center) + Math.abs(y - center)
      const score = attack * 1.1 + defend - distance * 0.01
      if (score > bestScore) {
        bestScore = score
        best = { x, y }
      }
    }
  }
  return best
}
