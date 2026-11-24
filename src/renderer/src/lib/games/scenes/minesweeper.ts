import Phaser from 'phaser'
import {
  adjacentMines,
  createBoard,
  reveal,
  toggleFlag,
  type MinesweeperState
} from '../logic/minesweeper'
import type { GameCallbacks, GameController } from '../types'

const SIZE = 720
const PAD = 24
const TOP = 118
const BOARD = 512
const COLS = 8
const ROWS = 8
const MINES = 10

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

const NUMBER_COLORS: Record<number, string> = {
  1: '#3b82f6',
  2: '#16a34a',
  3: '#ef4444',
  4: '#7c3aed',
  5: '#b45309',
  6: '#0891b2',
  7: '#111827',
  8: '#6b7280'
}

class MinesweeperScene extends Phaser.Scene implements GameController {
  private state: MinesweeperState = createBoard(COLS, ROWS, MINES)
  private ended = false
  private startedAt = 0
  private boardLayer!: Phaser.GameObjects.Container
  private progressText!: Phaser.GameObjects.Text
  private timeText!: Phaser.GameObjects.Text
  private press?: { x: number; y: number; at: number; handled: boolean }

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.state = createBoard(COLS, ROWS, MINES)
    this.ended = false
    this.press = undefined
    this.startedAt = this.time.now

    this.add
      .text(PAD, 18, '扫雷', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.add
      .text(SIZE - PAD, 30, '左键翻开 · 右键或长按插旗', {
        fontFamily: FONT,
        fontSize: '20px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.progressText = this.add
      .text(PAD, 76, `已翻开 0/${COLS * ROWS - MINES}`, {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(0, 0)
    this.timeText = this.add
      .text(SIZE - PAD, 76, '剩余雷 10', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#5b6b7c'
      })
      .setOrigin(1, 0)

    this.boardLayer = this.add.container(0, 0)
    this.input.mouse?.disableContextMenu()
    this.bindPointer()

    this.render()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
  }

  private bindPointer(): void {
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.ended) return
      const cell = this.cellAt(pointer)
      if (!cell) return
      if (pointer.rightButtonDown()) {
        this.flag(cell.x, cell.y)
        return
      }
      this.press = { ...cell, at: this.time.now, handled: false }
      this.time.delayedCall(420, () => {
        const press = this.press
        if (!press || press.handled || !pointer.isDown) return
        if (press.x !== cell.x || press.y !== cell.y) return
        press.handled = true
        this.flag(cell.x, cell.y)
      })
    })

    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      const press = this.press
      this.press = undefined
      if (!press || press.handled || this.ended) return
      const cell = this.cellAt(pointer)
      if (!cell || cell.x !== press.x || cell.y !== press.y) return
      this.open(cell.x, cell.y)
    })
  }

  private cellAt(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const left = (SIZE - BOARD) / 2
    const x = Math.floor((pointer.x - left) / (BOARD / COLS))
    const y = Math.floor((pointer.y - TOP) / (BOARD / ROWS))
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return null
    return { x, y }
  }

  private open(x: number, y: number): void {
    this.state = reveal(this.state, x, y)
    this.afterChange()
  }

  private flag(x: number, y: number): void {
    this.state = toggleFlag(this.state, x, y)
    this.afterChange()
  }

  private afterChange(): void {
    this.render()
    this.callbacks.onScore(this.state.revealedCount)
    if (this.state.over) {
      this.ended = true
      this.time.delayedCall(520, () => {
        this.callbacks.onRoundEnd({ score: this.state.revealedCount, win: this.state.won })
      })
    }
  }

  private render(): void {
    this.boardLayer.removeAll(true)
    const cell = BOARD / COLS
    const left = (SIZE - BOARD) / 2
    const elapsed = Math.max(0, Math.floor((this.time.now - this.startedAt) / 1000))

    this.progressText.setText(
      `已翻开 ${this.state.revealedCount}/${COLS * ROWS - MINES}`
    )
    this.timeText.setText(
      this.state.over
        ? this.state.won
          ? `胜利 · ${elapsed}s`
          : `踩雷 · ${elapsed}s`
        : `剩余雷 ${Math.max(0, MINES - this.state.flagCount)} · ${elapsed}s`
    )

    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const px = left + x * cell
        const py = TOP + y * cell
        const isRevealed = this.state.revealed[y][x]
        const isFlag = this.state.flags[y][x]
        const isMine = this.state.mineMap[y][x]

        const background = this.add.graphics()
        background.fillStyle(isRevealed ? 0xeef3f8 : 0xffffff, 1)
        background.fillRoundedRect(px + 3, py + 3, cell - 6, cell - 6, 10)
        background.lineStyle(2, 0xd8e1ec, 1)
        background.strokeRoundedRect(px + 3, py + 3, cell - 6, cell - 6, 10)
        this.boardLayer.add(background)

        if (!isRevealed && isFlag) {
          this.addCellText(px + cell / 2, py + cell / 2, '🚩', cell)
          continue
        }
        if (this.state.over && isMine) {
          this.addCellText(px + cell / 2, py + cell / 2, '💣', cell)
          continue
        }
        if (!isRevealed) continue
        const count = adjacentMines(this.state, x, y)
        if (count > 0) {
          this.boardLayer.add(
            this.add
              .text(px + cell / 2, py + cell / 2, `${count}`, {
                fontFamily: FONT,
                fontSize: `${Math.floor(cell * 0.42)}px`,
                color: NUMBER_COLORS[count] ?? '#3d4f66',
                fontStyle: 'bold'
              })
              .setOrigin(0.5, 0.5)
          )
        }
      }
    }

    if (this.state.over) {
      this.boardLayer.add(
        this.add
          .text(SIZE / 2, TOP + BOARD + 26, this.state.won ? '排雷成功！' : '踩到地雷了', {
            fontFamily: FONT,
            fontSize: '24px',
            color: this.state.won ? '#16a34a' : '#ef4444',
            fontStyle: 'bold'
          })
          .setOrigin(0.5, 0)
      )
    }
  }

  private addCellText(x: number, y: number, value: string, cell: number): void {
    this.boardLayer.add(
      this.add
        .text(x, y, value, {
          fontFamily: FONT,
          fontSize: `${Math.floor(cell * 0.4)}px`,
          color: '#3d4f66'
        })
        .setOrigin(0.5, 0.5)
    )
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
  return new MinesweeperScene(callbacks)
}
