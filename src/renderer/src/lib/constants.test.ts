import { describe, expect, it } from 'vitest'
import {
  REWARD_CATEGORIES,
  REWARD_CATEGORY_ORDER,
  rewardCategoryOf
} from './constants'

describe('rewardCategoryOf', () => {
  it('将 1-3 枚归为 small（小确幸）', () => {
    expect(rewardCategoryOf(1)).toBe('small')
    expect(rewardCategoryOf(2)).toBe('small')
    expect(rewardCategoryOf(3)).toBe('small')
  })

  it('将 4-8 枚归为 medium（小惊喜）', () => {
    expect(rewardCategoryOf(4)).toBe('medium')
    expect(rewardCategoryOf(5)).toBe('medium')
    expect(rewardCategoryOf(8)).toBe('medium')
  })

  it('将 9 枚及以上归为 large（大心愿）', () => {
    expect(rewardCategoryOf(9)).toBe('large')
    expect(rewardCategoryOf(15)).toBe('large')
    expect(rewardCategoryOf(99)).toBe('large')
  })

  it('边界值：3 属于 small，4 属于 medium，8 属于 medium，9 属于 large', () => {
    expect(rewardCategoryOf(3)).toBe('small')
    expect(rewardCategoryOf(4)).toBe('medium')
    expect(rewardCategoryOf(8)).toBe('medium')
    expect(rewardCategoryOf(9)).toBe('large')
  })

  it('对非法或过小输入兜底为 small', () => {
    expect(rewardCategoryOf(0)).toBe('small')
    expect(rewardCategoryOf(-5)).toBe('small')
    // @ts-expect-error 测试非数字输入
    expect(rewardCategoryOf('abc')).toBe('small')
    // @ts-expect-error 测试 undefined 输入
    expect(rewardCategoryOf(undefined)).toBe('small')
  })

  it('对小数四舍五入后归类', () => {
    expect(rewardCategoryOf(3.4)).toBe('small')
    expect(rewardCategoryOf(3.6)).toBe('medium')
    expect(rewardCategoryOf(8.5)).toBe('large')
  })
})

describe('REWARD_CATEGORIES 配置', () => {
  it('包含 small / medium / large 三档', () => {
    expect(REWARD_CATEGORY_ORDER).toEqual(['small', 'medium', 'large'])
  })

  it('各档区间不重叠且连续', () => {
    const small = REWARD_CATEGORIES.small
    const medium = REWARD_CATEGORIES.medium
    const large = REWARD_CATEGORIES.large
    expect(small.max + 1).toBe(medium.min)
    expect(medium.max + 1).toBe(large.min)
  })

  it('各档都有标签、图标与颜色', () => {
    for (const key of REWARD_CATEGORY_ORDER) {
      const cat = REWARD_CATEGORIES[key]
      expect(cat.label).toBeTruthy()
      expect(cat.emoji).toBeTruthy()
      expect(cat.color).toBeTruthy()
    }
  })

  it('large 的上限为 Infinity', () => {
    expect(REWARD_CATEGORIES.large.max).toBe(Infinity)
  })
})
