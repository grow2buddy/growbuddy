import Phaser from 'phaser'
import {
  createPuzzle,
  isSolved,
  moveDirection,
  moveTile,
  type SlidingSize,
  type SlidingState
} from '../logic/sliding'
import type { GameCallbacks, GameController, GameDirection } from '../types'

const SIZE = 720
const PAD = 24
const TOP = 110
const BOARD = 576

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

class SlidingScene extends Phaser.Scene implements GameController {
  private state: SlidingState = createPuzzle(3)
  private size: SlidingSize = 3
  private ended = false
  private boardLayer!: Phaser.GameObjects.Container
  private scoreText!: Phaser.GameObjects.Text
  private button3!: Phaser.GameObjects.Text
  private button4!: Phaser.GameObjects.Text
  private tiles = new Map<number, Phaser.GameObjects.Container>()

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.add
      .text(PAD, 18, '数字华容道', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.add
      .text(SIZE - PAD, 30, '点击空格旁的数字，或用方向键', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.scoreText = this.add
      .text(PAD, 76, '步数 0', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(0, 0)

    this.button3 = this.makeSizeButton('3×3', SIZE - PAD - 150, 74, 3)
    this.button4 = this.makeSizeButton('4×4', SIZE - PAD - 72, 74, 4)

    this.boardLayer = this.add.container(0, 0)
    this.startPuzzle(3)
    this.callbacks.onReady(this)
  }

  private makeSizeButton(
    label: string,
    x: number,
    y: number,
    size: SlidingSize
  ): Phaser.GameObjects.Text {
    const button = this.add
      .text(x, y, label, {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#5b6b7c',
        backgroundColor: '#ffffff',
        padding: { left: 14, right: 14, top: 6, bottom: 6 }
      })
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true })
    button.on('pointerdown', () => this.startPuzzle(size))
    return button
  }

  private startPuzzle(size: SlidingSize): void {
    this.size = size
    this.state = createPuzzle(size)
    this.ended = false
    this.callbacks.onScore(0)
    this.scoreText.setText('步数 0')
    this.button3.setBackgroundColor(size === 3 ? '#ffd166' : '#ffffff')
    this.button4.setBackgroundColor(size === 4 ? '#ffd166' : '#ffffff')
    this.buildTiles()
    this.layoutTiles(false)
  }

  private cell(): number {
    return BOARD / this.size
  }

  private origin(): { left: number; top: number } {
    return { left: (SIZE - BOARD) / 2, top: TOP }
  }

  private buildTiles(): void {
    this.boardLayer.removeAll(true)
    this.tiles.clear()
    const cell = this.cell()
    for (let value = 1; value < this.size * this.size; value += 1) {
      const background = this.add.graphics()
      background.fillStyle(0xffffff, 1)
      background.fillRoundedRect(-cell / 2 + 5, -cell / 2 + 5, cell - 10, cell - 10, 18)
      background.lineStyle(3, 0xd8e1ec, 1)
      background.strokeRoundedRect(-cell / 2 + 5, -cell / 2 + 5, cell - 10, cell - 10, 18)

      const text = this.add
        .text(0, 0, `${value}`, {
          fontFamily: FONT,
          fontSize: `${Math.floor(cell * 0.36)}px`,
          color: '#3d4f66',
          fontStyle: 'bold'
        })
        .setOrigin(0.5, 0.5)

      const container = this.add.container(0, 0, [background, text])
      container.setSize(cell - 14, cell - 14)
      container.setInteractive({ useHandCursor: true })
      container.on('pointerdown', () => this.handleTileClick(value))
      this.boardLayer.add(container)
      this.tiles.set(value, container)
    }
  }

  private layoutTiles(animate: boolean): void {
    const cell = this.cell()
    const { left, top } = this.origin()
    this.state.tiles.forEach((value, index) => {
      if (!value) return
      const container = this.tiles.get(value)
      if (!container) return
      const x = left + (index % this.size) * cell + cell / 2
      const y = top + Math.floor(index / this.size) * cell + cell / 2
      if (animate) {
        this.tweens.add({ targets: container, x, y, duration: 90, ease: 'Quad.easeOut' })
      } else {
        container.setPosition(x, y)
      }
    })
  }

  private handleTileClick(value: number): void {
    if (this.ended) return
    const index = this.state.tiles.indexOf(value)
    this.applyState(moveTile(this.state, index))
  }

  private applyState(next: SlidingState): void {
    if (next === this.state) return
    this.state = next
    this.layoutTiles(true)
    this.scoreText.setText(`步数 ${this.state.moves}`)
    this.callbacks.onScore(this.state.moves)
    if (isSolved(this.state.tiles)) {
      this.ended = true
      this.time.delayedCall(320, () => {
        this.callbacks.onRoundEnd({ score: this.state.moves, win: true })
      })
    }
  }

  direction(dir: GameDirection): void {
    if (this.ended) return
    this.applyState(moveDirection(this.state, dir))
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
  return new SlidingScene(callbacks)
}
