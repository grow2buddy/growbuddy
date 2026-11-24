import { describe, expect, it } from 'vitest'
import { createSnake, spawnFood, step, turn, type SnakeState } from './snake'

describe('贪吃蛇逻辑', () => {
  it('初始蛇长度 3，向右移动', () => {
    const state = createSnake(20, 20, () => 0)
    expect(state.snake).toHaveLength(3)
    expect(state.direction).toBe('right')
    expect(state.alive).toBe(true)
  })

  it('不允许 180 度反向', () => {
    const state = createSnake(20, 20, () => 0)
    expect(turn(state, 'left').direction).toBe('right')
    expect(turn(state, 'up').direction).toBe('up')
  })

  it('向前移动并保持长度', () => {
    const state = createSnake(20, 20, () => 0)
    const head = state.snake[0]
    const result = step(state, () => 0)
    expect(result.dead).toBe(false)
    expect(result.state.snake[0]).toEqual({ x: head.x + 1, y: head.y })
    expect(result.state.snake).toHaveLength(3)
  })

  it('撞墙会结束', () => {
    const state: SnakeState = {
      width: 5,
      height: 5,
      snake: [
        { x: 4, y: 2 },
        { x: 3, y: 2 },
        { x: 2, y: 2 }
      ],
      direction: 'right',
      food: { x: 0, y: 0 },
      alive: true,
      score: 0
    }
    expect(step(state, () => 0).dead).toBe(true)
    expect(step(state, () => 0).state.alive).toBe(false)
  })

  it('吃到果子会变长并加分', () => {
    const state: SnakeState = {
      width: 10,
      height: 10,
      snake: [
        { x: 5, y: 5 },
        { x: 4, y: 5 },
        { x: 3, y: 5 }
      ],
      direction: 'right',
      food: { x: 6, y: 5 },
      alive: true,
      score: 2
    }
    const result = step(state, () => 0)
    expect(result.ate).toBe(true)
    expect(result.state.score).toBe(3)
    expect(result.state.snake).toHaveLength(4)
  })

  it('撞到自己会结束', () => {
    const state: SnakeState = {
      width: 10,
      height: 10,
      snake: [
        { x: 5, y: 5 },
        { x: 5, y: 4 },
        { x: 4, y: 4 },
        { x: 4, y: 5 },
        { x: 3, y: 5 }
      ],
      direction: 'left',
      food: { x: 9, y: 9 },
      alive: true,
      score: 1
    }
    expect(step(state, () => 0).dead).toBe(true)
  })

  it('果子不会生成在蛇身上', () => {
    const snake = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 2, y: 0 }
    ]
    const food = spawnFood(snake, 3, 1, () => 0)
    expect(food).toBeNull()
  })
})
