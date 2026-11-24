import Phaser from 'phaser'
import {
  SNAKE_HEIGHT,
  SNAKE_WIDTH,
  createSnake,
  step,
  turn,
  type Direction,
  type SnakeState
} from '../logic/snake'
import type { GameCallbacks, GameController, GameDirection } from '../types'

const SIZE = 720
const PAD = 24
const TICK = 120

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

class SnakeScene extends Phaser.Scene implements GameController {
  private state: SnakeState = createSnake()
  private ended = false
  private boardLayer!: Phaser.GameObjects.Graphics
  private bodyLayer!: Phaser.GameObjects.Graphics
  private timer?: Phaser.Time.TimerEvent

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.state = createSnake()
    this.ended = false

    this.add
      .text(PAD, 18, '贪吃蛇', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.add
      .text(SIZE - PAD, 30, '方向键 / WASD 控制', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.boardLayer = this.add.graphics()
    this.bodyLayer = this.add.graphics()
    this.bindKeyboard()
    this.render()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
    this.timer = this.time.addEvent({ delay: TICK, loop: true, callback: () => this.tick() })
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard
    if (!keyboard) return
    const bind = (key: string, direction: GameDirection) => {
      keyboard.on(`keydown-${key}`, () => this.direction(direction))
    }
    bind('LEFT', 'left')
    bind('RIGHT', 'right')
    bind('UP', 'up')
    bind('DOWN', 'down')
    bind('A', 'left')
    bind('D', 'right')
    bind('W', 'up')
    bind('S', 'down')
  }

  private metrics(): { cell: number; left: number; top: number } {
    const top = 92
    const cell = Math.min(
      (SIZE - PAD * 2) / SNAKE_WIDTH,
      (SIZE - top - PAD) / SNAKE_HEIGHT
    )
    return { cell, left: (SIZE - cell * SNAKE_WIDTH) / 2, top }
  }

  private render(): void {
    const { cell, left, top } = this.metrics()
    const height = cell * SNAKE_HEIGHT
    this.boardLayer.clear()
    this.boardLayer.fillStyle(0x1f2a37, 1)
    this.boardLayer.fillRoundedRect(left, top, cell * SNAKE_WIDTH, height, 20)

    this.bodyLayer.clear()
    if (this.state.food) {
      this.bodyLayer.fillStyle(0xf06d6a, 1)
      this.bodyLayer.fillCircle(
        left + (this.state.food.x + 0.5) * cell,
        top + (this.state.food.y + 0.5) * cell,
        cell * 0.34
      )
    }
    this.state.snake.forEach((segment, index) => {
      this.bodyLayer.fillStyle(index === 0 ? 0x8ee36b : 0x57c94f, 1)
      this.bodyLayer.fillRoundedRect(
        left + segment.x * cell + 2,
        top + segment.y * cell + 2,
        cell - 4,
        cell - 4,
        9
      )
    })
  }

  private tick(): void {
    if (this.ended) return
    const result = step(this.state)
    this.state = result.state
    if (result.dead) {
      this.render()
      this.endRound()
      return
    }
    this.render()
    if (result.ate) this.callbacks.onScore(this.state.score)
  }

  private endRound(): void {
    if (this.ended) return
    this.ended = true
    this.timer?.remove(false)
    this.callbacks.onRoundEnd({ score: this.state.score })
  }

  direction(dir: GameDirection): void {
    if (this.ended) return
    this.state = turn(this.state, dir as Direction)
  }

  restart(): void {
    this.scene.restart()
  }

  pause(): void {
    this.scene.pause()
  }

  resume(): void {
    this.scene.resume()
  }
}

export function createScene(callbacks: GameCallbacks): Phaser.Scene {
  return new SnakeScene(callbacks)
}
