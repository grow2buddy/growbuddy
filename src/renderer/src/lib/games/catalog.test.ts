import { describe, expect, it } from 'vitest'
import {
  clampGameMinutes,
  clampGamePlays,
  GAME_CATALOG,
  GAME_MAP,
  GAME_MINUTES_MAX,
  GAME_MINUTES_MIN,
  GAME_PLAYS_MAX,
  GAME_PLAYS_MIN,
  getGameMeta
} from './catalog'

describe('GAME_CATALOG 数据完整性', () => {
  it('包含全部内置游戏的 id 列表', () => {
    expect(GAME_CATALOG.map((game) => game.id)).toEqual([
      '2048',
      'snake',
      'gomoku',
      'tetris',
      'sliding',
      'minesweeper',
      'memory'
    ])
  })

  it('每款游戏字段完整', () => {
    for (const game of GAME_CATALOG) {
      expect(game.id).toBeTruthy()
      expect(game.name).toBeTruthy()
      expect(game.emoji).toBeTruthy()
      expect(game.tagline).toBeTruthy()
      expect(game.description).toBeTruthy()
      expect(game.ageHint).toBeTruthy()
      expect(game.defaultCost).toBeGreaterThanOrEqual(1)
      expect(game.defaultMinutes).toBeGreaterThan(0)
      expect(game.defaultPlays).toBeGreaterThan(0)
      expect(game.supports.length).toBeGreaterThan(0)
      expect(['direction', 'pointer', 'mixed']).toContain(game.controls)
    }
  })

  it('游戏 id 唯一，且 GAME_MAP 与目录一致', () => {
    const ids = GAME_CATALOG.map((game) => game.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) {
      expect(GAME_MAP[id]?.id).toBe(id)
    }
  })

  it('同时支持时间与局数两种模式', () => {
    for (const game of GAME_CATALOG) {
      expect(game.supports).toContain('time')
      expect(game.supports).toContain('rounds')
    }
  })
})

describe('getGameMeta', () => {
  it('按 id 返回游戏信息', () => {
    expect(getGameMeta('snake')?.name).toBe('贪吃蛇')
  })

  it('未知或空 id 返回 undefined', () => {
    expect(getGameMeta('unknown')).toBeUndefined()
    expect(getGameMeta(undefined)).toBeUndefined()
  })
})

describe('clampGameMinutes', () => {
  it('限制在 1–60 分钟', () => {
    expect(clampGameMinutes(0)).toBe(GAME_MINUTES_MIN)
    expect(clampGameMinutes(120)).toBe(GAME_MINUTES_MAX)
    expect(clampGameMinutes(15)).toBe(15)
  })

  it('四舍五入并处理空值', () => {
    expect(clampGameMinutes(9.6)).toBe(10)
    expect(clampGameMinutes(undefined)).toBe(GAME_MINUTES_MAX)
  })
})

describe('clampGamePlays', () => {
  it('限制在 1–20 局', () => {
    expect(clampGamePlays(0)).toBe(GAME_PLAYS_MIN)
    expect(clampGamePlays(99)).toBe(GAME_PLAYS_MAX)
    expect(clampGamePlays(3)).toBe(3)
  })

  it('四舍五入并处理空值', () => {
    expect(clampGamePlays(1.4)).toBe(1)
    expect(clampGamePlays(undefined)).toBe(GAME_PLAYS_MIN)
  })
})
