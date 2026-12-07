import { describe, expect, it } from 'vitest'
import type { Redemption, Reward, Settings } from '@shared/types'
import { DEFAULT_SETTINGS } from './seed'
import {
  countRedeemedByChild,
  countRedeemedByChildOn,
  countRedeemedOn,
  dailyLimitFor,
  dailyRemaining,
  getRewardStock,
  hasLimitedStock,
  isRewardDayBlocked,
  isRewardSeasonBlocked,
  isRewardSoldOut,
  perChildRemaining,
  redeemFrequencyBlock,
  redeemStock,
  restoreStock
} from './rewards'

const TODAY = '2026-06-15' // 周一（工作日）
const REST = '2026-06-14' // 周日（节假日）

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

function makeSettings(holidays: string[] = []): Settings {
  return {
    parentPin: '',
    autoLaunch: false,
    parent: { idleMinutes: 0 },
    checkin: { enabled: false, weekdayStart: '18:00' },
    display: { holidays, enabled: false, weekdayStart: '18:00', holidayAllDay: true, idleMinutes: 0, carouselSeconds: 0, exitHoldSeconds: 0 },
    tvCast: { ...DEFAULT_SETTINGS.tvCast, enabled: false, times: [] },
    tvClient: DEFAULT_SETTINGS.tvClient,
    mi: { enabled: false, deviceId: '', deviceName: '', reminderEnabled: false, reminderTimes: [], announceCheckin: false, announceBadge: false, announceGoal: false, announceRedeem: false },
    timer: { warnMinutes: 3, announce: true, autoOffTv: false, autoCast: false, tvDeviceId: '', tvDeviceName: '' },
    redeem: { enabled: false, weekdayStart: '16:30', weekdayEnd: '21:30' },
    epic: { showPinyin: true, speakRate: 1 },
    assistant: DEFAULT_SETTINGS.assistant,
    ai: DEFAULT_SETTINGS.ai,
    hardware: DEFAULT_SETTINGS.hardware
  }
}

describe('getRewardStock', () => {
  it('返回显式库存数字', () => {
    expect(getRewardStock(makeReward({ stock: 3 }), TODAY)).toBe(3)
    expect(getRewardStock(makeReward({ stock: 0 }), TODAY)).toBe(0)
  })

  it('stock 为 null 时返回 null（不限量）', () => {
    expect(getRewardStock(makeReward({ stock: null }), TODAY)).toBeNull()
  })

  it('stock 缺省时返回 null（不限量）', () => {
    expect(getRewardStock(makeReward(), TODAY)).toBeNull()
  })

  it('周期奖励跨周期后返回 stockLimit（视为已重置）', () => {
    const reward = makeReward({
      stock: 0,
      stockLimit: 2,
      stockReset: 'weekly',
      stockPeriod: '2026-06-01' // 上一个周期
    })
    expect(getRewardStock(reward, TODAY)).toBe(2)
  })

  it('周期奖励在当前周期内返回实际剩余', () => {
    const reward = makeReward({
      stock: 1,
      stockLimit: 2,
      stockReset: 'weekly',
      stockPeriod: '2026-06-15' // 当前周期（本周一）
    })
    expect(getRewardStock(reward, TODAY)).toBe(1)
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
    expect(isRewardSoldOut(makeReward({ stock: 0 }), TODAY)).toBe(true)
  })

  it('库存大于 0 视为可兑换', () => {
    expect(isRewardSoldOut(makeReward({ stock: 1 }), TODAY)).toBe(false)
    expect(isRewardSoldOut(makeReward({ stock: 5 }), TODAY)).toBe(false)
  })

  it('不限量奖励永远不会售罄', () => {
    expect(isRewardSoldOut(makeReward({ stock: null }), TODAY)).toBe(false)
    expect(isRewardSoldOut(makeReward(), TODAY)).toBe(false)
  })

  it('周期奖励跨周期后即使 stock 为 0 也不算售罄（已重置）', () => {
    const reward = makeReward({
      stock: 0,
      stockLimit: 2,
      stockReset: 'weekly',
      stockPeriod: '2026-06-01'
    })
    expect(isRewardSoldOut(reward, TODAY)).toBe(false)
  })
})

describe('isRewardSeasonBlocked', () => {
  it('allowedMonths 为空时不限制', () => {
    expect(isRewardSeasonBlocked(makeReward({ allowedMonths: null }), TODAY)).toBe(false)
    expect(isRewardSeasonBlocked(makeReward(), TODAY)).toBe(false)
  })

  it('当前月份在允许列表内时不限制', () => {
    // TODAY 是 6 月
    expect(isRewardSeasonBlocked(makeReward({ allowedMonths: [6, 7, 8] }), TODAY)).toBe(false)
  })

  it('当前月份不在允许列表内时受限', () => {
    expect(isRewardSeasonBlocked(makeReward({ allowedMonths: [12, 1, 2] }), TODAY)).toBe(true)
  })
})

