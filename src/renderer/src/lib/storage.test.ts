import { describe, expect, it } from 'vitest'
import type { AppData, Reward } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import { normalizeData } from './storage'

function baseData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [],
    activities: [],
    goals: [],
    checkins: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: DEFAULT_SETTINGS,
    activeChildId: null,
    ...overrides
  }
}

describe('normalizeData - rewards 字段', () => {
  it('为缺少 category 的旧奖励按成本推导分类', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '小奖', emoji: '🎁', type: 'item', cost: 2 } as Reward,
        { id: 'r2', name: '中奖', emoji: '🎈', type: 'item', cost: 6 } as Reward,
        { id: 'r3', name: '大奖', emoji: '🏆', type: 'item', cost: 12 } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].category).toBe('small')
    expect(normalized.rewards[1].category).toBe('medium')
    expect(normalized.rewards[2].category).toBe('large')
  })

  it('保留奖励已有的 category，不被成本推导覆盖', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '自定义', emoji: '🎁', type: 'item', cost: 1, category: 'large' } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].category).toBe('large')
  })

  it('stock 缺省时补为 null（不限量）', () => {
    const data = baseData({
      rewards: [{ id: 'r1', name: '不限量', emoji: '🎁', type: 'item', cost: 3 } as Reward]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].stock).toBeNull()
  })

  it('保留显式的 stock 值（包括 0）', () => {
    const data = baseData({
      rewards: [
        { id: 'r1', name: '有库存', emoji: '🎁', type: 'item', cost: 3, stock: 5 } as Reward,
        { id: 'r2', name: '已兑完', emoji: '🎁', type: 'item', cost: 3, stock: 0 } as Reward,
        { id: 'r3', name: '不限量', emoji: '🎁', type: 'item', cost: 3, stock: null } as Reward
      ]
    })
    const normalized = normalizeData(data)
    expect(normalized.rewards[0].stock).toBe(5)
    expect(normalized.rewards[1].stock).toBe(0)
    expect(normalized.rewards[2].stock).toBeNull()
  })

  it('rewards 缺省时使用默认奖励库', () => {
    const data = baseData({ rewards: undefined })
    const normalized = normalizeData(data)
    expect(normalized.rewards.length).toBeGreaterThan(0)
    // 默认奖励应全部带有 category 与 stock 字段
    for (const reward of normalized.rewards) {
      expect(reward.category).toBeDefined()
      expect(reward.stock).toBeDefined()
    }
  })

  it('不丢失奖励原有字段', () => {
    const reward: Reward = {
      id: 'r_screen',
      name: '看电视',
      emoji: '📺',
      type: 'screen',
      cost: 3,
      device: '电视',
      minutes: 20
    }
    const data = baseData({ rewards: [reward] })
    const normalized = normalizeData(data)
    const out = normalized.rewards[0]
    expect(out.device).toBe('电视')
    expect(out.minutes).toBe(20)
    expect(out.type).toBe('screen')
    expect(out.category).toBe('small')
    expect(out.stock).toBeNull()
  })
})
