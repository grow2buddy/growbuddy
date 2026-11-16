import { describe, expect, it } from 'vitest'
import type { AppData } from '@shared/types'
import { createEmptyData } from './seed'
import {
  HABIT_TEMPLATE_GROUPS,
  HABIT_TEMPLATE_ITEMS,
  mergeHabitTemplate
} from './habitTemplate'

const BASIC_KEYS = HABIT_TEMPLATE_GROUPS.find((group) => group.key === 'basic')!.items.map(
  (item) => item.key
)

const EXPECTED_ITEMS = {
  bed: { name: '床铺整理', badge: '床铺小能手', weeklyGoal: 7, levels: [7, 21, 60, 120] },
  vitd: { name: '每天吃维D', badge: '健康小卫士', weeklyGoal: 7, levels: [7, 21, 60, 120] },
  desk: { name: '整理书桌', badge: '书桌小管家', weeklyGoal: 5, levels: [5, 20, 60, 120] },
  bag: { name: '整理书包', badge: '书包小管家', weeklyGoal: 5, levels: [5, 20, 60, 120] },
  sleep: { name: '21点前就寝', badge: '准时晚安星', weeklyGoal: 7, levels: [7, 21, 60, 120] },
  wake: { name: '按时起床', badge: '晨光小达人', weeklyGoal: 7, levels: [7, 21, 60, 120] },
  clothes: { name: '准备明日衣物', badge: '衣着小管家', weeklyGoal: 5, levels: [5, 20, 60, 120] },
  table_set: { name: '餐前摆碗筷', badge: '餐桌小帮手', weeklyGoal: 3, levels: [3, 12, 36, 72] },
  table_clear: { name: '饭后收拾餐桌', badge: '餐后小能手', weeklyGoal: 3, levels: [3, 12, 36, 72] },
  eye: { name: '学习后远眺护眼', badge: '护眼小卫士', weeklyGoal: 5, levels: [5, 20, 60, 120] },
  trash: { name: '分类倒垃圾', badge: '环保小卫士', weeklyGoal: 2, levels: [2, 8, 24, 48] },
  laundry: { name: '清洗小件衣物', badge: '洗护小能手', weeklyGoal: 1, levels: [1, 4, 12, 24] }
}

function makeData(): AppData {
  return {
    ...createEmptyData(),
    activities: [],
    rules: []
  }
}

describe('生活习惯模板内容', () => {
  it('包含基础 5 项和扩展 7 项，项目与规则 ID 均唯一', () => {
    expect(HABIT_TEMPLATE_ITEMS).toHaveLength(12)
    expect(HABIT_TEMPLATE_GROUPS.filter((group) => group.defaultSelected).flatMap((group) => group.items)).toHaveLength(5)
    expect(HABIT_TEMPLATE_GROUPS.filter((group) => !group.defaultSelected).flatMap((group) => group.items)).toHaveLength(7)
    expect(new Set(HABIT_TEMPLATE_ITEMS.map((item) => item.key)).size).toBe(12)
    expect(new Set(HABIT_TEMPLATE_ITEMS.map((item) => item.activity.id)).size).toBe(12)
    expect(new Set(HABIT_TEMPLATE_ITEMS.map((item) => item.badge.id)).size).toBe(12)

    for (const item of HABIT_TEMPLATE_ITEMS) {
      expect(item.activity.id).toBe(`act_tpl_${item.key}`)
      expect(item.badge.id).toBe(`rule_tpl_${item.key}`)
      expect(item.activity.type).toBe('behavior')
      expect(item.badge.activityId).toBe(item.activity.id)
    }
  })

  it('逐项使用约定的周目标和铜银金彩四级累计阈值', () => {
    for (const [key, expected] of Object.entries(EXPECTED_ITEMS)) {
      const item = HABIT_TEMPLATE_ITEMS.find((candidate) => candidate.key === key)
      expect(item, key).toBeDefined()
      expect(item!.activity.name).toBe(expected.name)
      expect(item!.activity.weeklyGoal).toBe(expected.weeklyGoal)
      expect(item!.badge.name).toBe(expected.badge)
      expect(item!.badge.type).toBe('activity')
      expect(item!.badge.threshold).toBe(expected.levels[0])
      expect(item!.badge.levels).toEqual(expected.levels)
      expect(item!.badge.levels).toHaveLength(4)
      expect(item!.badge.tier).toBe('bronze')
      expect(item!.badge.enabled).toBe(true)
      expect(item!.badge.repeat).toBeUndefined()
    }
  })
})

