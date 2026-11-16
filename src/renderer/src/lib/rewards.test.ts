import { describe, expect, it } from 'vitest'
import type { Reward } from '@shared/types'
import { getRewardStock, hasLimitedStock, isRewardSoldOut, redeemStock, restoreStock } from './rewards'

function makeReward(overrides: Partial<Reward> = {}): Reward {
  return {
    id: 'reward_test',
    name: '测试奖励',
    emoji: '🎁',
    type: 'item',
    cost: 5,
    ...overrides
  }
}

describe('getRewardStock', () => {
  it('返回显式库存数字', () => {
    expect(getRewardStock(makeReward({ stock: 3 }))).toBe(3)
    expect(getRewardStock(makeReward({ stock: 0 }))).toBe(0)
  })

  it('stock 为 null 时返回 null（不限量）', () => {
    expect(getRewardStock(makeReward({ stock: null }))).toBeNull()
  })

  it('stock 缺省时返回 null（不限量）', () => {
    expect(getRewardStock(makeReward())).toBeNull()
  })
})

describe('hasLimitedStock', () => {
  it('有限库存返回 true', () => {
    expect(hasLimitedStock(makeReward({ stock: 5 }))).toBe(true)
    expect(hasLimitedStock(makeReward({ stock: 0 }))).toBe(true)
  })

  it('不限量返回 false', () => {
    expect(hasLimitedStock(makeReward({ stock: null }))).toBe(false)
    expect(hasLimitedStock(makeReward())).toBe(false)
  })
})

describe('isRewardSoldOut', () => {
  it('库存为 0 视为已兑完', () => {
    expect(isRewardSoldOut(makeReward({ stock: 0 }))).toBe(true)
  })

  it('库存大于 0 视为可兑换', () => {
    expect(isRewardSoldOut(makeReward({ stock: 1 }))).toBe(false)
    expect(isRewardSoldOut(makeReward({ stock: 5 }))).toBe(false)
  })

  it('不限量奖励永远不会售罄', () => {
    expect(isRewardSoldOut(makeReward({ stock: null }))).toBe(false)
    expect(isRewardSoldOut(makeReward())).toBe(false)
  })
})

describe('redeemStock', () => {
  it('扣减有限库存奖励的库存 1 次', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 })]
    const next = redeemStock(rewards, 'a')
    expect(next[0].stock).toBe(2)
  })

  it('不修改不限量奖励', () => {
    const rewards = [makeReward({ id: 'a', stock: null })]
    const next = redeemStock(rewards, 'a')
    expect(next[0].stock).toBeNull()
  })

  it('不匹配的 rewardId 不受影响', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 }), makeReward({ id: 'b', stock: 5 })]
    const next = redeemStock(rewards, 'b')
    expect(next[0].stock).toBe(3)
    expect(next[1].stock).toBe(4)
  })

  it('返回新数组，不修改原数组', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 })]
    const next = redeemStock(rewards, 'a')
    expect(next).not.toBe(rewards)
    expect(rewards[0].stock).toBe(3)
  })

  it('可以扣到 0（售罄）', () => {
    const rewards = [makeReward({ id: 'a', stock: 1 })]
    const next = redeemStock(rewards, 'a')
    expect(next[0].stock).toBe(0)
    expect(isRewardSoldOut(next[0])).toBe(true)
  })
})

describe('restoreStock', () => {
  it('回补有限库存奖励的库存 1 次', () => {
    const rewards = [makeReward({ id: 'a', stock: 2 })]
    const next = restoreStock(rewards, 'a')
    expect(next[0].stock).toBe(3)
  })

  it('不修改不限量奖励', () => {
    const rewards = [makeReward({ id: 'a', stock: null })]
    const next = restoreStock(rewards, 'a')
    expect(next[0].stock).toBeNull()
  })

  it('已售罄的奖励回补后变为可兑换', () => {
    const rewards = [makeReward({ id: 'a', stock: 0 })]
    const next = restoreStock(rewards, 'a')
    expect(next[0].stock).toBe(1)
    expect(isRewardSoldOut(next[0])).toBe(false)
  })

  it('不匹配的 rewardId 不受影响', () => {
    const rewards = [makeReward({ id: 'a', stock: 1 }), makeReward({ id: 'b', stock: 1 })]
    const next = restoreStock(rewards, 'a')
    expect(next[0].stock).toBe(2)
    expect(next[1].stock).toBe(1)
  })
})

describe('兑换-撤销 闭环', () => {
  it('先扣减再回补，库存恢复原值', () => {
    const rewards = [makeReward({ id: 'a', stock: 5 })]
    const afterRedeem = redeemStock(rewards, 'a')
    expect(afterRedeem[0].stock).toBe(4)
    const afterRestore = restoreStock(afterRedeem, 'a')
    expect(afterRestore[0].stock).toBe(5)
  })

  it('多次兑换后多次撤销，库存保持一致', () => {
    let rewards = [makeReward({ id: 'a', stock: 3 })]
    rewards = redeemStock(rewards, 'a')
    rewards = redeemStock(rewards, 'a')
    expect(rewards[0].stock).toBe(1)
    rewards = restoreStock(rewards, 'a')
    rewards = restoreStock(rewards, 'a')
    expect(rewards[0].stock).toBe(3)
  })
})