describe('isRewardDayBlocked', () => {
  it('allowedDays 为空时不限制', () => {
    expect(isRewardDayBlocked(makeReward({ allowedDays: null }), makeSettings(), TODAY)).toBe(false)
  })

  it('仅节假日：工作日受限', () => {
    // TODAY 是周一（工作日）
    expect(isRewardDayBlocked(makeReward({ allowedDays: 'rest' }), makeSettings(), TODAY)).toBe(true)
  })

  it('仅节假日：休息日不受限', () => {
    // 2026-06-14 是周日
    expect(isRewardDayBlocked(makeReward({ allowedDays: 'rest' }), makeSettings(), '2026-06-14')).toBe(false)
  })

  it('仅工作日：工作日不受限', () => {
    expect(isRewardDayBlocked(makeReward({ allowedDays: 'weekday' }), makeSettings(), TODAY)).toBe(false)
  })

  it('仅工作日：休息日受限', () => {
    expect(isRewardDayBlocked(makeReward({ allowedDays: 'weekday' }), makeSettings(), '2026-06-14')).toBe(true)
  })

  it('法定假日视为休息日', () => {
    const settings = makeSettings(['2026-06-15'])
    expect(isRewardDayBlocked(makeReward({ allowedDays: 'rest' }), settings, TODAY)).toBe(false)
  })
})

describe('redeemStock', () => {
  it('扣减有限库存奖励的库存 1 次', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 })]
    const next = redeemStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(2)
  })

  it('不修改不限量奖励', () => {
    const rewards = [makeReward({ id: 'a', stock: null })]
    const next = redeemStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBeNull()
  })

  it('不匹配的 rewardId 不受影响', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 }), makeReward({ id: 'b', stock: 5 })]
    const next = redeemStock(rewards, 'b', TODAY)
    expect(next[0].stock).toBe(3)
    expect(next[1].stock).toBe(4)
  })

  it('返回新数组，不修改原数组', () => {
    const rewards = [makeReward({ id: 'a', stock: 3 })]
    const next = redeemStock(rewards, 'a', TODAY)
    expect(next).not.toBe(rewards)
    expect(rewards[0].stock).toBe(3)
  })

  it('可以扣到 0（售罄）', () => {
    const rewards = [makeReward({ id: 'a', stock: 1 })]
    const next = redeemStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(0)
    expect(isRewardSoldOut(next[0], TODAY)).toBe(true)
  })

  it('周期奖励跨周期时先重置到 stockLimit 再扣减', () => {
    const rewards = [
      makeReward({
        id: 'a',
        stock: 0,
        stockLimit: 2,
        stockReset: 'weekly',
        stockPeriod: '2026-06-01'
      })
    ]
    const next = redeemStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(1) // 重置到 2 再扣 1
    expect(next[0].stockPeriod).toBe('2026-06-15') // 更新为当前周期
  })
})

describe('restoreStock', () => {
  it('回补有限库存奖励的库存 1 次', () => {
    const rewards = [makeReward({ id: 'a', stock: 2 })]
    const next = restoreStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(3)
  })

  it('不修改不限量奖励', () => {
    const rewards = [makeReward({ id: 'a', stock: null })]
    const next = restoreStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBeNull()
  })

  it('已售罄的奖励回补后变为可兑换', () => {
    const rewards = [makeReward({ id: 'a', stock: 0 })]
    const next = restoreStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(1)
    expect(isRewardSoldOut(next[0], TODAY)).toBe(false)
  })

  it('不匹配的 rewardId 不受影响', () => {
    const rewards = [makeReward({ id: 'a', stock: 1 }), makeReward({ id: 'b', stock: 1 })]
    const next = restoreStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(2)
    expect(next[1].stock).toBe(1)
  })

  it('周期奖励回补不超过 stockLimit', () => {
    const rewards = [
      makeReward({
        id: 'a',
        stock: 2,
        stockLimit: 2,
        stockReset: 'weekly',
        stockPeriod: '2026-06-15'
      })
    ]
    const next = restoreStock(rewards, 'a', TODAY)
    expect(next[0].stock).toBe(2) // 不超过上限
  })
})

