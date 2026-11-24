import Phaser from 'phaser'
import {
  GOMOKU_SIZE,
  checkWin,
  createBoard,
  findBestMove,
  isFull,
  type Cell,
  type GomokuBoard,
  type Player
} from '../logic/gomoku'
import type { GameCallbacks, GameController, GameDirection } from '../types'

const SIZE = 720
const PAD = 24
const TOP = 92
const HUMAN: Player = 1
const AI: Player = 2

const FONT = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif'

class GomokuScene extends Phaser.Scene implements GameController {
  private board: GomokuBoard = createBoard()
  private ended = false
  private aiThinking = false
  private moves = 0
  private stoneLayer!: Phaser.GameObjects.Graphics
  private statusText!: Phaser.GameObjects.Text

  constructor(private readonly callbacks: GameCallbacks) {
    super('GameScene')
  }

  create(): void {
    this.board = createBoard()
    this.ended = false
    this.aiThinking = false
    this.moves = 0

    this.add
      .text(PAD, 18, '五子棋', {
        fontFamily: FONT,
        fontSize: '38px',
        color: '#40506a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
    this.statusText = this.add
      .text(SIZE - PAD, 28, '你执黑，先落子', {
        fontFamily: FONT,
        fontSize: '22px',
        color: '#7b8794'
      })
      .setOrigin(1, 0)

    this.drawBoard()
    this.stoneLayer = this.add.graphics()
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer))
    this.renderStones()
    this.callbacks.onScore(0)
    this.callbacks.onReady(this)
  }

  private metrics(): { cell: number; left: number; top: number } {
    const cell = Math.min(
      (SIZE - PAD * 2) / (GOMOKU_SIZE - 1),
      (SIZE - TOP - PAD) / (GOMOKU_SIZE - 1)
    )
    return {
      cell,
      left: (SIZE - cell * (GOMOKU_SIZE - 1)) / 2,
      top: TOP
    }
  }

  private drawBoard(): void {
    const { cell, left, top } = this.metrics()
    const size = cell * (GOMOKU_SIZE - 1)
    const board = this.add.graphics()
    board.fillStyle(0xe8c48a, 1)
    board.fillRoundedRect(left - 18, top - 18, size + 36, size + 36, 20)
    board.lineStyle(2, 0x9a6b3f, 0.85)
    for (let index = 0; index < GOMOKU_SIZE; index += 1) {
      const offset = index * cell
      board.lineBetween(left, top + offset, left + size, top + offset)
      board.lineBetween(left + offset, top, left + offset, top + size)
    }
    board.fillStyle(0x6b4423, 1)
    for (const x of [3, 7, 11]) {
      for (const y of [3, 7, 11]) {
        board.fillCircle(left + x * cell, top + y * cell, 4)
      }
    }
  }

  private renderStones(): void {
    const { cell, left, top } = this.metrics()
    this.stoneLayer.clear()
    for (let y = 0; y < GOMOKU_SIZE; y += 1) {
      for (let x = 0; x < GOMOKU_SIZE; x += 1) {
        const cellValue = this.board[y][x]
        if (cellValue === 0) continue
        const cx = left + x * cell
        const cy = top + y * cell
        this.stoneLayer.fillStyle(cellValue === HUMAN ? 0x27313d : 0xf7f7f2, 1)
        this.stoneLayer.fillCircle(cx, cy, cell * 0.42)
        this.stoneLayer.lineStyle(2, cellValue === HUMAN ? 0x111820 : 0xc7c2b6, 1)
        this.stoneLayer.strokeCircle(cx, cy, cell * 0.42)
      }
    }
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (this.ended || this.aiThinking) return
    const { cell, left, top } = this.metrics()
    const x = Math.round((pointer.x - left) / cell)
    const y = Math.round((pointer.y - top) / cell)
    if (x < 0 || y < 0 || x >= GOMOKU_SIZE || y >= GOMOKU_SIZE) return
    if (this.board[y][x] !== 0) return
    this.place(x, y, HUMAN)
    if (this.ended) return
    this.aiThinking = true
    this.statusText.setText('电脑思考中…')
    this.time.delayedCall(260, () => this.playAi())
  }

  private place(x: number, y: number, player: Player): void {
    this.board[y][x] = player as Cell
    this.moves += 1
    this.renderStones()
    this.callbacks.onScore(this.moves)
    if (checkWin(this.board, x, y, player)) {
      this.finish(player === HUMAN)
      return
    }
    if (isFull(this.board)) {
      this.finish(undefined)
    }
  }

  private playAi(): void {
    if (this.ended) {
      this.aiThinking = false
      return
    }
    const move = findBestMove(this.board, AI)
    if (!move) {
      this.finish(undefined)
      return
    }
    this.place(move.x, move.y, AI)
    this.aiThinking = false
    if (!this.ended) this.statusText.setText('轮到你落子')
  }

  private finish(win: boolean | undefined): void {
    if (this.ended) return
    this.ended = true
    this.aiThinking = false
    this.statusText.setText(win === true ? '你赢了！' : win === false ? '电脑赢了' : '平局')
    this.callbacks.onRoundEnd({ score: this.moves, win })
  }

  direction(_dir: GameDirection): void {
    // 五子棋使用点击落子，不需要方向控制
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
  return new GomokuScene(callbacks)
}
