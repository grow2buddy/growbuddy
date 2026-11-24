import Phaser from 'phaser'
import {
  TETRIS_COLS,
  TETRIS_ROWS,
  createGame,
  ghostY,
  hardDrop,
  move,
  rotate,
  shapeFor,
  softDrop,
  type TetrisPieceType,
  type TetrisState
} from '../logic/tetris'
import type { GameCallbacks, GameController, GameDirection } from '../types'

const SIZE = 720
const PAD = 24
const TOP = 92

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

const COLORS: Record<TetrisPieceType, number> = {
  I: 0x4cc9f0,
  O: 0xffd166,
  T: 0xb388ff,
  S: 0x8ee36b,
  Z: 0xf06d6a,
  J: 0x5a7dff,
  L: 0xff9f43
}

class TetrisScene extends Phaser.Scene implements GameController {
  private state: TetrisState = createGame()
  private ended = false
  private boardLayer!: Phaser.GameObjects.Graphics
  private previewLayer!: Phaser.GameObjects.Graphics
  private scoreText!: Phaser.GameObjects.Text
  private levelText!: Phaser.GameObjects.Text
  private timer?: Phaser.Time.TimerEvent
  private shownLevel = 1
  private lastScore = -1

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.state = createGame()
    this.ended = false
    this.shownLevel = 1
    this.lastScore = -1

    this.add
      .text(PAD, 18, '俄罗斯方块', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.add
      .text(SIZE - PAD, 30, '方向键移动 · ↑ 旋转 · 空格速降', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.boardLayer = this.add.graphics()
    this.previewLayer = this.add.graphics()
    this.scoreText = this.add
      .text(SIZE - PAD, 74, '得分 0', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(1, 0)
    this.levelText = this.add
      .text(SIZE - PAD, 108, '等级 1', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)
    this.add
      .text(SIZE - PAD, 148, '下一个', {
        fontFamily: FONT,
        fontSize: '18px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.bindKeyboard()
    this.render()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
    this.timer = this.time.addEvent({
      delay: this.gravityDelay(),
      loop: true,
      callback: () => this.step()
    })
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard
    if (!keyboard) return
    const bind = (key: string, action: () => void) => keyboard.on(`keydown-${key}`, action)
    bind('LEFT', () => this.direction('left'))
    bind('RIGHT', () => this.direction('right'))
    bind('DOWN', () => this.direction('down'))
    bind('UP', () => this.direction('up'))
    bind('A', () => this.direction('left'))
    bind('D', () => this.direction('right'))
    bind('S', () => this.direction('down'))
    bind('W', () => this.direction('up'))
    bind('SPACE', () => this.drop())
  }

  private metrics(): { cell: number; left: number; top: number } {
    const cell = Math.min(
      (SIZE - PAD * 2) / TETRIS_COLS,
      (SIZE - TOP - PAD) / TETRIS_ROWS
    )
    return { cell, left: (SIZE - cell * TETRIS_COLS) / 2, top: TOP }
  }

  private gravityDelay(): number {
    return Math.max(110, 620 - (this.shownLevel - 1) * 60)
  }

  private render(): void {
    const { cell, left, top } = this.metrics()
    this.boardLayer.clear()
    this.boardLayer.fillStyle(0x1f2a37, 1)
    this.boardLayer.fillRoundedRect(left, top, cell * TETRIS_COLS, cell * TETRIS_ROWS, 18)

    this.state.board.forEach((row, y) => {
      row.forEach((value, x) => {
        if (!value) return
        this.drawCell(left + x * cell, top + y * cell, cell, COLORS[value], 1)
      })
    })

    const ghost = ghostY(this.state)
    this.drawPiece(this.state, ghost, cell, left, top, 0.22)
    this.drawPiece(this.state, this.state.piece.y, cell, left, top, 1)

    this.scoreText.setText(`得分 ${this.state.score}`)
    this.levelText.setText(`等级 ${this.state.level}`)

    this.previewLayer.clear()
    const nextType = this.state.queue[0]
    if (nextType) {
      const previewCell = 20
      const shape = shapeFor(nextType, 0)
      const originX = SIZE - PAD - 16 - shape[0].length * previewCell
      const originY = 190
      shape.forEach((row, y) => {
        row.forEach((value, x) => {
          if (!value) return
          this.previewLayer.fillStyle(COLORS[nextType], 1)
          this.previewLayer.fillRoundedRect(
            originX + x * previewCell,
            originY + y * previewCell,
            previewCell - 2,
            previewCell - 2,
            5
          )
        })
      })
    }
  }

  private drawPiece(
    state: TetrisState,
    pieceY: number,
    cell: number,
    left: number,
    top: number,
    alpha: number
  ): void {
    const shape = shapeFor(state.piece.type, state.piece.rotation)
    shape.forEach((row, y) => {
      row.forEach((value, x) => {
        if (!value) return
        const px = left + (state.piece.x + x) * cell
        const py = top + (pieceY + y) * cell
        this.drawCell(px, py, cell, COLORS[state.piece.type], alpha)
      })
    })
  }

  private drawCell(x: number, y: number, cell: number, color: number, alpha: number): void {
    this.boardLayer.fillStyle(color, alpha)
    this.boardLayer.fillRoundedRect(x + 1.5, y + 1.5, cell - 3, cell - 3, 6)
  }

  private step(): void {
    if (this.ended) return
    this.state = softDrop(this.state)
    this.afterChange()
  }

  private afterChange(): void {
    this.render()
    if (this.state.score !== this.lastScore) {
      this.lastScore = this.state.score
      this.callbacks.onScore(this.state.score)
    }
    if (this.state.level !== this.shownLevel) {
      this.shownLevel = this.state.level
      this.timer?.remove(false)
      this.timer = this.time.addEvent({
        delay: this.gravityDelay(),
        loop: true,
        callback: () => this.step()
      })
    }
    if (this.state.over) this.endRound()
  }

  private endRound(): void {
    if (this.ended) return
    this.ended = true
    this.timer?.remove(false)
    this.callbacks.onRoundEnd({ score: this.state.score })
  }

  direction(dir: GameDirection): void {
    if (this.ended) return
    if (dir === 'left') this.state = move(this.state, -1)
    else if (dir === 'right') this.state = move(this.state, 1)
    else if (dir === 'down') this.state = softDrop(this.state)
    else this.state = rotate(this.state)
    this.afterChange()
  }

  rotate(): void {
    if (this.ended) return
    this.state = rotate(this.state)
    this.afterChange()
  }

  drop(): void {
    if (this.ended) return
    this.state = hardDrop(this.state)
    this.afterChange()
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
  return new TetrisScene(callbacks)
}
