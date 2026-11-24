export const SNAKE_WIDTH = 20
export const SNAKE_HEIGHT = 20

export type Direction = 'up' | 'down' | 'left' | 'right'

export interface Point {
  x: number
  y: number
}

export interface SnakeState {
  width: number
  height: number
  /** 蛇身，头部在前 */
  snake: Point[]
  direction: Direction
  food: Point | null
  alive: boolean
  score: number
}

const DELTA: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
}

function isOpposite(a: Direction, b: Direction): boolean {
  return DELTA[a].x + DELTA[b].x === 0 && DELTA[a].y + DELTA[b].y === 0
}

function occupied(snake: Point[], point: Point): boolean {
  return snake.some((segment) => segment.x === point.x && segment.y === point.y)
}

export function spawnFood(
  snake: Point[],
  width: number,
  height: number,
  random: () => number = Math.random
): Point | null {
  const cells: Point[] = []
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!occupied(snake, { x, y })) cells.push({ x, y })
    }
  }
  if (cells.length === 0) return null
  return cells[Math.min(cells.length - 1, Math.floor(random() * cells.length))]
}

export function createSnake(
  width = SNAKE_WIDTH,
  height = SNAKE_HEIGHT,
  random: () => number = Math.random
): SnakeState {
  const snake: Point[] = [
    { x: Math.floor(width / 2), y: Math.floor(height / 2) },
    { x: Math.floor(width / 2) - 1, y: Math.floor(height / 2) },
    { x: Math.floor(width / 2) - 2, y: Math.floor(height / 2) }
  ]
  return {
    width,
    height,
    snake,
    direction: 'right',
    food: spawnFood(snake, width, height, random),
    alive: true,
    score: 0
  }
}

/** 转向；不允许 180 度直接反向 */
export function turn(state: SnakeState, direction: Direction): SnakeState {
  if (!state.alive || isOpposite(state.direction, direction)) return state
  return { ...state, direction }
}

export interface StepResult {
  state: SnakeState
  ate: boolean
  dead: boolean
}

export function step(state: SnakeState, random: () => number = Math.random): StepResult {
  if (!state.alive) return { state, ate: false, dead: true }
  const delta = DELTA[state.direction]
  const head = state.snake[0]
  const nextHead = { x: head.x + delta.x, y: head.y + delta.y }
  const hitsWall =
    nextHead.x < 0 ||
    nextHead.y < 0 ||
    nextHead.x >= state.width ||
    nextHead.y >= state.height
  const willEat = !!state.food && nextHead.x === state.food.x && nextHead.y === state.food.y
  const body = willEat ? state.snake : state.snake.slice(0, -1)
  const hitsSelf = occupied(body, nextHead)
  if (hitsWall || hitsSelf) {
    return { state: { ...state, alive: false }, ate: false, dead: true }
  }
  const snake = [nextHead, ...(willEat ? state.snake : state.snake.slice(0, -1))]
  const food = willEat ? spawnFood(snake, state.width, state.height, random) : state.food
  return {
    state: {
      ...state,
      snake,
      food,
      score: willEat ? state.score + 1 : state.score
    },
    ate: willEat,
    dead: false
  }
}
