import { describe, expect, it } from 'vitest'
import { DEFAULT_REWARDS, REWARD_TEMPLATES } from './seed'
import { REWARD_CATEGORIES, REWARD_CATEGORY_ORDER, rewardCategoryOf } from './constants'

describe('DEFAULT_REWARDS 数据完整性', () => {
  it('包含三档分类的奖励', () => {
    const categories = new Set(DEFAULT_REWARDS.map((r) => r.category))
    for (const cat of REWARD_CATEGORY_ORDER) {
      expect(categories.has(cat)).toBe(true)
    }
  })

  it('每项都有必填字段', () => {
    for (const reward of DEFAULT_REWARDS) {
      expect(reward.id).toBeTruthy()
      expect(reward.name).toBeTruthy()
      expect(reward.emoji).toBeTruthy()
      expect(['item', 'screen']).toContain(reward.type)
      expect(reward.cost).toBeGreaterThanOrEqual(1)
    }
  })

  it('screen 类型奖励必须有 device 和 minutes', () => {
    for (const reward of DEFAULT_REWARDS) {
      if (reward.type === 'screen') {
        expect(reward.device).toBeTruthy()
        expect(reward.minutes).toBeGreaterThan(0)
      }
    }
  })

  it('大心愿奖励（成本 >= 9）设置了有限库存', () => {
    for (const reward of DEFAULT_REWARDS) {
      if (reward.cost >= REWARD_CATEGORIES.large.min) {
        expect(reward.stock).not.toBeNull()
        expect(reward.stock).toBeGreaterThanOrEqual(1)
      }
    }
  })

  it('所有奖励的 category 与成本分档一致', () => {
    for (const reward of DEFAULT_REWARDS) {
      expect(reward.category).toBe(rewardCategoryOf(reward.cost))
    }
  })

  it('奖励 id 唯一', () => {
    const ids = DEFAULT_REWARDS.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('REWARD_TEMPLATES 模板数据', () => {
  it('包含所有默认奖励', () => {
    const defaultIds = new Set(DEFAULT_REWARDS.map((r) => r.id))
    const templateIds = new Set(REWARD_TEMPLATES.map((r) => r.id))
    for (const id of defaultIds) {
      expect(templateIds.has(id)).toBe(true)
    }
  })

  it('模板数量多于默认奖励（含额外常用项）', () => {
    expect(REWARD_TEMPLATES.length).toBeGreaterThan(DEFAULT_REWARDS.length)
  })

  it('模板 id 唯一', () => {
    const ids = REWARD_TEMPLATES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('模板奖励名称不与默认奖励重复（用于批量添加时去重）', () => {
    const defaultNames = new Set(DEFAULT_REWARDS.map((r) => r.name))
    const extraTemplates = REWARD_TEMPLATES.filter(
      (t) => !DEFAULT_REWARDS.some((d) => d.id === t.id)
    )
    for (const tpl of extraTemplates) {
      expect(defaultNames.has(tpl.name)).toBe(false)
    }
  })
})
