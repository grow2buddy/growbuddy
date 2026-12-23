import { describe, expect, it } from 'vitest'
import { BLOCK_WORLD_FRAGMENTS, fragmentsOf } from './catalog'
import {
  completionRate,
  createFragmentState,
  effectiveThemeId,
  isThemeComplete,
  normalizeFragmentState,
  ownedCount,
  startParentPreview,
  stopParentPreview,
  parentPreviewRemainingMs,
  PARENT_PREVIEW_MS,
  pruneParentPreview,
  pruneTrial,
  THEME_WHOLE_COST,
  unlockWholeTheme,
  todayKey
} from './logic'
import { DEFAULT_THEME_ID } from '../theme/registry'
import type { FragmentState } from './types'

const TODAY = '2026-12-09'
const DEFS = BLOCK_WORLD_FRAGMENTS

describe('完成率', () => {
  it('分母为 0 不算完成', () => {
    expect(completionRate(0, 0)).toBe(0)
    expect(completionRate(3, 0)).toBe(0)
    expect(completionRate(2, 4)).toBe(0.5)
  })
})

describe('免费主题可用性', () => {
  it('default 免费：无碎片状态也直接生效', () => {
    const state: FragmentState = { ...createFragmentState('c1', TODAY), themeId: 'default' }
    expect(effectiveThemeId(state, 1000)).toBe('default')
  })

  it('已移除的小芽伙伴主题按未知主题处理，回退默认主题', () => {
    const state: FragmentState = { ...createFragmentState('c1', TODAY), themeId: 'buddy-sprout' }
    expect(effectiveThemeId(state, 1000)).toBe(DEFAULT_THEME_ID)
  })

  it('从收集主题切回免费主题，不依赖碎片集齐', () => {
    const state: FragmentState = {
      ...createFragmentState('c1', TODAY),
      owned: { 'block-world': [] },
      themeId: 'default'
    }
    expect(effectiveThemeId(state, 1000)).toBe('default')
  })

  it('收集主题未集齐仍回退到默认主题', () => {
    const state: FragmentState = { ...createFragmentState('c1', TODAY), themeId: 'block-world' }
    expect(effectiveThemeId(state, 1000)).toBe(DEFAULT_THEME_ID)
  })

  it('没集齐时，装备字段被写成收集主题也不生效', () => {
    // 导入存档、恢复备份都能绕过 equipTheme 的校验，这里兜住
    const tampered: FragmentState = {
      ...createFragmentState('c1', TODAY),
      owned: { 'block-world': DEFS.slice(0, 6).map((d) => d.id) },
      themeId: 'block-world'
    }
    expect(effectiveThemeId(tampered, 1000)).toBe(DEFAULT_THEME_ID)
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

  it('可以提前结束', () => {
    const preview = startParentPreview(createFragmentState('c1', TODAY), 'block-world', 1000)
    const stopped = stopParentPreview(preview)
    expect(stopped.parentPreviewUntil).toBeUndefined()
    expect(effectiveThemeId(stopped, 1000)).toBe(DEFAULT_THEME_ID)
  })

  it('剩余时间读数正确', () => {
    const preview = startParentPreview(createFragmentState('c1', TODAY), 'block-world', 1000)
    expect(parentPreviewRemainingMs(preview, 1000 + 60_000)).toBe(PARENT_PREVIEW_MS - 60_000)
  })

  it('清理过期试穿只置空 trial 字段，不动装备', () => {
    const active: FragmentState = {
      ...createFragmentState('c1', TODAY),
      themeId: 'default',
      trialThemeId: 'block-world',
      trialUntil: 1000
    }
    const after = pruneTrial(active, 2000)
    expect(after.trialThemeId).toBeUndefined()
    expect(after.themeId).toBe('default')
  })
})

describe('老数据迁移', () => {
  it('空值补默认，旧货币清零', () => {
    const state = normalizeFragmentState(undefined, 'c9', TODAY)
    expect(state.themeId).toBe(DEFAULT_THEME_ID)
    expect(state.generic).toBe(0)
    expect(state.energyEarned).toBe(0)
    expect(state.energyDate).toBe(TODAY)
  })

  it('脏数据被过滤，旧能量/通用碎片不再回填', () => {
    const state = normalizeFragmentState(
      {
        owned: { 'block-world': ['a', 3, null] },
        pity: { 'block-world': -1 },
        generic: -5,
        themeId: '',
        energyEarned: 'x',
        energySpent: 9,
        energyDate: '2026-01-01'
      },
      'c9',
      TODAY
    )
    expect(state.owned['block-world']).toEqual(['a'])
    expect(state.pity).toEqual({})
    expect(state.generic).toBe(0)
    expect(state.themeId).toBe(DEFAULT_THEME_ID)
    expect(state.energyEarned).toBe(0)
    expect(state.energySpent).toBe(0)
    expect(state.energyDate).toBe(TODAY)
  })

  it('旧存档带非零能量 / 通用碎片时，归一化后全部清零不再生成', () => {
    const state = normalizeFragmentState(
      {
        owned: { 'block-world': ['a'] },
        pity: { 'block-world': 3 },
        generic: 12,
        energyEarned: 5,
        energySpent: 2
      },
      'c9',
      TODAY
    )
    expect(state.generic).toBe(0)
    expect(state.energyEarned).toBe(0)
    expect(state.energySpent).toBe(0)
    expect(state.pity).toEqual({})
    // owned 与装备状态保留
    expect(state.owned['block-world']).toEqual(['a'])
  })
})

describe('数值口径', () => {
  it('日期键用本地时区', () => {
    expect(todayKey(new Date(2026, 11, 9, 23, 59))).toBe('2026-12-09')
    expect(todayKey(new Date(2026, 0, 1, 0, 1))).toBe('2026-01-01')
  })

  it('目录里 9 条碎片且索引连续', () => {
    expect(fragmentsOf('block-world')).toHaveLength(9)
    expect(fragmentsOf('block-world').map((f) => f.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8])
  })
})

describe('整套兑换主题', () => {
  it('整套解锁写入该主题全部碎片 id，已有部分保留', () => {
    const state = createFragmentState('c1', TODAY)
    const defs = fragmentsOf('block-world')
    const partial = { ...state, owned: { 'block-world': [defs[0].id] } }
    const next = unlockWholeTheme(partial, 'block-world', defs)
    expect(isThemeComplete(next, 'block-world', defs.length)).toBe(true)
    expect(next.owned['block-world']).toEqual(defs.map((d) => d.id))
  })

  it('已集齐时原样返回，幂等不重复写', () => {
    const state = createFragmentState('c1', TODAY)
    const defs = fragmentsOf('block-world')
    const first = unlockWholeTheme(state, 'block-world', defs)
    const second = unlockWholeTheme(first, 'block-world', defs)
    expect(second).toBe(first)
  })

  it('整套定价为 30 星能', () => {
    expect(THEME_WHOLE_COST).toBe(30)
  })

  it('ownedCount 去重计数', () => {
    const state: FragmentState = {
      ...createFragmentState('c1', TODAY),
      owned: { 'block-world': ['x', 'x', 'y'] }
    }
    expect(ownedCount(state, 'block-world')).toBe(2)
  })
})
