export const TETRIS_COLS = 10
export const TETRIS_ROWS = 20

export type TetrisPieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'
export type TetrisCell = TetrisPieceType | 0
export type TetrisBoard = TetrisCell[][]

export interface ActivePiece {
  type: TetrisPieceType
  rotation: number
  x: number
  y: number
}

export interface TetrisState {
  board: TetrisBoard
  piece: ActivePiece
  queue: TetrisPieceType[]
  bag: TetrisPieceType[]
  score: number
  lines: number
  level: number
  over: boolean
}

export const TETRIS_TYPES: TetrisPieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

const BASE_SHAPES: Record<TetrisPieceType, number[][]> = {
  I: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
    [0, 0, 0, 0]
  ],
  O: [
    [1, 1],
    [1, 1]
  ],
  T: [
    [0, 1, 0],
    [1, 1, 1],
    [0, 0, 0]
  ],
  S: [
    [0, 1, 1],
    [1, 1, 0],
    [0, 0, 0]
  ],
  Z: [
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 0]
  ],
  J: [
    [1, 0, 0],
    [1, 1, 1],
    [0, 0, 0]
  ],
  L: [
    [0, 0, 1],
    [1, 1, 1],
    [0, 0, 0]
  ]
}

const SHAPE_CACHE = new Map<string, number[][]>()

const LINE_SCORES = [0, 100, 300, 500, 800]

export function emptyBoard(): TetrisBoard {
  return Array.from({ length: TETRIS_ROWS }, () => Array<TetrisCell>(TETRIS_COLS).fill(0))
}

function rotateMatrix(matrix: number[][]): number[][] {
  const size = matrix.length
  return Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, col) => matrix[size - 1 - col][row])
  )
}

export function shapeFor(type: TetrisPieceType, rotation: number): number[][] {
  const times = ((rotation % 4) + 4) % 4
  const key = `${type}-${times}`
  const cached = SHAPE_CACHE.get(key)
  if (cached) return cached
  let shape = BASE_SHAPES[type]
  for (let index = 0; index < times; index += 1) shape = rotateMatrix(shape)
  SHAPE_CACHE.set(key, shape)
  return shape
}

export function spawnPiece(type: TetrisPieceType): ActivePiece {
  const shape = shapeFor(type, 0)
  return {
    type,
    rotation: 0,
    x: Math.floor((TETRIS_COLS - shape[0].length) / 2),
    y: 0
  }
}

export function collides(board: TetrisBoard, piece: ActivePiece): boolean {
  const shape = shapeFor(piece.type, piece.rotation)
  for (let row = 0; row < shape.length; row += 1) {
    for (let col = 0; col < shape[row].length; col += 1) {
      if (!shape[row][col]) continue
      const x = piece.x + col
      const y = piece.y + row
      if (x < 0 || x >= TETRIS_COLS || y >= TETRIS_ROWS) return true
      if (y >= 0 && board[y][x] !== 0) return true
    }
  }
  return false
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const result = items.slice()
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1))
    const temp = result[index]
    result[index] = result[target]
    result[target] = temp
  }
  return result
}

interface DrawResult {
  type: TetrisPieceType
  queue: TetrisPieceType[]
  bag: TetrisPieceType[]
}

function drawType(
  queue: TetrisPieceType[],
  bag: TetrisPieceType[],
  random: () => number
): DrawResult {
  let nextQueue = queue.slice()
  let nextBag = bag.slice()
  while (nextQueue.length < 3) {
    if (nextBag.length === 0) nextBag = shuffle(TETRIS_TYPES, random)
    nextQueue.push(nextBag.shift() as TetrisPieceType)
  }
  const type = nextQueue.shift() as TetrisPieceType
  return { type, queue: nextQueue, bag: nextBag }
}

export function createGame(random: () => number = Math.random): TetrisState {
  let bag = shuffle(TETRIS_TYPES, random)
  let queue: TetrisPieceType[] = []
  while (queue.length < 3) {
    if (bag.length === 0) bag = shuffle(TETRIS_TYPES, random)
    queue.push(bag.shift() as TetrisPieceType)
  }
  const piece = spawnPiece(queue.shift() as TetrisPieceType)
  return {
    board: emptyBoard(),
    piece,
    queue,
    bag,
    score: 0,
    lines: 0,
    level: 1,
    over: collides(emptyBoard(), piece)
  }
}

export function move(state: TetrisState, dx: number): TetrisState {
  if (state.over) return state
  const piece = { ...state.piece, x: state.piece.x + dx }
  return collides(state.board, piece) ? state : { ...state, piece }
}

export function rotate(state: TetrisState): TetrisState {
  if (state.over) return state
  const rotation = (state.piece.rotation + 1) % 4
  for (const offset of [0, -1, 1, -2, 2]) {
    const piece = { ...state.piece, rotation, x: state.piece.x + offset }
    if (!collides(state.board, piece)) return { ...state, piece }
  }
  return state
}

export function clearLines(board: TetrisBoard): { board: TetrisBoard; cleared: number } {
  const remaining = board.filter((row) => row.some((cell) => cell === 0))
  const cleared = TETRIS_ROWS - remaining.length
  if (cleared === 0) return { board, cleared }
  const fresh = Array.from({ length: cleared }, () => Array<TetrisCell>(TETRIS_COLS).fill(0))
  return { board: [...fresh, ...remaining], cleared }
}

export function ghostY(state: TetrisState): number {
  let y = state.piece.y
  while (!collides(state.board, { ...state.piece, y: y + 1 })) y += 1
  return y
}

export function lockPiece(state: TetrisState, random: () => number = Math.random): TetrisState {
  if (state.over) return state
  const board = state.board.map((row) => row.slice() as TetrisCell[])
  const shape = shapeFor(state.piece.type, state.piece.rotation)
  for (let row = 0; row < shape.length; row += 1) {
    for (let col = 0; col < shape[row].length; col += 1) {
      if (!shape[row][col]) continue
      const x = state.piece.x + col
      const y = state.piece.y + row
      if (y >= 0 && y < TETRIS_ROWS && x >= 0 && x < TETRIS_COLS) board[y][x] = state.piece.type
    }
  }

  const cleared = clearLines(board)
  const lines = state.lines + cleared.cleared
  const next = drawType(state.queue, state.bag, random)
  const piece = spawnPiece(next.type)
  return {
    board: cleared.board,
    piece,
    queue: next.queue,
    bag: next.bag,
    score: state.score + LINE_SCORES[Math.min(cleared.cleared, 4)] * state.level,
    lines,
    level: 1 + Math.floor(lines / 10),
    over: collides(cleared.board, piece)
  }
}

export function softDrop(state: TetrisState, random: () => number = Math.random): TetrisState {
  if (state.over) return state
  const piece = { ...state.piece, y: state.piece.y + 1 }
  return collides(state.board, piece) ? lockPiece(state, random) : { ...state, piece }
}

export function hardDrop(state: TetrisState, random: () => number = Math.random): TetrisState {
  if (state.over) return state
  let y = state.piece.y
  while (!collides(state.board, { ...state.piece, y: y + 1 })) y += 1
  return lockPiece({ ...state, piece: { ...state.piece, y } }, random)
}

export function tick(state: TetrisState, random: () => number = Math.random): TetrisState {
  return softDrop(state, random)
}
