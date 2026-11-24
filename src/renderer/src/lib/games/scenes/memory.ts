import Phaser from 'phaser'
import { createGame, flip, isDone, resolveMismatch, type MemoryState } from '../logic/memory'
import type { GameCallbacks, GameController } from '../types'

const SIZE = 720
const PAD = 24
const TOP = 128
const BOARD = 512
const COLS = 4
const ROWS = 4
const PAIRS = 8

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'
const FACES = ['🍎', '🍓', '🍇', '🍉', '🐶', '🐱', '🐰', '🦊']

interface CardView {
  container: Phaser.GameObjects.Container
  background: Phaser.GameObjects.Graphics
  label: Phaser.GameObjects.Text
}

class MemoryScene extends Phaser.Scene implements GameController {
  private state: MemoryState = createGame(PAIRS)
  private ended = false
  private views: CardView[] = []
  private progressText!: Phaser.GameObjects.Text
  private movesText!: Phaser.GameObjects.Text

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.state = createGame(PAIRS)
    this.ended = false
    this.views = []

    this.add
      .text(PAD, 18, '记忆翻牌', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.add
      .text(SIZE - PAD, 30, '翻开两张相同的图案', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.progressText = this.add
      .text(PAD, 76, `配对 0/${PAIRS}`, {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(0, 0)
    this.movesText = this.add
      .text(SIZE - PAD, 76, '步数 0', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(1, 0)

    this.buildCards()
    this.render()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
  }

  private buildCards(): void {
    const cell = BOARD / COLS
    const left = (SIZE - BOARD) / 2
    this.state.cards.forEach((_, index) => {
      const background = this.add.graphics()
      const label = this.add
        .text(0, 0, '?', {
          fontFamily: FONT,
          fontSize: `${Math.floor(cell * 0.42)}px`,
          color: '#ffffff'
        })
        .setOrigin(0.5, 0.5)
      const container = this.add.container(
        left + (index % COLS) * cell + cell / 2,
        TOP + Math.floor(index / COLS) * cell + cell / 2,
        [background, label]
      )
      container.setSize(cell - 14, cell - 14)
      container.setInteractive({ useHandCursor: true })
      container.on('pointerdown', () => this.onFlip(index))
      this.views.push({ container, background, label })
    })
  }

  private render(): void {
    const cell = BOARD / COLS
    this.state.cards.forEach((card, index) => {
      const view = this.views[index]
      if (!view) return
      const showFace = card.flipped || card.matched
      view.background.clear()
      view.background.fillStyle(showFace ? 0xfff3d6 : 0x5b7db1, 1)
      view.background.fillRoundedRect(-cell / 2 + 7, -cell / 2 + 7, cell - 14, cell - 14, 18)
      view.background.lineStyle(3, showFace ? 0xffd166 : 0x486a9c, 1)
      view.background.strokeRoundedRect(-cell / 2 + 7, -cell / 2 + 7, cell - 14, cell - 14, 18)
      view.label.setText(showFace ? FACES[card.pairId] ?? '★' : '?')
      view.label.setColor(showFace ? '#3d4f66' : '#ffffff')
      view.container.setAlpha(card.matched ? 0.55 : 1)
    })
    this.progressText.setText(`配对 ${this.state.matchedPairs}/${this.state.totalPairs}`)
    this.movesText.setText(`步数 ${this.state.moves}`)
  }

  private onFlip(index: number): void {
    if (this.ended) return
    const before = this.state
    this.state = flip(this.state, index)
    if (this.state === before) return
    this.render()
    this.callbacks.onScore(this.state.matchedPairs)
    if (this.state.locked) {
      this.time.delayedCall(780, () => {
        this.state = resolveMismatch(this.state)
        this.render()
      })
      return
    }
    if (isDone(this.state)) {
      this.ended = true
      this.time.delayedCall(400, () => {
        this.callbacks.onRoundEnd({ score: this.state.matchedPairs * 10, win: true })
      })
    }
  }

  direction(): void {
    // 指针类游戏，无需方向控制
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
  return new MemoryScene(callbacks)
}
