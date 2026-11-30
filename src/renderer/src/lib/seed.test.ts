import { describe, expect, it } from 'vitest'
import {
  buildSeedLedger,
  createEmptyData,
  createSeedData,
  DEFAULT_ACTIVITIES,
  DEFAULT_REWARDS,
  DEFAULT_RULES,
  LEDGER_ACTIVITIES,
  LEDGER_RULES,
  REWARD_TEMPLATES
} from './seed'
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
      expect(['item', 'screen', 'game']).toContain(reward.type)
      expect(reward.cost).toBeGreaterThanOrEqual(1)
    }
  })

  it('game 类型奖励必须有 gameId 与时长或局数', () => {
    for (const reward of DEFAULT_REWARDS) {
      if (reward.type === 'game') {
        expect(reward.gameId).toBeTruthy()
        if (reward.playMode === 'rounds') {
          expect(reward.plays).toBeGreaterThan(0)
        } else {
          expect(reward.minutes).toBeGreaterThan(0)
        }
      }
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

describe('内置记账项目', () => {
  it('恰好包含收入与支出两个项目', () => {
    expect(LEDGER_ACTIVITIES).toHaveLength(2)
    expect(LEDGER_ACTIVITIES.map((item) => item.ledgerTrigger).sort()).toEqual(['expense', 'income'])
  })

  it('项目字段完整且未被归档', () => {
    for (const activity of LEDGER_ACTIVITIES) {
      expect(activity.name).toBeTruthy()
      expect(activity.emoji).toBeTruthy()
      expect(activity.category).toBe('habit')
      expect(activity.type).toBe('behavior')
      expect(activity.weeklyGoal).toBeGreaterThanOrEqual(1)
      expect(activity.archived).toBeFalsy()
    }
  })

  it('默认项目 id 唯一', () => {
    const ids = DEFAULT_ACTIVITIES.map((item) => item.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe('记账勋章规则', () => {
  it('包含累计、周期与连续记账规则', () => {
    const types = new Set(LEDGER_RULES.map((rule) => rule.type))
    expect(types.has('ledgerCount')).toBe(true)
    expect(types.has('ledgerStreak')).toBe(true)
    expect(LEDGER_RULES.some((rule) => rule.repeat === 'weekly')).toBe(true)
    expect(LEDGER_RULES.some((rule) => rule.repeat === 'monthly')).toBe(true)
  })

  it('规则字段完整、阈值合法且 id 不与默认规则冲突', () => {
    const allIds = DEFAULT_RULES.map((rule) => rule.id)
    expect(new Set(allIds).size).toBe(allIds.length)
    for (const rule of LEDGER_RULES) {
      expect(rule.name).toBeTruthy()
      expect(rule.emoji).toBeTruthy()
      expect(rule.threshold).toBeGreaterThanOrEqual(1)
      expect(rule.enabled).toBe(true)
      if (rule.repeat) expect(rule.type).toBe('ledgerCount')
    }
  })
})

describe('种子账目', () => {
  it('为两个孩子生成 5 笔合法账目', () => {
    const entries = buildSeedLedger()
    expect(entries).toHaveLength(5)
    expect(new Set(entries.map((item) => item.id)).size).toBe(5)
    for (const entry of entries) {
      expect(['child_xiaoxing', 'child_xiaoyue']).toContain(entry.childId)
      expect(['income', 'expense']).toContain(entry.direction)
      expect(Number.isInteger(entry.amount)).toBe(true)
      expect(entry.amount).toBeGreaterThan(0)
      expect(entry.note.trim()).toBeTruthy()
      expect(entry.note.length).toBeLessThanOrEqual(40)
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      expect(entry.by).toBe('child')
    }
  })

  it('账目关联的打卡项目与收支方向一致', () => {
    for (const entry of buildSeedLedger()) {
      const expected = entry.direction === 'income' ? 'act_ledger_income' : 'act_ledger_expense'
      expect(entry.activityId).toBe(expected)
    }
  })

  it('种子数据与空数据都标记为 schemaVersion 23', () => {
    const seed = createSeedData()
    expect(seed.schemaVersion).toBe(23)
    expect(seed.ledger).toHaveLength(5)
    expect(seed.ledger.every((item) => seed.children.some((child) => child.id === item.childId))).toBe(
      true
    )

    const empty = createEmptyData()
    expect(empty.schemaVersion).toBe(23)
    expect(empty.ledger).toEqual([])
  })
})
