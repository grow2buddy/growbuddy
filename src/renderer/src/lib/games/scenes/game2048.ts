import Phaser from 'phaser'
import {
  BOARD_SIZE,
  addRandomTile,
  canMove,
  createEmptyBoard,
  maxTile,
  move,
  type Board,
  type Direction
} from '../logic/merge2048'
import type { GameCallbacks, GameController, GameDirection } from '../types'

const SIZE = 720
const PAD = 24
const HEADER = 104
const GAP = 14

const TILE_STYLE: Record<number, { bg: number; fg: string }> = {
  0: { bg: 0xcdd6e3, fg: '#5b6b7c' },
  2: { bg: 0xeee4da, fg: '#776e65' },
  4: { bg: 0xede0c8, fg: '#776e65' },
  8: { bg: 0xf2b179, fg: '#ffffff' },
  16: { bg: 0xf59563, fg: '#ffffff' },
  32: { bg: 0xf67c5f, fg: '#ffffff' },
  64: { bg: 0xf65e3b, fg: '#ffffff' },
  128: { bg: 0xedcf72, fg: '#ffffff' },
  256: { bg: 0xedcc61, fg: '#ffffff' },
  512: { bg: 0xedc850, fg: '#ffffff' },
  1024: { bg: 0xedc53f, fg: '#ffffff' },
  2048: { bg: 0xedc22e, fg: '#ffffff' }
}

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

class Game2048Scene extends Phaser.Scene implements GameController {
  private board: Board = createEmptyBoard()
  private score = 0
  private ended = false
  private tileLayer!: Phaser.GameObjects.Container
  private scoreText!: Phaser.GameObjects.Text

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.board = createEmptyBoard()
    this.score = 0
    this.ended = false
    this.board = addRandomTile(this.board).board
    this.board = addRandomTile(this.board).board

    this.add
      .text(PAD, 24, '2048', {
        fontFamily: FONT,
        fontSize: '40px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.scoreText = this.add
      .text(SIZE - PAD, 36, '得分 0', {
        fontFamily: FONT,
        fontSize: '26px',
        color: '#5b6b7c'
      })
      .setOrigin(1, 0)

    const background = this.add.graphics()
    background.fillStyle(0xbbada0, 1)
    background.fillRoundedRect(PAD, HEADER, SIZE - PAD * 2, SIZE - HEADER - PAD, 26)

    this.tileLayer = this.add.container(0, 0)
    this.bindKeyboard()
    this.render()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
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

  private cellSize(): number {
    return (SIZE - PAD * 2 - GAP * (BOARD_SIZE + 1)) / BOARD_SIZE
  }

  private render(): void {
    this.tileLayer.removeAll(true)
    const cell = this.cellSize()
    for (let row = 0; row < BOARD_SIZE; row += 1) {
      for (let col = 0; col < BOARD_SIZE; col += 1) {
        const value = this.board[row][col]
        const x = PAD + GAP + col * (cell + GAP)
        const y = HEADER + GAP + row * (cell + GAP)
        const style = TILE_STYLE[value] ?? TILE_STYLE[2048]
        const tile = this.add.graphics()
        tile.fillStyle(style.bg, 1)
        tile.fillRoundedRect(x, y, cell, cell, 14)
        this.tileLayer.add(tile)
        if (value > 0) {
          const fontSize = value >= 1024 ? 38 : value >= 128 ? 44 : 50
          const text = this.add
            .text(x + cell / 2, y + cell / 2, String(value), {
              fontFamily: FONT,
              fontSize: `${fontSize}px`,
              color: style.fg,
              fontStyle: 'bold'
            })
            .setOrigin(0.5)
          this.tileLayer.add(text)
        }
      }
    }
    this.scoreText.setText(`得分 ${this.score}`)
  }

  direction(dir: GameDirection): void {
    if (this.ended) return
    const result = move(this.board, dir as Direction)
    if (!result.moved) return
    this.board = addRandomTile(result.board).board
    this.score += result.gained
    this.render()
    this.callbacks.onScore(this.score)
    if (!canMove(this.board)) this.endRound()
  }

  private endRound(): void {
    if (this.ended) return
    this.ended = true
    const best = maxTile(this.board)
    this.add
      .text(SIZE / 2, HEADER / 2 + 6, `最高 ${best}`, {
        fontFamily: FONT,
        fontSize: '26px',
        color: '#8a6d3b'
      })
      .setOrigin(0.5)
    this.callbacks.onRoundEnd({ score: this.score })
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
  return new Game2048Scene(callbacks)
}
