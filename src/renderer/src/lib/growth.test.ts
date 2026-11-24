import { describe, expect, it } from 'vitest'
import type { AppData, GrowthMeasurement, GrowthMoment } from '@shared/types'
import {
  allMetrics,
  buildCheckinMilestones,
  buildGrowthTimeline,
  latestMeasurement,
  measurementDelta
} from './growth'
import { createEmptyData } from './seed'

function baseData(): AppData {
  return createEmptyData()
}

function measurement(overrides: Partial<GrowthMeasurement>): GrowthMeasurement {
  return {
    id: 'grow_m',
    childId: 'child_xiaoxing',
    metricId: 'height',
    value: 130,
    date: '2026-11-01',
    at: '2026-11-01T09:00:00.000Z',
    by: 'parent',
    ...overrides
  }
}

function moment(overrides: Partial<GrowthMoment>): GrowthMoment {
  return {
    id: 'grow_e',
    childId: 'child_xiaoxing',
    kind: 'custom',
    title: '随手记',
    date: '2026-11-01',
    at: '2026-11-01T20:00:00.000Z',
    by: 'parent',
    ...overrides
  }
}

describe('成长档案基础工具', () => {
  it('内置指标在前，自定义指标按 sort 合并', () => {
    const metrics = allMetrics([
      { id: 'head', label: '头围', unit: 'cm', emoji: '📐', sort: 20 },
      { id: 'shoe', label: '鞋码', unit: '码', emoji: '👟', sort: 10 }
    ])
    expect(metrics.map((metric) => metric.id)).toEqual([
      'height',
      'weight',
      'vision_left',
      'vision_right',
      'shoe',
      'head'
    ])
  })

  it('统计最近一次测量与差值', () => {
    const list = [
      measurement({ id: 'a', date: '2026-01-01', value: 120 }),
      measurement({ id: 'b', date: '2026-03-01', value: 125 }),
      measurement({ id: 'c', date: '2026-05-01', value: 128 })
    ]
    expect(latestMeasurement(list, 'child_xiaoxing', 'height')?.value).toBe(128)
    expect(measurementDelta(list, 'child_xiaoxing', 'height')).toBe(3)
    expect(measurementDelta(list, 'child_xiaoxing', 'weight')).toBeUndefined()
  })

  it('不足两次测量时没有差值', () => {
    const list = [measurement({ value: 120 })]
    expect(measurementDelta(list, 'child_xiaoxing', 'height')).toBeUndefined()
  })

  it('推导累计与连续打卡里程碑', () => {
    const dates = [
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
      '2026-01-04',
      '2026-01-05',
      '2026-01-06',
      '2026-01-07',
      '2026-01-08',
      '2026-01-09',
      '2026-01-10'
    ]
    const milestones = buildCheckinMilestones(dates)
    expect(milestones).toContainEqual({ kind: 'total', count: 10, date: '2026-01-10' })
    expect(milestones).toContainEqual({ kind: 'streak', count: 7, date: '2026-01-07' })
    expect(milestones.filter((item) => item.count === 30)).toHaveLength(0)
  })

  it('断档后重新计算连续天数', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-05', '2026-01-06', '2026-01-07']
    const streaks = buildCheckinMilestones(dates).filter((item) => item.kind === 'streak')
    expect(streaks).toHaveLength(0)
  })
})

describe('成长时间线汇总', () => {
  it('合并手工记录与自动来源，并按日期倒序', () => {
    const data = baseData()
    data.children = [{ id: 'child_xiaoxing', name: '小星', avatar: '🦊', color: 'mint', createdAt: '' }]
    data.growthMoments = [
      moment({ id: 'm1', title: '第一次自己系鞋带', kind: 'first', date: '2026-11-10' }),
      moment({ id: 'm2', title: '云朵是棉花糖', kind: 'quote', date: '2026-11-12' }),
      moment({
        id: 'm3',
        title: '我的妈妈',
        kind: 'essay',
        content: '妈妈像一棵大树，',
        date: '2026-11-11'
      }),
      moment({ id: 'm4', title: '阅读之星', kind: 'award', date: '2026-11-09' })
    ]
    data.growthMeasurements = [
      measurement({ id: 'mm1', date: '2026-11-08', value: 133 })
    ]
    data.checkins = [
      {
        id: 'c1',
        childId: 'child_xiaoxing',
        activityId: 'act_code',
        date: '2026-11-07',
        at: '2026-11-07T10:00:00.000Z',
        by: 'child',
        note: '做了小火箭'
      }
    ]
    data.goals = [
      {
        id: 'g1',
        childId: 'child_xiaoxing',
        name: '读完 4 本书',
        category: 'reading',
        startDate: '2026-10-01',
        endDate: '2026-12-01',
        target: 4,
        unit: '本',
        progress: 4,
        status: 'done',
        createdAt: '',
        updatedAt: '',
        completedAt: '2026-11-06T18:00:00.000Z',
        history: []
      }
    ]
    data.insights = [
      {
        id: 'i1',
        childId: 'child_xiaoxing',
        kind: 'habitSummary',
        audience: 'parent',
        title: '本周更爱阅读了',
        content: '连续几天主动阅读。'.repeat(20),
        date: '2026-11-05',
        at: '2026-11-05T21:00:00.000Z',
        read: false,
        dismissed: false
      }
    ]

    const items = buildGrowthTimeline(data, 'child_xiaoxing')
    const categories = new Map(items.map((item) => [item.refId ?? item.id, item.category]))

    expect(categories.get('m1')).toBe('first')
    expect(categories.get('m2')).toBe('life')
    expect(categories.get('m3')).toBe('essay')
    expect(categories.get('m4')).toBe('honor')
    expect(categories.get('mm1')).toBe('body')
    expect(categories.get('c1')).toBe('work')
    expect(categories.get('g1')).toBe('goal')
    expect(categories.get('i1')).toBe('ai')
    expect(items[0].date >= items[items.length - 1].date).toBe(true)

    const essay = items.find((item) => item.refId === 'm3')
    expect(essay?.note).toBe('妈妈像一棵大树，')
    expect(essay?.auto).toBe(false)

    const autoWork = items.find((item) => item.refId === 'c1')
    expect(autoWork?.auto).toBe(true)
    expect(autoWork?.images).toBeUndefined()
  })

  it('只汇总当前孩子的记录', () => {
    const data = baseData()
    data.growthMoments = [
      moment({ id: 'a', childId: 'child_a' }),
      moment({ id: 'b', childId: 'child_b' })
    ]
    const items = buildGrowthTimeline(data, 'child_a')
    expect(items.filter((item) => item.source === 'moment')).toHaveLength(1)
    expect(items[0].refId).toBe('a')
  })
})
