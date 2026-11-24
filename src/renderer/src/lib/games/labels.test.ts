import { describe, expect, it } from 'vitest'
import {
  gameEmoji,
  gameName,
  gameRewardLabel,
  gameRewardSummary,
  normalizeGamePlayMode
} from './labels'

describe('normalizeGamePlayMode', () => {
  it('rounds 原样返回，其余一律按时间模式', () => {
    expect(normalizeGamePlayMode('rounds')).toBe('rounds')
    expect(normalizeGamePlayMode('time')).toBe('time')
    expect(normalizeGamePlayMode(undefined)).toBe('time')
    expect(normalizeGamePlayMode('other')).toBe('time')
  })
})

describe('gameRewardSummary', () => {
  it('时间模式显示分钟数', () => {
    expect(gameRewardSummary({ gameId: '2048', playMode: 'time', minutes: 10 })).toBe(
      '2048 · 10 分钟'
    )
  })

  it('局数模式显示局数', () => {
    expect(gameRewardSummary({ gameId: 'snake', playMode: 'rounds', plays: 2 })).toBe(
      '贪吃蛇 · 2 局'
    )
  })

  it('缺省模式按时间处理并限制范围', () => {
    expect(gameRewardSummary({ gameId: 'gomoku', minutes: 999 })).toBe('五子棋 · 60 分钟')
    expect(gameRewardSummary({ gameId: 'gomoku', minutes: 0 })).toBe('五子棋 · 1 分钟')
  })

  it('局数越界时进行收敛', () => {
    expect(gameRewardSummary({ gameId: 'snake', playMode: 'rounds', plays: 0 })).toBe(
      '贪吃蛇 · 1 局'
    )
    expect(gameRewardSummary({ gameId: 'snake', playMode: 'rounds', plays: 99 })).toBe(
      '贪吃蛇 · 20 局'
    )
  })

  it('未知游戏回退为「内置游戏」', () => {
    expect(gameRewardSummary({ gameId: 'unknown', minutes: 5 })).toBe('内置游戏 · 5 分钟')
  })
})

describe('gameRewardLabel', () => {
  it('带「内置游戏」前缀', () => {
    expect(gameRewardLabel({ gameId: '2048', playMode: 'time', minutes: 10 })).toBe(
      '内置游戏 · 2048 · 10 分钟'
    )
  })
})

describe('gameEmoji / gameName', () => {
  it('返回对应游戏的图标与名称', () => {
    expect(gameEmoji('snake')).toBe('🐍')
    expect(gameName('gomoku')).toBe('五子棋')
  })

  it('未知游戏回退默认值', () => {
    expect(gameEmoji('unknown')).toBe('🎮')
    expect(gameEmoji()).toBe('🎮')
    expect(gameName('unknown')).toBe('内置游戏')
  })
})
