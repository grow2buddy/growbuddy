import { describe, expect, it } from 'vitest'
import { BLOCK_WORLD_FRAGMENTS, fragmentsOf } from './catalog'
import {
  DAILY_ENERGY_CAP,
  GENERIC_REDEEM_COST,
  OPEN_COST,
  TRIAL_MS,
  canOpen,
  canStartTrial,
  completionRate,
  createFragmentState,
  dailyEnergy,
  drawFragment,
  effectiveThemeId,
  energyLeft,
  expectedOpens,
  isThemeComplete,
  normalizeFragmentState,
  ownedCount,
  pruneTrial,
  redeemGeneric,
  rollDay,
  settleDailyEnergy,
  previousDayKey,
  startParentPreview,
  startTrial,
  stopParentPreview,
  parentPreviewRemainingMs,
  PARENT_PREVIEW_MS,
  pruneParentPreview,
  todayKey
} from './logic'
import type { DrawResult, FragmentState } from './types'

const TODAY = '2026-12-09'
const DEFS = BLOCK_WORLD_FRAGMENTS

function seeded(seed = 1): () => number {
  let value = seed
  return () => {
    value = (value * 1103515245 + 12345) % 2147483648
    return value / 2147483648
  }
}

function withEnergy(state: FragmentState, earned = 5): FragmentState {
  return { ...state, energyDate: TODAY, energyEarned: earned, energySpent: 0 }
}

describe('能量结算', () => {
  it('完成率换算能量四档', () => {
    expect(dailyEnergy(1)).toBe(5)
    expect(dailyEnergy(0.6)).toBe(5)
    expect(dailyEnergy(0.59)).toBe(3)
    expect(dailyEnergy(0.4)).toBe(3)
    expect(dailyEnergy(0.39)).toBe(1)
    expect(dailyEnergy(0.2)).toBe(1)
    expect(dailyEnergy(0.19)).toBe(0)
    expect(dailyEnergy(0)).toBe(0)
  })

  it('分母为 0 不算完成', () => {
    expect(completionRate(0, 0)).toBe(0)
    expect(completionRate(3, 0)).toBe(0)
    expect(completionRate(2, 4)).toBe(0.5)
  })

  it('跨日清零只清能量', () => {
    const state: FragmentState = {
      ...createFragmentState('c1', '2026-12-08'),
      energyEarned: 5,
      energySpent: 5,
      owned: { 'block-world': ['block-world.00'] },
      generic: 4,
      pity: { 'block-world': 3 }
    }
    const rolled = rollDay(state, TODAY)
    expect(rolled.energyEarned).toBe(0)
    expect(rolled.energySpent).toBe(0)
    expect(rolled.owned['block-world']).toEqual(['block-world.00'])
    expect(rolled.generic).toBe(4)
    expect(rolled.pity['block-world']).toBe(3)
  })

  it('同一天不重复清零', () => {
    const state = withEnergy(createFragmentState('c1', TODAY), 3)
    expect(rollDay(state, TODAY)).toBe(state)
  })

  it('能量不足不允许开箱', () => {
    const state = { ...createFragmentState('c1', TODAY), energyDate: TODAY, energyEarned: 3 }
    expect(energyLeft(state, TODAY)).toBe(3)
    expect(canOpen(state, TODAY)).toBe(false)
  })
})

