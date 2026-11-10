import { describe, expect, it } from 'vitest'
import { diffDays } from './date'
import { CATEGORIES } from './constants'
import {
  COMMON_GOAL_GROUPS,
  allCommonGoals,
  createGoalsFromCommon,
  isCommonGoalAdded,
  selectableCommonGoals,
  toggleGroupSelection
} from './goals'

const START_DATE = '2026-11-10'
const CHILD_ID = 'child_1'

describe('常用目标模板数据', () => {
  it('按学段分成 4 组，每组至少 3 个目标', () => {
    expect(COMMON_GOAL_GROUPS).toHaveLength(4)
    expect(COMMON_GOAL_GROUPS.map((group) => group.label)).toEqual([
      '小学低年级（1–2 年级）',
      '小学中年级（3–4 年级）',
      '小学高年级（5–6 年级）',
      '初中（7–9 年级）'
    ])
    COMMON_GOAL_GROUPS.forEach((group) => {
      expect(group.goals.length).toBeGreaterThanOrEqual(3)
    })
  })

  it('模板 id 与名称全局唯一', () => {
    const goals = allCommonGoals()
    expect(new Set(goals.map((goal) => goal.id)).size).toBe(goals.length)
    expect(new Set(goals.map((goal) => goal.name)).size).toBe(goals.length)
  })

  it('名称长度不超过新建目标输入框的 16 字限制', () => {
    allCommonGoals().forEach((goal) => {
      expect(goal.name.length).toBeLessThanOrEqual(16)
      expect(goal.name.trim()).toBe(goal.name)
    })
  })

  it('目标总量、周期与分类都在应用允许的范围内', () => {
    allCommonGoals().forEach((goal) => {
      expect(Number.isInteger(goal.target)).toBe(true)
      expect(goal.target).toBeGreaterThanOrEqual(1)
      expect(goal.unit.trim()).not.toBe('')
      expect(Number.isInteger(goal.days)).toBe(true)
      expect(goal.days).toBeGreaterThanOrEqual(1)
      expect(goal.days).toBeLessThanOrEqual(365)
      expect(Object.keys(CATEGORIES)).toContain(goal.category)
      expect(goal.description.trim()).not.toBe('')
    })
  })

  it('allCommonGoals 按学段顺序展开全部模板', () => {
    const expected = COMMON_GOAL_GROUPS.flatMap((group) => group.goals)
    expect(allCommonGoals()).toEqual(expected)
  })
})

describe('isCommonGoalAdded', () => {
  const template = COMMON_GOAL_GROUPS[0].goals[0]

  it('同名目标已存在时视为已添加', () => {
    expect(isCommonGoalAdded(template, new Set([template.name]))).toBe(true)
  })

  it('没有同名目标时视为未添加', () => {
    expect(isCommonGoalAdded(template, new Set())).toBe(false)
    expect(isCommonGoalAdded(template, new Set(['别的目标']))).toBe(false)
  })
})

describe('selectableCommonGoals', () => {
  it('过滤掉已添加的目标，只返回还可勾选的模板', () => {
    const group = COMMON_GOAL_GROUPS[0]
    const existingNames = new Set([group.goals[0].name, group.goals[2].name])
    const selectable = selectableCommonGoals(group, existingNames)
    expect(selectable.map((goal) => goal.id)).toEqual(
      group.goals.filter((_, index) => index !== 0 && index !== 2).map((goal) => goal.id)
    )
  })

  it('没有已添加目标时返回整组，且不修改原分组数据', () => {
    const group = COMMON_GOAL_GROUPS[0]
    const before = group.goals.length
    expect(selectableCommonGoals(group, new Set())).toHaveLength(before)
    expect(group.goals).toHaveLength(before)
  })

  it('整组都已添加时返回空数组', () => {
    const group = COMMON_GOAL_GROUPS[1]
    const existingNames = new Set(group.goals.map((goal) => goal.name))
    expect(selectableCommonGoals(group, existingNames)).toEqual([])
  })
})

