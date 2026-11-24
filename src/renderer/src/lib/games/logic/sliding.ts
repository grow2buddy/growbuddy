export type SlidingSize = 3 | 4

export interface SlidingState {
  size: SlidingSize
  tiles: number[]
  moves: number
}

export function createSolved(size: SlidingSize): number[] {
  const total = size * size
  const tiles = Array.from({ length: total }, (_, index) => index + 1)
  tiles[total - 1] = 0
  return tiles
}

export function isSolved(tiles: number[]): boolean {
  for (let index = 0; index < tiles.length - 1; index += 1) {
    if (tiles[index] !== index + 1) return false
  }
  return tiles[tiles.length - 1] === 0
}

export function blankIndex(tiles: number[]): number {
  return tiles.indexOf(0)
}

function neighbors(index: number, size: number): number[] {
  const row = Math.floor(index / size)
  const col = index % size
  const result: number[] = []
  if (row > 0) result.push(index - size)
  if (row < size - 1) result.push(index + size)
  if (col > 0) result.push(index - 1)
  if (col < size - 1) result.push(index + 1)
  return result
}

function swap(tiles: number[], first: number, second: number): void {
  const temp = tiles[first]
  tiles[first] = tiles[second]
  tiles[second] = temp
}

export function createPuzzle(
  size: SlidingSize,
  random: () => number = Math.random
): SlidingState {
  const tiles = createSolved(size)
  let blank = blankIndex(tiles)
  let previous = -1
  const steps = size * size * 40
  for (let step = 0; step < steps; step += 1) {
    const options = neighbors(blank, size).filter((index) => index !== previous)
    const target = options[Math.floor(random() * options.length)]
    previous = blank
    swap(tiles, blank, target)
    blank = target
  }
  if (isSolved(tiles)) {
    const target = neighbors(blank, size)[0]
    swap(tiles, blank, target)
  }
  return { size, tiles, moves: 0 }
}

export function moveTile(state: SlidingState, index: number): SlidingState {
  if (index < 0 || index >= state.tiles.length) return state
  const blank = blankIndex(state.tiles)
  if (!neighbors(blank, state.size).includes(index)) return state
  const tiles = state.tiles.slice()
  swap(tiles, blank, index)
  return { ...state, tiles, moves: state.moves + 1 }
}

export function moveDirection(
  state: SlidingState,
  direction: 'up' | 'down' | 'left' | 'right'
): SlidingState {
  const blank = blankIndex(state.tiles)
  const row = Math.floor(blank / state.size)
  const col = blank % state.size
  if (direction === 'up') {
    if (row <= 0) return state
    return moveTile(state, blank - state.size)
  }
  if (direction === 'down') {
    if (row >= state.size - 1) return state
    return moveTile(state, blank + state.size)
  }
  if (direction === 'left') {
    if (col <= 0) return state
    return moveTile(state, blank - 1)
  }
  if (col >= state.size - 1) return state
  return moveTile(state, blank + 1)
}
