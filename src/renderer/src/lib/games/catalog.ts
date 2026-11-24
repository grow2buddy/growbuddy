import type { GamePlayMode } from '@shared/types'

export interface GameMeta {
  id: string
  name: string
  emoji: string
  tagline: string
  description: string
  ageHint: string
  defaultCost: number
  defaultMinutes: number
  defaultPlays: number
  supports: GamePlayMode[]
}

export const GAME_MINUTES_MIN = 1
export const GAME_MINUTES_MAX = 60
export const GAME_PLAYS_MIN = 1
export const GAME_PLAYS_MAX = 20

export const GAME_CATALOG: GameMeta[] = [
  {
    id: '2048',
    name: '2048',
    emoji: '🔢',
    tagline: '合并数字，挑战最高分',
    description: '滑动数字方块，相同数字合并，看看能不能合出 2048。',
    ageHint: '小学中高年级',
    defaultCost: 3,
    defaultMinutes: 10,
    defaultPlays: 1,
    supports: ['time', 'rounds']
  },
  {
    id: 'snake',
    name: '贪吃蛇',
    emoji: '🐍',
    tagline: '吃果子变长，别撞到自己',
    description: '控制小蛇吃掉果子，身体会越来越长，小心墙壁和自己。',
    ageHint: '小学',
    defaultCost: 2,
    defaultMinutes: 10,
    defaultPlays: 2,
    supports: ['time', 'rounds']
  },
  {
    id: 'gomoku',
    name: '五子棋',
    emoji: '⚫',
    tagline: '和电脑下一盘，先连成五子',
    description: '你执黑先手，和电脑轮流落子，横竖斜任意方向先连成五子获胜。',
    ageHint: '小学中高年级',
    defaultCost: 4,
    defaultMinutes: 10,
    defaultPlays: 1,
    supports: ['time', 'rounds']
  }
]

export const GAME_MAP: Record<string, GameMeta> = Object.fromEntries(
  GAME_CATALOG.map((game) => [game.id, game])
)

export function getGameMeta(id?: string): GameMeta | undefined {
  return id ? GAME_MAP[id] : undefined
}

export function clampGameMinutes(value: number | undefined): number {
  const minutes = Math.round(value ?? GAME_MINUTES_MAX)
  return Math.min(GAME_MINUTES_MAX, Math.max(GAME_MINUTES_MIN, minutes))
}

export function clampGamePlays(value: number | undefined): number {
  const plays = Math.round(value ?? GAME_PLAYS_MIN)
  return Math.min(GAME_PLAYS_MAX, Math.max(GAME_PLAYS_MIN, plays))
}