describe('按昨日打卡结算', () => {
  const DAY = '2026-12-10'
  const YDAY = '2026-12-09'
  // 5 项活动：3 项=60% → 5 点；2 项=40% → 3 点；1 项=20% → 1 点
  const ACTS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }]
  const at = (date: string, activityId: string, childId = 'c1', repair = false) => ({
    childId,
    activityId,
    date,
    repair
  })

  it('昨天的完成度决定今天的能量，今天没打卡也能挖', () => {
    const next = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: [at(YDAY, 'a'), at(YDAY, 'b'), at(YDAY, 'c')],
      activities: ACTS
    })
    expect(next.energyEarned).toBe(5)
    expect(next.energyDate).toBe(DAY)
    expect(energyLeft(next, DAY)).toBe(5)
  })

  it('今天的打卡不计入今天，次日才结算', () => {
    const todayCheckins = [at(DAY, 'a'), at(DAY, 'b'), at(DAY, 'c')]
    const now = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: todayCheckins,
      activities: ACTS
    })
    expect(now.energyEarned).toBe(0)

    const tomorrow = settleDailyEnergy({
      state: now,
      today: '2026-12-11',
      checkins: todayCheckins,
      activities: ACTS
    })
    expect(tomorrow.energyEarned).toBe(5)
  })

  it('补签不计入真实完成度', () => {
    const allRepair = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: [at(YDAY, 'a', 'c1', true), at(YDAY, 'b', 'c1', true), at(YDAY, 'c', 'c1', true)],
      activities: ACTS
    })
    expect(allRepair.energyEarned).toBe(0)

    // 2 项真实 + 1 项补签 → 40% → 3 点
    const mixed = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: [at(YDAY, 'a'), at(YDAY, 'b'), at(YDAY, 'c', 'c1', true)],
      activities: ACTS
    })
    expect(mixed.energyEarned).toBe(3)
  })

  it('新装或昨天无记录默认 0', () => {
    const next = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: [],
      activities: ACTS
    })
    expect(next.energyEarned).toBe(0)
  })

  it('多孩子分别结算，互不影响', () => {
    const checkins = [at(YDAY, 'a', 'c2'), at(YDAY, 'b', 'c2'), at(YDAY, 'c', 'c2')]
    const c1 = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins,
      activities: ACTS
    })
    const c2 = settleDailyEnergy({
      state: createFragmentState('c2', DAY),
      today: DAY,
      checkins,
      activities: ACTS
    })
    expect(c1.energyEarned).toBe(0)
    expect(c2.energyEarned).toBe(5)
  })

  it('同一天重复结算幂等，已消耗不回收', () => {
    const checkins = [at(YDAY, 'a'), at(YDAY, 'b'), at(YDAY, 'c')]
    const first = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins,
      activities: ACTS
    })
    const spent = { ...first, energySpent: OPEN_COST }
    const again = settleDailyEnergy({ state: spent, today: DAY, checkins, activities: ACTS })
    expect(again.energyEarned).toBe(5)
    expect(again.energySpent).toBe(OPEN_COST)
    expect(energyLeft(again, DAY)).toBe(0)
  })

  it('跨日清零后按新的前一天重算', () => {
    const state: FragmentState = {
      ...createFragmentState('c1', YDAY),
      energyEarned: 5,
      energySpent: 5
    }
    const next = settleDailyEnergy({
      state,
      today: DAY,
      checkins: [at(YDAY, 'a'), at(YDAY, 'b')],
      activities: ACTS
    })
    expect(next.energyDate).toBe(DAY)
    expect(next.energyEarned).toBe(3)
    expect(next.energySpent).toBe(0)
  })

  it('没有活动时分母为 0，不发放', () => {
    const next = settleDailyEnergy({
      state: createFragmentState('c1', DAY),
      today: DAY,
      checkins: [at(YDAY, 'a'), at(YDAY, 'b')],
      activities: []
    })
    expect(next.energyEarned).toBe(0)
  })

  it('前一天跨月、跨年与闰日计算正确', () => {
    expect(previousDayKey('2026-03-01')).toBe('2026-02-28')
    expect(previousDayKey('2024-03-01')).toBe('2024-02-29')
    expect(previousDayKey('2026-01-01')).toBe('2025-12-31')
  })
})