describe('兑换-撤销 闭环', () => {
  it('先扣减再回补，库存恢复原值', () => {
    const rewards = [makeReward({ id: 'a', stock: 5 })]
    const afterRedeem = redeemStock(rewards, 'a', TODAY)
    expect(afterRedeem[0].stock).toBe(4)
    const afterRestore = restoreStock(afterRedeem, 'a', TODAY)
    expect(afterRestore[0].stock).toBe(5)
  })

  it('多次兑换后多次撤销，库存保持一致', () => {
    let rewards = [makeReward({ id: 'a', stock: 3 })]
    rewards = redeemStock(rewards, 'a', TODAY)
    rewards = redeemStock(rewards, 'a', TODAY)
    expect(rewards[0].stock).toBe(1)
    rewards = restoreStock(rewards, 'a', TODAY)
    rewards = restoreStock(rewards, 'a', TODAY)
    expect(rewards[0].stock).toBe(3)
  })

  it('旧数据（只有 stock、无 stockReset）行为与之前一致', () => {
    const rewards = [makeReward({ id: 'a', stock: 5 })]
    const afterRedeem = redeemStock(rewards, 'a', TODAY)
    expect(afterRedeem[0].stock).toBe(4)
    expect(afterRedeem[0].stockReset).toBeUndefined()
    expect(afterRedeem[0].stockLimit).toBeUndefined()
  })
})

function makeRecord(overrides: Partial<Redemption> = {}): Redemption {
  return {
    id: 'r1',
    childId: 'c1',
    reward: '测试奖励',
    cost: 1,
    date: TODAY,
    at: '',
    rewardId: 'reward_test',
    ...overrides
  }
}

describe('频次限制统计', () => {
  it('countRedeemedOn 统计当日全家合计，不跨日、不匹配其他奖励', () => {
    const records = [
      makeRecord({ id: 'r1' }),
      makeRecord({ id: 'r2', childId: 'c2' }),
      makeRecord({ id: 'r3', date: '2026-06-14' }),
      makeRecord({ id: 'r4', rewardId: 'other' })
    ]
    expect(countRedeemedOn(records, 'reward_test', TODAY)).toBe(2)
  })

  it('countRedeemedByChildOn 按孩子统计当日次数，不含其他孩子、不跨日', () => {
    const records = [
      makeRecord({ id: 'r1' }),
      makeRecord({ id: 'r2', childId: 'c2' }),
      makeRecord({ id: 'r3', date: '2026-06-14' }),
      makeRecord({ id: 'r4', rewardId: 'other' })
    ]
    expect(countRedeemedByChildOn(records, 'reward_test', 'c1', TODAY)).toBe(1)
  })

  it('countRedeemedByChild 统计单人全部历史，跨日期累计，不含其他孩子', () => {
    const records = [
      makeRecord({ id: 'r1' }),
      makeRecord({ id: 'r2', date: '2026-06-14' }),
      makeRecord({ id: 'r3', childId: 'c2' }),
      makeRecord({ id: 'r4', rewardId: 'other' })
    ]
    expect(countRedeemedByChild(records, 'reward_test', 'c1')).toBe(2)
  })

  it('dailyLimitFor 专属字段优先于通用兜底，都未设置返回 null', () => {
    expect(dailyLimitFor(makeReward(), false)).toBeNull()
    expect(dailyLimitFor(makeReward({ dailyLimit: 3 }), false)).toBe(3)
    expect(dailyLimitFor(makeReward({ dailyLimit: 3, weekdayDailyLimit: 1 }), false)).toBe(1)
    expect(dailyLimitFor(makeReward({ dailyLimit: 3, restDailyLimit: 2 }), true)).toBe(2)
    // 工作日取工作日专属，节假日取节假日专属，互不串档
    expect(dailyLimitFor(makeReward({ weekdayDailyLimit: 1, restDailyLimit: 2 }), false)).toBe(1)
    expect(dailyLimitFor(makeReward({ weekdayDailyLimit: 1, restDailyLimit: 2 }), true)).toBe(2)
  })

  it('dailyRemaining 未设置每日上限时返回 null', () => {
    const settings = makeSettings()
    expect(dailyRemaining(makeReward(), [], TODAY, 'c1', settings)).toBeNull()
    expect(dailyRemaining(makeReward({ dailyLimit: null }), [], TODAY, 'c1', settings)).toBeNull()
  })

  it('dailyRemaining 按孩子各自扣减，其他孩子的记录不占用本人额度', () => {
    const reward = makeReward({ dailyLimit: 2 })
    const settings = makeSettings()
    expect(dailyRemaining(reward, [], TODAY, 'c1', settings)).toBe(2)
    expect(dailyRemaining(reward, [makeRecord({ id: 'r1' })], TODAY, 'c1', settings)).toBe(1)
    expect(
      dailyRemaining(reward, [makeRecord({ id: 'r2', childId: 'c2' })], TODAY, 'c1', settings)
    ).toBe(2)
  })

  it('dailyRemaining 工作日专属在工作日生效，节假日专属在休息日生效', () => {
    const settings = makeSettings()
    const weekdayReward = makeReward({ weekdayDailyLimit: 1 })
    expect(dailyRemaining(weekdayReward, [], TODAY, 'c1', settings)).toBe(1)
    expect(dailyRemaining(weekdayReward, [], REST, 'c1', settings)).toBeNull()
    const restReward = makeReward({ restDailyLimit: 2 })
    expect(dailyRemaining(restReward, [], REST, 'c1', settings)).toBe(2)
    expect(dailyRemaining(restReward, [], TODAY, 'c1', settings)).toBeNull()
  })

  it('dailyRemaining 专属上限优先于通用兜底', () => {
    const reward = makeReward({ dailyLimit: 5, weekdayDailyLimit: 1 })
    expect(dailyRemaining(reward, [], TODAY, 'c1', makeSettings())).toBe(1)
  })

  it('perChildRemaining 未设置每人上限时返回 null', () => {
    expect(perChildRemaining(makeReward(), [], 'c1')).toBeNull()
    expect(perChildRemaining(makeReward({ perChildLimit: null }), [], 'c1')).toBeNull()
  })

  it('perChildRemaining 按单人累计次数扣减，兑满返回 0', () => {
    const reward = makeReward({ perChildLimit: 3 })
    expect(perChildRemaining(reward, [], 'c1')).toBe(3)
    expect(
      perChildRemaining(reward, [makeRecord({ id: 'r1' }), makeRecord({ id: 'r2', date: '2026-06-14' })], 'c1')
    ).toBe(1)
    expect(
      perChildRemaining(
        reward,
        [
          makeRecord({ id: 'r1' }),
          makeRecord({ id: 'r2', date: '2026-06-14' }),
          makeRecord({ id: 'r3' })
        ],
        'c1'
      )
    ).toBe(0)
  })
})