describe('toggleGroupSelection', () => {
  it('未选中时全选本组，并保留其他学段已选的 id', () => {
    expect(toggleGroupSelection(['other'], ['a', 'b'])).toEqual(['other', 'a', 'b'])
  })

  it('本组已全选时取消本组，其他学段已选的不受影响', () => {
    expect(toggleGroupSelection(['other', 'a', 'b'], ['a', 'b'])).toEqual(['other'])
  })

  it('本组只选了一部分时补齐全选，且不产生重复 id', () => {
    expect(toggleGroupSelection(['a'], ['a', 'b', 'c'])).toEqual(['a', 'b', 'c'])
  })

  it('可选项为空时原样返回，不产生新数组', () => {
    const picked = ['a']
    expect(toggleGroupSelection(picked, [])).toBe(picked)
  })
})

describe('createGoalsFromCommon', () => {
  it('按模板生成目标：从开始日期起算周期，零进度、进行中、无专属勋章', () => {
    const template = allCommonGoals().find((goal) => goal.id === 'cl-read-picture')!
    const [goal] = createGoalsFromCommon([template], { childId: CHILD_ID, startDate: START_DATE })

    expect(goal).toMatchObject({
      childId: CHILD_ID,
      name: template.name,
      description: template.description,
      category: template.category,
      startDate: START_DATE,
      endDate: '2027-01-09',
      target: template.target,
      unit: template.unit,
      progress: 0,
      status: 'active',
      milestones: [],
      stepPerCheckin: 1,
      history: []
    })
    expect(goal.id).toMatch(/^goal_/)
    expect(goal.badgeRuleId).toBeUndefined()
    expect(goal.createdAt).toBe(goal.updatedAt)
    expect(goal.completedAt).toBeUndefined()
    expect(goal.abandonedAt).toBeUndefined()
  })

  it('跨月与跨年的结束日期都等于开始日期加模板周期', () => {
    const templates = allCommonGoals()
    const goals = createGoalsFromCommon(templates, { childId: CHILD_ID, startDate: START_DATE })

    expect(goals).toHaveLength(templates.length)
    goals.forEach((goal, index) => {
      expect(diffDays(goal.endDate, goal.startDate)).toBe(templates[index].days)
    })
    expect(goals.find((goal) => goal.name === '学会系鞋带')?.endDate).toBe('2026-11-24')
  })

  it('每个目标使用独立 id，批量创建不会互相覆盖', () => {
    const goals = createGoalsFromCommon(allCommonGoals(), { childId: CHILD_ID, startDate: START_DATE })
    expect(new Set(goals.map((goal) => goal.id)).size).toBe(goals.length)
  })

  it('跳过已存在的同名目标，只创建新的', () => {
    const templates = allCommonGoals()
    const existingNames = new Set([templates[0].name, templates[3].name])
    const goals = createGoalsFromCommon(templates, {
      childId: CHILD_ID,
      startDate: START_DATE,
      existingNames
    })

    expect(goals).toHaveLength(templates.length - 2)
    expect(goals.map((goal) => goal.name)).not.toContain(templates[0].name)
    expect(goals.map((goal) => goal.name)).not.toContain(templates[3].name)
  })

  it('全部已添加时返回空数组，方便界面提示“已经添加过”', () => {
    const templates = allCommonGoals()
    const existingNames = new Set(templates.map((goal) => goal.name))
    expect(createGoalsFromCommon(templates, { childId: CHILD_ID, startDate: START_DATE, existingNames })).toEqual([])
  })

  it('不传模板时返回空数组', () => {
    expect(createGoalsFromCommon([], { childId: CHILD_ID, startDate: START_DATE })).toEqual([])
  })

  it('不会修改传入的模板数据', () => {
    const template = { ...allCommonGoals()[0] }
    const snapshot = { ...template }
    createGoalsFromCommon([template], { childId: CHILD_ID, startDate: START_DATE })
    expect(template).toEqual(snapshot)
  })
})
