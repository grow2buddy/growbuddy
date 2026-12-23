import { describe, expect, it } from 'vitest'
import type { BadgeAward, Redemption, Reward, Timer } from '../types'
import {
  applyRedemptionOp,
  redemptionBlockReason,
  type RedemptionContext
} from './applyRedemptionOp'

const TODAY = '2026-06-15' // 周一
const REST = '2026-06-14' // 周日
const NOW = '2026-06-15T20:00:00+08:00'

function makeReward(overrides: Partial<Reward> = {}): Reward {
  return {
    id: 'reward_1',
    name: '看动画片',
    emoji: '📺',
    type: 'screen',
    cost: 3,
    device: '电视',
    minutes: 20,
    ...overrides
  }
}

function makeAward(medals: number, childId = 'c1'): BadgeAward {
  return { id: `a_${childId}_${medals}`, childId, ruleId: 'r1', date: TODAY, at: NOW, medals }
}

function makeCtx(overrides: Partial<RedemptionContext> = {}): RedemptionContext {
  return {
    children: [{ id: 'c1' }, { id: 'c2' }],
    rewards: [makeReward()],
    redemptions: [],
    awards: [makeAward(5)],
    medalAdjustments: [],
    timers: [],
    settings: {
      redeem: { enabled: false, weekdayStart: '16:30', weekdayEnd: '21:30' },
      display: { holidays: [] }
    },
    ...overrides
  }
}

function makeTimer(overrides: Partial<Timer> = {}): Timer {
  return {
    id: 't1',
    childId: 'c1',
    title: '看动画片',
    emoji: '📺',
    minutes: 20,
    startedAt: NOW,
    endsAt: NOW,
    status: 'running',
    source: 'reward',
    createdBy: 'parent',
    action: 'none',
    device: '电视',
    ...overrides
  }
}

function payload(overrides: Partial<Redemption> = {}): Partial<Redemption> {
  return {
    id: 'redeem_1',
    childId: 'c1',
    rewardId: 'reward_1',
    reward: '随便写的名字',
    cost: 1,
    date: TODAY,
    at: NOW,
    type: 'screen',
    ...overrides
  }
}

describe('applyRedemptionOp', () => {
  it('按奖励库生成记录并扣减库存，屏幕时间立即开始计时', () => {
    const ctx = makeCtx({
      rewards: [makeReward({ stock: 2 })],
      awards: [makeAward(9)]
    })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result.ok).toBe(true)
    if (!result.ok || result.duplicate) throw new Error('应当成功')
    expect(result.applied.record.reward).toBe('看动画片')
    // 客户端传来的 1 枚不作数，以奖励库的 3 枚为准
    expect(result.applied.record.cost).toBe(3)
    expect(result.applied.record.used).toBe(true)
    expect(result.applied.startTimer).toBe(true)
    expect(result.applied.redemptions).toHaveLength(1)
    expect(result.applied.rewards[0].stock).toBe(1)
  })

  it('实物奖励不创建计时器', () => {
    const ctx = makeCtx({ rewards: [makeReward({ type: 'item', device: undefined, minutes: undefined })] })
    const result = applyRedemptionOp(ctx, payload({ type: 'item' }), { today: TODAY, nowISO: NOW })
    expect(result.ok).toBe(true)
    if (!result.ok || result.duplicate) throw new Error('应当成功')
    expect(result.applied.startTimer).toBe(false)
    expect(result.applied.record.type).toBe('item')
  })

  it('同一 id 重复推送只落一条', () => {
    const first = applyRedemptionOp(makeCtx(), payload(), { today: TODAY, nowISO: NOW })
    if (!first.ok || first.duplicate) throw new Error('首次应当成功')
    const ctx = makeCtx({ redemptions: first.applied.redemptions, rewards: first.applied.rewards })
    const second = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(second).toEqual({ ok: true, duplicate: true })
  })

  it('勋章不够时拒绝，并说明还差多少', () => {
    const ctx = makeCtx({ awards: [makeAward(1)] })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '还差 2 枚勋章' })
  })

  it('内置游戏和养成物不在手机端兑换', () => {
    const ctx = makeCtx({ rewards: [makeReward({ type: 'game', device: undefined })] })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '这类奖励请到电脑上兑换' })
  })

  it('已下架的奖励拒绝兑换', () => {
    const ctx = makeCtx({ rewards: [makeReward({ archived: true })] })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '这个奖励已经下架啦' })
  })

  it('库存兑完后拒绝', () => {
    const ctx = makeCtx({ rewards: [makeReward({ stock: 0 })] })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '这个奖励已经兑完啦' })
  })

  it('同一设备还在计时时拒绝再次兑换', () => {
    const ctx = makeCtx({ timers: [makeTimer()] })
    const result = applyRedemptionOp(ctx, payload(), { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '电视还在计时中，先结束这次再兑换吧' })
  })

  it('兑换时段限制只在工作日生效', () => {
    const settings = {
      redeem: { enabled: true, weekdayStart: '16:30', weekdayEnd: '21:30' },
      display: { holidays: [] }
    }
    const early = new Date(2026, 5, 15, 10, 0)
    expect(redemptionBlockReason(makeCtx({ settings }), makeReward(), 'c1', TODAY, early)).toBe(
      '工作日 16:30 后才能兑换哦'
    )
    const weekend = new Date(2026, 5, 14, 10, 0)
    expect(redemptionBlockReason(makeCtx({ settings }), makeReward(), 'c1', REST, weekend)).toBeNull()
  })

  it('每人每日上限按孩子分别统计', () => {
    const ctx = makeCtx({
      rewards: [makeReward({ dailyLimit: 1, device: '平板', minutes: 10 })],
      awards: [makeAward(9), makeAward(9, 'c2')],
      redemptions: [
        {
          id: 'old',
          childId: 'c1',
          reward: '看动画片',
          cost: 3,
          date: TODAY,
          at: NOW,
          rewardId: 'reward_1',
          type: 'screen',
          used: true
        }
      ]
    })
    expect(redemptionBlockReason(ctx, ctx.rewards[0], 'c1', TODAY)).toContain('已兑满')
    expect(redemptionBlockReason(ctx, ctx.rewards[0], 'c2', TODAY)).toBeNull()
  })

  it('仅节假日奖励在工作日拒绝', () => {
    const ctx = makeCtx({ rewards: [makeReward({ allowedDays: 'rest' })] })
    expect(redemptionBlockReason(ctx, ctx.rewards[0], 'c1', TODAY)).toBe('「看动画片」仅节假日可兑换')
    expect(redemptionBlockReason(ctx, ctx.rewards[0], 'c1', REST)).toBeNull()
  })

  it('纯星能奖励（cost=0）不被勋章价格拦截，记录带星能快照', () => {
    const ctx = makeCtx({
      rewards: [makeReward({ type: 'item', cost: 0, starCost: 2, device: undefined, minutes: undefined })],
      awards: []
    })
    const result = applyRedemptionOp(ctx, payload({ type: 'item', cost: 0 }), { today: TODAY, nowISO: NOW })
    expect(result.ok).toBe(true)
    if (!result.ok || result.duplicate) throw new Error('应当成功')
    expect(result.applied.record.cost).toBe(0)
    expect(result.applied.record.starCost).toBe(2)
  })
})
