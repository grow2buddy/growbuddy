import { describe, expect, it } from 'vitest'
import type { AppData, Checkin } from '@shared/types'
import { buildGuideSuggestions, MAX_GUIDE_SUGGESTIONS } from './parentGuide'

const TODAY = '2026-12-06'
const CHILD = 'child_1'

function checkin(id: string, date: string): Checkin {
  return {
    id,
    childId: CHILD,
    activityId: 'act_x',
    date,
    at: `${date}T10:00:00.000Z`,
    by: 'child'
  }
}

function makeData(patch: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 1,
    children: [],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    memories: [],
    insights: [],
    studyHomework: [],
    habitRules: [],
    settings: {} as AppData['settings'],
    activeChildId: null,
    ...patch
  } as AppData
}

/** 核心功能均已使用、近 7 天有打卡的基线数据 */
function activeData(): AppData {
  return makeData({
    children: [{ id: CHILD, name: '东东' } as AppData['children'][number]],
    activities: [{ id: 'act_1', archived: false } as AppData['activities'][number]],
    goals: [{ id: 'goal_1', childId: CHILD, status: 'active' } as AppData['goals'][number]],
    studyHomework: [{ id: 'hw_1' }] as AppData['studyHomework'],
    rewards: [{ id: 'rw_1' }] as AppData['rewards'],
    rules: [{ id: 'rule_1', enabled: true }] as AppData['rules'],
    habitRules: [{ id: 'hr_1', enabled: true }] as AppData['habitRules'],
    memories: [{ id: 'mem_1' }] as AppData['memories'],
    ledger: [{ id: 'led_1' }] as AppData['ledger'],
    insights: [{ id: 'ins_1' }] as AppData['insights'],
    checkins: [checkin('ck_1', TODAY), checkin('ck_2', TODAY), checkin('ck_3', TODAY)]
  })
}

describe('buildGuideSuggestions', () => {
  it('空数据时给出建档等基础建议，并按优先级排序、截断到上限', () => {
    const list = buildGuideSuggestions(makeData(), CHILD, TODAY)
    expect(list.length).toBeGreaterThan(0)
    expect(list[0].target).toBe('children')
    const priorities = list.map((item) => item.priority)
    expect(priorities).toEqual([...priorities].sort((a, b) => a - b))
    expect(list.length).toBeLessThanOrEqual(MAX_GUIDE_SUGGESTIONS)
  })

  it('核心功能都已使用时不再产生引导建议', () => {
    expect(buildGuideSuggestions(activeData(), CHILD, TODAY)).toEqual([])
  })

  it('近 7 天打卡少于 3 次给出打卡偏少建议，达到 3 次则不给出', () => {
    const sparse = buildGuideSuggestions(
      { ...activeData(), checkins: [checkin('ck_1', TODAY)] },
      CHILD,
      TODAY
    )
    expect(sparse.some((item) => item.target === 'checkin')).toBe(true)

    const active = buildGuideSuggestions(activeData(), CHILD, TODAY)
    expect(active.some((item) => item.target === 'checkin')).toBe(false)
  })

  it('归档项目、禁用规则不计入有效配置', () => {
    const data = makeData({
      ...activeData(),
      activities: [{ id: 'act_1', archived: true }] as AppData['activities'],
      rules: [{ id: 'rule_1', enabled: false }] as AppData['rules'],
      habitRules: [{ id: 'hr_1', enabled: false }] as AppData['habitRules']
    })
    const list = buildGuideSuggestions(data, CHILD, TODAY)
    expect(list.some((item) => item.target === 'activities')).toBe(true)
    expect(list.some((item) => item.target === 'badges')).toBe(true)
    expect(list.some((item) => item.target === 'habits')).toBe(true)
  })
})
