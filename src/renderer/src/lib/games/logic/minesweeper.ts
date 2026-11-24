export interface MinesweeperState {
  width: number
  height: number
  mineTotal: number
  mineMap: boolean[][]
  revealed: boolean[][]
  flags: boolean[][]
  started: boolean
  over: boolean
  won: boolean
  exploded: boolean
  revealedCount: number
  flagCount: number
}

export interface CellPoint {
  x: number
  y: number
}

function grid<T>(width: number, height: number, value: T): T[][] {
  return Array.from({ length: height }, () => Array<T>(width).fill(value))
}

export function createBoard(width = 8, height = 8, mineTotal = 10): MinesweeperState {
  return {
    width,
    height,
    mineTotal,
    mineMap: grid(width, height, false),
    revealed: grid(width, height, false),
    flags: grid(width, height, false),
    started: false,
    over: false,
    won: false,
    exploded: false,
    revealedCount: 0,
    flagCount: 0
  }
}

export function neighbors(state: MinesweeperState, x: number, y: number): CellPoint[] {
  const result: CellPoint[] = []
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if (dx === 0 && dy === 0) continue
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || nx >= state.width || ny < 0 || ny >= state.height) continue
      result.push({ x: nx, y: ny })
    }
  }
  return result
}

export function adjacentMines(state: MinesweeperState, x: number, y: number): number {
  return neighbors(state, x, y).filter((cell) => state.mineMap[cell.y][cell.x]).length
}

function placeMines(
  state: MinesweeperState,
  safeX: number,
  safeY: number,
  random: () => number
): MinesweeperState {
  const candidates: CellPoint[] = []
  for (let y = 0; y < state.height; y += 1) {
    for (let x = 0; x < state.width; x += 1) {
      if (Math.abs(x - safeX) <= 1 && Math.abs(y - safeY) <= 1) continue
      candidates.push({ x, y })
    }
  }
  for (let index = candidates.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1))
    const temp = candidates[index]
    candidates[index] = candidates[target]
    candidates[target] = temp
  }
  const mineMap = state.mineMap.map((row) => row.slice())
  candidates.slice(0, state.mineTotal).forEach((cell) => {
    mineMap[cell.y][cell.x] = true
  })
  return { ...state, mineMap, started: true }
}

export function reveal(
  state: MinesweeperState,
  x: number,
  y: number,
  random: () => number = Math.random
): MinesweeperState {
  if (state.over) return state
  if (x < 0 || x >= state.width || y < 0 || y >= state.height) return state
  if (state.flags[y][x] || state.revealed[y][x]) return state

  const base = state.started ? state : placeMines(state, x, y, random)
  if (base.mineMap[y][x]) {
    return { ...base, over: true, exploded: true, won: false }
  }

  const revealed = base.revealed.map((row) => row.slice())
  let revealedCount = base.revealedCount
  const stack: CellPoint[] = [{ x, y }]
  while (stack.length > 0) {
    const cell = stack.pop() as CellPoint
    if (revealed[cell.y][cell.x] || base.flags[cell.y][cell.x]) continue
    revealed[cell.y][cell.x] = true
    revealedCount += 1
    if (adjacentMines(base, cell.x, cell.y) === 0) {
      neighbors(base, cell.x, cell.y).forEach((next) => {
        if (!revealed[next.y][next.x]) stack.push(next)
      })
    }
  }

  const won = revealedCount === base.width * base.height - base.mineTotal
  return { ...base, revealed, revealedCount, won, over: won }
}

export function toggleFlag(state: MinesweeperState, x: number, y: number): MinesweeperState {
  if (state.over) return state
  if (x < 0 || x >= state.width || y < 0 || y >= state.height) return state
  if (state.revealed[y][x]) return state
  const flags = state.flags.map((row) => row.slice())
  flags[y][x] = !flags[y][x]
  return { ...state, flags, flagCount: state.flagCount + (flags[y][x] ? 1 : -1) }
}
