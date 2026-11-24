export interface MemoryCard {
  id: number
  pairId: number
  matched: boolean
  flipped: boolean
}

export interface MemoryState {
  cards: MemoryCard[]
  first: number | null
  second: number | null
  moves: number
  locked: boolean
  matchedPairs: number
  totalPairs: number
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

export function createDeck(pairs: number, random: () => number = Math.random): MemoryCard[] {
  const pool: MemoryCard[] = []
  for (let pairId = 0; pairId < pairs; pairId += 1) {
    pool.push({ id: pairId * 2, pairId, matched: false, flipped: false })
    pool.push({ id: pairId * 2 + 1, pairId, matched: false, flipped: false })
  }
  return shuffle(pool, random)
}

export function createGame(pairs = 8, random: () => number = Math.random): MemoryState {
  return {
    cards: createDeck(pairs, random),
    first: null,
    second: null,
    moves: 0,
    locked: false,
    matchedPairs: 0,
    totalPairs: pairs
  }
}

export function flip(state: MemoryState, index: number): MemoryState {
  if (state.locked) return state
  const card = state.cards[index]
  if (!card || card.matched || card.flipped) return state

  const cards = state.cards.map((item, itemIndex) =>
    itemIndex === index ? { ...item, flipped: true } : item
  )
  if (state.first === null) {
    return { ...state, cards, first: index }
  }

  const firstCard = cards[state.first]
  if (firstCard.pairId === card.pairId) {
    const matched = cards.map((item, itemIndex) =>
      itemIndex === state.first || itemIndex === index ? { ...item, matched: true } : item
    )
    return {
      ...state,
      cards: matched,
      first: null,
      second: null,
      moves: state.moves + 1,
      matchedPairs: state.matchedPairs + 1
    }
  }

  return { ...state, cards, second: index, moves: state.moves + 1, locked: true }
}

export function resolveMismatch(state: MemoryState): MemoryState {
  if (!state.locked || state.first === null || state.second === null) return state
  const cards = state.cards.map((item, index) =>
    index === state.first || index === state.second ? { ...item, flipped: false } : item
  )
  return { ...state, cards, first: null, second: null, locked: false }
}

export function isDone(state: MemoryState): boolean {
  return state.matchedPairs === state.totalPairs
}