describe('redeemFrequencyBlock', () => {
  it('两类上限均未命中时返回 null', () => {
    const reward = makeReward({ dailyLimit: 2, perChildLimit: 3 })
    expect(redeemFrequencyBlock(reward, [], TODAY, 'c1', makeSettings())).toBeNull()
  })

  it('本人当日兑满时优先返回 daily 拦截，其他孩子记录不占用', () => {
    const reward = makeReward({ dailyLimit: 1, perChildLimit: 1 })
    const block = redeemFrequencyBlock(
      reward,
      [makeRecord({ id: 'r1' })],
      TODAY,
      'c1',
      makeSettings()
    )
    expect(block?.reason).toBe('daily')
    // c2 的记录不应拦截 c1
    const otherBlock = redeemFrequencyBlock(
      reward,
      [makeRecord({ id: 'r2', childId: 'c2' })],
      TODAY,
      'c1',
      makeSettings()
    )
    expect(otherBlock).toBeNull()
  })

  it('每日未满但单人累计兑满时返回 perChild 拦截', () => {
    const reward = makeReward({ dailyLimit: 5, perChildLimit: 1 })
    const block = redeemFrequencyBlock(
      reward,
      [makeRecord({ id: 'r1' })],
      TODAY,
      'c1',
      makeSettings()
    )
    expect(block?.reason).toBe('perChild')
  })

  it('工作日专属上限在工作日兑满时拦截，节假日专属在休息日兑满时拦截', () => {
    const weekdayReward = makeReward({ weekdayDailyLimit: 1 })
    expect(
      redeemFrequencyBlock(weekdayReward, [makeRecord({ id: 'r1' })], TODAY, 'c1', makeSettings())
        ?.reason
    ).toBe('daily')
    const restReward = makeReward({ restDailyLimit: 2 })
    expect(
      redeemFrequencyBlock(
        restReward,
        [makeRecord({ id: 'r1', date: REST }), makeRecord({ id: 'r2', date: REST })],
        REST,
        'c1',
        makeSettings()
      )?.reason
    ).toBe('daily')
  })

  it('撤销兑换移除记录后额度自动释放', () => {
    const reward = makeReward({ dailyLimit: 1, perChildLimit: 1 })
    const records = [makeRecord({ id: 'r1' })]
    expect(
      redeemFrequencyBlock(reward, records, TODAY, 'c1', makeSettings())?.reason
    ).toBe('daily')
    const restored = records.filter((r) => r.id !== 'r1')
    expect(redeemFrequencyBlock(reward, restored, TODAY, 'c1', makeSettings())).toBeNull()
  })
})
