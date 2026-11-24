export type GameDirection = 'up' | 'down' | 'left' | 'right'

export interface GameController {
  direction(dir: GameDirection): void
  restart(): void
  pause(): void
  resume(): void
  /** 可选：旋转（俄罗斯方块等） */
  rotate?(): void
  /** 可选：速降（俄罗斯方块等） */
  drop?(): void
}

export interface GameRoundResult {
  score: number
  win?: boolean
}

export interface GameCallbacks {
  onReady(controller: GameController): void
  onScore(score: number): void
  onRoundEnd(result: GameRoundResult): void
}