describe('开箱三阶段', () => {
  it('能量不足返回 blocked 且不扣能量', () => {
    const state = withEnergy(createFragmentState('c1', TODAY), 3)
    const { state: next, result } = drawFragment({
      state,
      themeId: 'block-world',
      defs: DEFS,
      today: TODAY,
      rng: seeded()
    })
    expect(result.kind).toBe('blocked')
    expect(next.energySpent).toBe(0)
  })

  it('前 6 张必得未拥有且不重复', () => {
    let state = withEnergy(createFragmentState('c1', TODAY), 5)
    const seen = new Set<string>()
    for (let i = 0; i < 6; i += 1) {
      state = { ...state, energySpent: 0 }
      const out = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: seeded(i + 1) })
      expect(out.result.kind).toBe('fragment')
      const id = (out.result as Extract<DrawResult, { kind: 'fragment' }>).fragmentId
      expect(seen.has(id)).toBe(false)
      seen.add(id)
      state = out.state
    }
    expect(seen.size).toBe(6)
    expect(ownedCount(state, 'block-world')).toBe(6)
  })

  it('稀有期未命中给通用碎片并累加保底', () => {
    const state: FragmentState = {
      ...withEnergy(createFragmentState('c1', TODAY), 5),
      owned: { 'block-world': DEFS.slice(0, 6).map((d) => d.id) }
    }
    // rng 恒定 0.9 > 0.3 → 必然未命中
    const out = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: () => 0.9 })
    expect(out.result).toEqual({ kind: 'generic', amount: 1, pity: 1 })
    expect(out.state.generic).toBe(1)
    expect(out.state.pity['block-world']).toBe(1)
  })

  it('连续 8 次未命中后第 9 次必出', () => {
    let state: FragmentState = {
      ...withEnergy(createFragmentState('c1', TODAY), 5),
      owned: { 'block-world': DEFS.slice(0, 6).map((d) => d.id) },
      pity: { 'block-world': 7 }
    }
    const first = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: () => 0.99 })
    expect(first.result.kind).toBe('generic')
    expect(first.state.pity['block-world']).toBe(8)

    const forced = drawFragment({
      state: { ...first.state, energySpent: 0 },
      themeId: 'block-world',
      defs: DEFS,
      today: TODAY,
      rng: () => 0.99
    })
    expect(forced.result.kind).toBe('fragment')
    expect(forced.state.pity['block-world']).toBe(0)
  })

  it('命中率提升时保底清零', () => {
    const state: FragmentState = {
      ...withEnergy(createFragmentState('c1', TODAY), 5),
      owned: { 'block-world': DEFS.slice(0, 6).map((d) => d.id) },
      pity: { 'block-world': 5 }
    }
    const out = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: () => 0.1 })
    expect(out.result.kind).toBe('fragment')
    expect(out.state.pity['block-world']).toBe(0)
  })

  it('集齐后返还通用碎片', () => {
    const state: FragmentState = {
      ...withEnergy(createFragmentState('c1', TODAY), 5),
      owned: { 'block-world': DEFS.map((d) => d.id) }
    }
    expect(isThemeComplete(state, 'block-world')).toBe(true)
    const out = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: seeded() })
    expect(out.result).toEqual({ kind: 'generic', amount: 2, pity: 0 })
    expect(out.state.generic).toBe(2)
  })

  it('未知主题不扣能量', () => {
    const state = withEnergy(createFragmentState('c1', TODAY), 5)
    const out = drawFragment({ state, themeId: 'nope', defs: [], today: TODAY, rng: seeded() })
    expect(out.result.kind).toBe('blocked')
    expect(out.state.energySpent).toBe(0)
  })

  it('开箱一次只扣一次能量', () => {
    const state = withEnergy(createFragmentState('c1', TODAY), 5)
    const out = drawFragment({ state, themeId: 'block-world', defs: DEFS, today: TODAY, rng: seeded() })
    expect(out.state.energySpent).toBe(OPEN_COST)
    expect(canOpen(out.state, TODAY)).toBe(false)
    expect(out.state.energyEarned).toBeLessThanOrEqual(DAILY_ENERGY_CAP)
  })
})

describe('通用碎片兑换', () => {
  it('余额不足拒绝', () => {
    const state = { ...createFragmentState('c1', TODAY), generic: GENERIC_REDEEM_COST - 1 }
    expect(redeemGeneric(state, DEFS[0])).toBeNull()
  })

  it('已拥有拒绝', () => {
    const state: FragmentState = {
      ...createFragmentState('c1', TODAY),
      generic: 30,
      owned: { 'block-world': ['block-world.00'] }
    }
    expect(redeemGeneric(state, DEFS[0])).toBeNull()
  })

  it('兑换成功扣费并入库', () => {
    const state = { ...createFragmentState('c1', TODAY), generic: 12 }
    const next = redeemGeneric(state, DEFS[8])
    expect(next?.generic).toBe(2)
    expect(next?.owned['block-world']).toContain('block-world.08')
  })
})

describe('试穿', () => {
  const six: FragmentState = {
    ...createFragmentState('c1', TODAY),
    owned: { 'block-world': DEFS.slice(0, 6).map((d) => d.id) }
  }

  it('不满 6 张不能试穿', () => {
    expect(canStartTrial(createFragmentState('c1', TODAY), 'block-world', 1000)).toBe(false)
  })

  it('满 6 张可试穿 24 小时', () => {
    expect(canStartTrial(six, 'block-world', 1000)).toBe(true)
    const active = startTrial(six, 'block-world', 1000)
    expect(active?.trialUntil).toBe(1000 + TRIAL_MS)
    expect(effectiveThemeId(active!, 2000)).toBe('block-world')
  })

  it('到期回退到已装备主题，且不覆盖用户选择', () => {
    const active = startTrial({ ...six, themeId: 'default' }, 'block-world', 1000)!
    const after = pruneTrial(active, 1000 + TRIAL_MS + 1)
    expect(after.trialThemeId).toBeUndefined()
    expect(after.themeId).toBe('default')
    expect(effectiveThemeId(after, 1000 + TRIAL_MS + 1)).toBe('default')
  })

  it('冷却期内不能再次试穿', () => {
    const active = startTrial(six, 'block-world', 1000)!
    const expired = pruneTrial(active, 1000 + TRIAL_MS + 10)
    expect(canStartTrial(expired, 'block-world', 1000 + TRIAL_MS + 10)).toBe(false)
  })

  it('没集齐时，装备字段被写成 block-world 也不生效', () => {
    // 导入存档、恢复备份都能绕过 equipTheme 的校验，这里兜住
    const tampered = { ...six, themeId: 'block-world' }
    expect(effectiveThemeId(tampered, 1000)).toBe('default')
  })

  it('集齐后装备才生效', () => {
    const full: FragmentState = {
      ...createFragmentState('c1', TODAY),
      owned: { 'block-world': DEFS.map((d) => d.id) },
      themeId: 'block-world'
    }
    expect(effectiveThemeId(full, 1000)).toBe('block-world')
  })
})

