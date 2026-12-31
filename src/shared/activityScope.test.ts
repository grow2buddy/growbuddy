import { describe, expect, it } from 'vitest'
import {
  activitiesForChild,
  activityAppliesToChild,
  activityChildScopeText,
  normalizeActivityChildIds
} from './activityScope'

const childNames: Record<string, string> = { c1: '小星', c2: '小月' }
const nameOf = (id: string): string | undefined => childNames[id]

describe('activityAppliesToChild', () => {
  it('没限定孩子时全家共用', () => {
    expect(activityAppliesToChild({}, 'c1')).toBe(true)
    expect(activityAppliesToChild({ childIds: [] }, 'c2')).toBe(true)
  })

  it('限定了孩子就只对列出的孩子生效', () => {
    const activity = { childIds: ['c1'] }
    expect(activityAppliesToChild(activity, 'c1')).toBe(true)
    expect(activityAppliesToChild(activity, 'c2')).toBe(false)
  })

  it('没传孩子时不做排除，避免家长视角丢项目', () => {
    expect(activityAppliesToChild({ childIds: ['c1'] }, null)).toBe(true)
    expect(activityAppliesToChild({ childIds: ['c1'] }, undefined)).toBe(true)
  })
})

describe('activitiesForChild', () => {
  it('保留全家共用与本人专属的项目', () => {
    const list = [{ childIds: undefined }, { childIds: ['c1'] }, { childIds: ['c2'] }]
    expect(activitiesForChild(list, 'c1')).toEqual([{ childIds: undefined }, { childIds: ['c1'] }])
  })
})

describe('normalizeActivityChildIds', () => {
  it('全选归一化为 undefined（全家共用）', () => {
    expect(normalizeActivityChildIds(['c2', 'c1'], ['c1', 'c2'])).toBeUndefined()
    expect(normalizeActivityChildIds([], ['c1', 'c2'])).toBeUndefined()
  })

  it('部分选中保留并去重排序', () => {
    expect(normalizeActivityChildIds(['c2', 'c2'], ['c1', 'c2'])).toEqual(['c2'])
  })
})

describe('activityChildScopeText', () => {
  it('区分全家共用与只给某几个孩子', () => {
    expect(activityChildScopeText({}, nameOf)).toBe('全家共用')
    expect(activityChildScopeText({ childIds: ['c1', 'c2'] }, nameOf)).toBe('只给 小星、小月')
    expect(activityChildScopeText({ childIds: ['c2'] }, nameOf)).toBe('只给 小月')
  })

  it('只剩已删除孩子的 id 时不说成全家共用', () => {
    expect(activityChildScopeText({ childIds: ['gone'] }, nameOf)).toBe('只给 已删除的孩子')
    // 一半有效一半失效时只显示还在的孩子
    expect(activityChildScopeText({ childIds: ['c1', 'gone'] }, nameOf)).toBe('只给 小星')
  })
})
