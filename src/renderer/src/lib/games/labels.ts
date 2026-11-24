import type { GamePlayMode } from '@shared/types'
import { clampGameMinutes, clampGamePlays, getGameMeta } from './catalog'

export interface GameRewardLike {
  gameId?: string
  playMode?: GamePlayMode
  minutes?: number
  plays?: number
}

export function normalizeGamePlayMode(value: string | undefined): GamePlayMode {
  return value === 'rounds' ? 'rounds' : 'time'
}

/** 游戏奖励的一句话摘要，例如「2048 · 10 分钟」「贪吃蛇 · 2 局」 */
export function gameRewardSummary(reward: GameRewardLike): string {
  const meta = getGameMeta(reward.gameId)
  const name = meta?.name ?? '内置游戏'
  const mode = normalizeGamePlayMode(reward.playMode)
  if (mode === 'rounds') {
    return `${name} · ${clampGamePlays(reward.plays)} 局`
  }
  return `${name} · ${clampGameMinutes(reward.minutes)} 分钟`
}

/** 家长端用的完整描述，例如「内置游戏 · 2048 · 10 分钟」 */
export function gameRewardLabel(reward: GameRewardLike): string {
  return `内置游戏 · ${gameRewardSummary(reward)}`
}

export function gameEmoji(gameId?: string): string {
  return getGameMeta(gameId)?.emoji ?? '🎮'
}

export function gameName(gameId?: string): string {
  return getGameMeta(gameId)?.name ?? '内置游戏'
}