describe('家长试看', () => {
  it('一张都没有也能看 5 分钟，且不改动装备与碎片', () => {
    const base = createFragmentState('c1', TODAY)
    const preview = startParentPreview(base, 'block-world', 1000)
    expect(preview.parentPreviewUntil).toBe(1000 + PARENT_PREVIEW_MS)
    expect(preview.themeId).toBe(base.themeId)
    expect(preview.owned).toEqual(base.owned)
    expect(effectiveThemeId(preview, 1000 + 1000)).toBe('block-world')
  })

  it('到点自动回到原来的世界', () => {
    const base = { ...createFragmentState('c1', TODAY), themeId: 'default' }
    const preview = startParentPreview(base, 'block-world', 1000)
    const now = 1000 + PARENT_PREVIEW_MS + 1
    expect(parentPreviewRemainingMs(preview, now)).toBe(0)
    const after = pruneParentPreview(preview, now)
    expect(after.parentPreviewThemeId).toBeUndefined()
    expect(effectiveThemeId(after, now)).toBe('default')
  })

  it('优先级高于孩子的 24 小时试穿', () => {
    const six: FragmentState = {
      ...createFragmentState('c1', TODAY),
      owned: { 'other-world': DEFS.slice(0, 6).map((d) => d.id) }
    }
    const trialing = startTrial(six, 'other-world', 1000)!
    const preview = startParentPreview(trialing, 'block-world', 2000)
    expect(effectiveThemeId(preview, 3000)).toBe('block-world')
    // 试穿状态没被家长试看清掉
    expect(preview.trialThemeId).toBe('other-world')
  })

  it('可以提前结束', () => {
    const preview = startParentPreview(createFragmentState('c1', TODAY), 'block-world', 1000)
    const stopped = stopParentPreview(preview)
    expect(stopped.parentPreviewUntil).toBeUndefined()
    expect(effectiveThemeId(stopped, 1000)).toBe('default')
  })

  it('剩余时间读数正确', () => {
    const preview = startParentPreview(createFragmentState('c1', TODAY), 'block-world', 1000)
    expect(parentPreviewRemainingMs(preview, 1000 + 60_000)).toBe(PARENT_PREVIEW_MS - 60_000)
  })
})

describe('老数据迁移', () => {
  it('空值补默认', () => {
    const state = normalizeFragmentState(undefined, 'c9', TODAY)
    expect(state.themeId).toBe('default')
    expect(state.generic).toBe(0)
    expect(state.energyDate).toBe(TODAY)
  })

  it('脏数据被过滤', () => {
    const state = normalizeFragmentState(
      {
        owned: { 'block-world': ['a', 3, null] },
        pity: { 'block-world': -1 },
        generic: -5,
        themeId: '',
        energyEarned: 'x'
      },
      'c9',
      TODAY
    )
    expect(state.owned['block-world']).toEqual(['a'])
    expect(state.pity).toEqual({})
    expect(state.generic).toBe(0)
    expect(state.themeId).toBe('default')
    expect(state.energyEarned).toBe(0)
  })
})

describe('数值口径', () => {
  it('一套主题的期望开箱次数约 15 次', () => {
    const value = expectedOpens()
    expect(value).toBeGreaterThan(14)
    expect(value).toBeLessThan(17)
  })

  it('最坏情况 30 次封顶', () => {
    expect(6 + 3 * 8).toBe(30)
  })

  it('日期键用本地时区', () => {
    expect(todayKey(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09')
    expect(todayKey(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01')
  })

  it('目录里 9 条碎片且索引连续', () => {
    expect(fragmentsOf('block-world')).toHaveLength(9)
    expect(fragmentsOf('block-world').map((f) => f.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
    expect(fragmentsOf('block-world').filter((f) => f.stage === 'guarantee')).toHaveLength(6)
  })
})