import { describe, expect, it } from 'vitest'
import type { BadgeAward, MedalAdjustment, Redemption } from '../types'
import { applyMedalAdjustOp, medalAdjustBlockReason } from './applyMedalAdjustOp'

const CHILD = 'child_1'
const NOW = '2026-12-14T06:00:00.000Z'

function ctx(overrides: {
  awards?: BadgeAward[]
  adjustments?: MedalAdjustment[]
  redemptions?: Redemption[]
} = {}) {
  return {
    children: [{ id: CHILD }, { id: 'child_2' }],
    awards:
      overrides.awards ??
      ([
        { id: 'a1', childId: CHILD, ruleId: 'rule_1', date: '2026-12-13', at: NOW, medals: 5 }
      ] as BadgeAward[]),
    medalAdjustments: overrides.adjustments ?? [],
    redemptions: overrides.redemptions ?? []
  }
}

function payload(overrides: Partial<MedalAdjustment> = {}): Partial<MedalAdjustment> {
  return {
    id: 'adjust_1',
    childId: CHILD,
    amount: 2,
    reason: ' 主动帮奶奶拎菜 ',
    at: '2026-12-14T05:59:00.000Z',
    by: 'parent',
    ...overrides
  }
}

describe('applyMedalAdjustOp', () => {
  it('奖励勋章：原因去空格，操作人固定为家长', () => {
    const result = applyMedalAdjustOp(ctx(), payload(), { nowISO: NOW })
    expect(result.ok).toBe(true)
    if (!result.ok || result.duplicate) throw new Error('应当落库')
    expect(result.record).toEqual({
      id: 'adjust_1',
      childId: CHILD,
      amount: 2,
      reason: '主动帮奶奶拎菜',
      at: '2026-12-14T05:59:00.000Z',
      by: 'parent'
    })
    expect(result.balance).toBe(7)
  })

  it('同一编号只落一条', () => {
    const existing = { id: 'adjust_1', childId: CHILD, amount: 2, reason: '奖励', at: NOW, by: 'parent' } as MedalAdjustment
    const result = applyMedalAdjustOp(ctx({ adjustments: [existing] }), payload(), { nowISO: NOW })
    expect(result).toEqual({ ok: true, duplicate: true })
  })

  it('扣减不能超过当前余额', () => {
    const result = applyMedalAdjustOp(ctx(), payload({ amount: -6 }), { nowISO: NOW })
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('应当被拒绝')
    expect(result.error).toBe('现在只有 5 枚勋章，最多扣减 5 枚')
  })

  it('余额为 0 时不能再扣', () => {
    const result = applyMedalAdjustOp(ctx({ awards: [] }), payload({ amount: -1 }), { nowISO: NOW })
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('应当被拒绝')
    expect(result.error).toBe('孩子现在没有可扣的勋章')
  })

  it('扣减要算上已兑换的花费', () => {
    const redemptions = [{ id: 'r1', childId: CHILD, reward: '糖果', cost: 4, date: '2026-12-13', at: NOW }] as Redemption[]
    const result = applyMedalAdjustOp(ctx({ redemptions }), payload({ amount: -2 }), { nowISO: NOW })
    expect(result.ok).toBe(false)
    if (result.ok) throw new Error('应当被拒绝')
    expect(result.error).toBe('现在只有 1 枚勋章，最多扣减 1 枚')
  })

  it('数量为 0、超上限、缺原因都被拒', () => {
    expect(applyMedalAdjustOp(ctx(), payload({ amount: 0 }), { nowISO: NOW })).toMatchObject({
      ok: false,
      error: '调整数量不能为 0 枚'
    })
    expect(applyMedalAdjustOp(ctx(), payload({ amount: 100 }), { nowISO: NOW })).toMatchObject({
      ok: false,
      error: '一次最多调整 99 枚'
    })
    expect(applyMedalAdjustOp(ctx(), payload({ reason: '   ' }), { nowISO: NOW })).toMatchObject({
      ok: false,
      error: '请填写调整原因'
    })
  })

  it('孩子不存在或编号缺失直接报错', () => {
    expect(applyMedalAdjustOp(ctx(), payload({ childId: 'ghost' }), { nowISO: NOW })).toMatchObject({
      ok: false,
      error: '找不到对应的孩子'
    })
    expect(applyMedalAdjustOp(ctx(), payload({ id: '' }), { nowISO: NOW })).toMatchObject({
      ok: false,
      error: '调整记录缺少编号'
    })
  })

  it('时间不合法时用电脑端时间，原因超长截断', () => {
    const longReason = '很'.repeat(60)
    const result = applyMedalAdjustOp(ctx(), payload({ at: 'not-a-date', reason: longReason }), {
      nowISO: NOW
    })
    if (!result.ok || result.duplicate) throw new Error('应当落库')
    expect(result.record.at).toBe(NOW)
    expect(result.record.reason).toHaveLength(40)
  })

  it('预检函数与落库共用同一套规则', () => {
    const context = ctx()
    expect(medalAdjustBlockReason(context, { childId: CHILD, amount: 3, reason: '读书' })).toBeNull()
    expect(medalAdjustBlockReason(context, { childId: CHILD, amount: -9, reason: '读书' })).toBe(
      '现在只有 5 枚勋章，最多扣减 5 枚'
    )
  })
})