describe('mergeHabitTemplate', () => {
  it('基础选择只新增 5 个项目和规则，不修改奖励及其他数据', () => {
    const data = makeData()
    const result = mergeHabitTemplate(data, BASIC_KEYS)
    const next = { ...data, activities: result.activities, rules: result.rules }

    expect(result.addedActivities).toBe(5)
    expect(result.restoredActivities).toBe(0)
    expect(result.addedRules).toBe(5)
    expect(result.activities.map((item) => item.id)).toEqual(BASIC_KEYS.map((key) => `act_tpl_${key}`))
    expect(result.rules.map((item) => item.id)).toEqual(BASIC_KEYS.map((key) => `rule_tpl_${key}`))
    expect(result.activities.some((item) => item.id === 'act_tpl_eye')).toBe(false)
    expect(data.activities).toEqual([])
    expect(data.rules).toEqual([])

    for (const key of [
      'children',
      'goals',
      'checkins',
      'ledger',
      'awards',
      'rewards',
      'redemptions',
      'timers',
      'timerPresets',
      'medalAdjustments',
      'settings'
    ] as const) {
      expect(next[key]).toBe(data[key])
    }

    const bed = HABIT_TEMPLATE_ITEMS.find((item) => item.key === 'bed')!
    expect(result.activities[0]).not.toBe(bed.activity)
    expect(result.rules[0].levels).not.toBe(bed.badge.levels)
  })

  it('任意扩展组合只添加对应条目，空选择和未知 key 不产生变化', () => {
    const data = makeData()
    const result = mergeHabitTemplate(data, ['laundry', 'clothes', 'eye'])

    expect(result.addedActivities).toBe(3)
    expect(result.restoredActivities).toBe(0)
    expect(result.addedRules).toBe(3)
    expect(result.activities.map((item) => item.id)).toEqual([
      'act_tpl_clothes',
      'act_tpl_eye',
      'act_tpl_laundry'
    ])
    expect(result.rules.map((item) => item.id)).toEqual([
      'rule_tpl_clothes',
      'rule_tpl_eye',
      'rule_tpl_laundry'
    ])

    const empty = mergeHabitTemplate(data, [])
    const unknown = mergeHabitTemplate(data, ['not-a-template-item'])
    for (const unchanged of [empty, unknown]) {
      expect(unchanged.activities).toEqual(data.activities)
      expect(unchanged.rules).toEqual(data.rules)
      expect(unchanged.addedActivities).toBe(0)
      expect(unchanged.restoredActivities).toBe(0)
      expect(unchanged.addedRules).toBe(0)
    }
  })

  it('相同选择第二次合并不生成重复项目、规则或对象副本', () => {
    const data = makeData()
    const first = mergeHabitTemplate(data, BASIC_KEYS)
    const afterFirst = { ...data, activities: first.activities, rules: first.rules }
    const second = mergeHabitTemplate(afterFirst, BASIC_KEYS)

    expect(second.addedActivities).toBe(0)
    expect(second.restoredActivities).toBe(0)
    expect(second.addedRules).toBe(0)
    expect(second.activities).toHaveLength(5)
    expect(second.rules).toHaveLength(5)
    for (let index = 0; index < BASIC_KEYS.length; index += 1) {
      expect(second.activities[index]).toBe(first.activities[index])
      expect(second.rules[index]).toBe(first.rules[index])
    }
  })

  it('保留同 ID 项目的家长修改，归档项目仅恢复且保留其他字段', () => {
    const data = makeData()
    data.activities = [
      {
        id: 'act_tpl_bed',
        name: '自己铺床',
        emoji: '🌟',
        category: 'chores',
        type: 'behavior',
        weeklyGoal: 2
      },
      {
        id: 'act_tpl_vitd',
        name: '维D记录',
        emoji: '🌞',
        category: 'habit',
        type: 'behavior',
        weeklyGoal: 4,
        archived: true
      }
    ]
    const customBed = data.activities[0]
    const result = mergeHabitTemplate(data, ['bed', 'vitd', 'desk'])

    expect(result.addedActivities).toBe(1)
    expect(result.restoredActivities).toBe(1)
    expect(result.addedRules).toBe(3)
    expect(result.activities[0]).toBe(customBed)
    expect(result.activities[0]).toMatchObject({ name: '自己铺床', emoji: '🌟', weeklyGoal: 2 })
    expect(result.activities[1]).toMatchObject({
      id: 'act_tpl_vitd',
      name: '维D记录',
      emoji: '🌞',
      weeklyGoal: 4,
      archived: false
    })
    expect(result.activities[2].id).toBe('act_tpl_desk')
    expect(result.rules.map((rule) => rule.activityId)).toEqual([
      'act_tpl_bed',
      'act_tpl_vitd',
      'act_tpl_desk'
    ])
  })

  it('同名不同 ID 项目会复用，归档同名项目恢复且勋章指向已有 ID', () => {
    const data = makeData()
    data.activities = [
      {
        id: 'act_custom_bed',
        name: '床铺整理',
        emoji: '🛏️',
        category: 'chores',
        type: 'behavior',
        weeklyGoal: 3
      },
      {
        id: 'act_custom_vitd',
        name: '每天吃维D',
        emoji: '💊',
        category: 'habit',
        type: 'behavior',
        weeklyGoal: 6,
        archived: true
      }
    ]
    const result = mergeHabitTemplate(data, ['bed', 'vitd'])

    expect(result.addedActivities).toBe(0)
    expect(result.restoredActivities).toBe(1)
    expect(result.addedRules).toBe(2)
    expect(result.activities).toHaveLength(2)
    expect(result.activities[0]).toMatchObject({ id: 'act_custom_bed', weeklyGoal: 3 })
    expect(result.activities[1]).toMatchObject({ id: 'act_custom_vitd', weeklyGoal: 6, archived: false })
    expect(result.activities.some((item) => item.id === 'act_tpl_bed')).toBe(false)
    expect(result.rules.map((rule) => rule.activityId)).toEqual(['act_custom_bed', 'act_custom_vitd'])
  })

  it('已有同 ID 规则的停用、改名和阈值修改不会被覆盖', () => {
    const data = makeData()
    data.activities = [HABIT_TEMPLATE_ITEMS.find((item) => item.key === 'bed')!.activity]
    data.rules = [
      {
        id: 'rule_tpl_bed',
        name: '我的床铺勋章',
        emoji: '🏆',
        description: '家长自定义规则',
        type: 'activity',
        threshold: 2,
        activityId: 'act_tpl_bed',
        levels: [2, 9, 30],
        tier: 'silver',
        enabled: false,
        repeat: 'weekly'
      }
    ]
    const customRule = data.rules[0]
    const result = mergeHabitTemplate(data, ['bed'])

    expect(result.addedActivities).toBe(0)
    expect(result.restoredActivities).toBe(0)
    expect(result.addedRules).toBe(0)
    expect(result.rules).toHaveLength(1)
    expect(result.rules[0]).toBe(customRule)
    expect(result.rules[0]).toMatchObject({
      name: '我的床铺勋章',
      threshold: 2,
      levels: [2, 9, 30],
      tier: 'silver',
      enabled: false,
      repeat: 'weekly'
    })
  })

  it('旧版三级模板规则再次套用时补齐第 4 级，自定义阈值保持原样', () => {
    const data = makeData()
    const bed = HABIT_TEMPLATE_ITEMS.find((item) => item.key === 'bed')!
    const desk = HABIT_TEMPLATE_ITEMS.find((item) => item.key === 'desk')!
    data.activities = [{ ...bed.activity }, { ...desk.activity }]
    data.rules = [
      { ...bed.badge, levels: [7, 21, 60] },
      { ...desk.badge, levels: [5, 20, 50] }
    ]

    const result = mergeHabitTemplate(data, ['bed', 'desk'])

    expect(result.addedActivities).toBe(0)
    expect(result.addedRules).toBe(0)
    expect(result.upgradedRules).toBe(1)
    expect(result.rules.find((rule) => rule.id === 'rule_tpl_bed')!.levels).toEqual([7, 21, 60, 120])
    expect(result.rules.find((rule) => rule.id === 'rule_tpl_desk')!.levels).toEqual([5, 20, 50])
  })
})
