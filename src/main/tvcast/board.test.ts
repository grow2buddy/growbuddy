import { describe, expect, it } from 'vitest'
import type { AppData, HabitObservation } from '../../shared/types'
import { buildFrameChildren, dateKeyOf } from './board'

const CHILD = 'c1'
const today = dateKeyOf(new Date())

function makeData(over: Partial<AppData> = {}): AppData {
  return {
    children: [
      { id: CHILD, name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' }
    ],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    ...over
  } as AppData
}

describe('buildFrameChildren 兑换与记账概览', () => {
  it('汇总今日兑换并回查奖励图标，非今日与倒序排列不计入今日', () => {
    const data = makeData({
      rewards: [{ id: 'r1', name: '玩平板', emoji: '🎮', type: 'item', cost: 5 }],
      redemptions: [
        {
          id: 'x1',
          childId: CHILD,
          reward: '玩平板',
          cost: 5,
          date: today,
          at: `${today}T10:00:00`,
          rewardId: 'r1'
        },
        {
          id: 'x2',
          childId: CHILD,
          reward: '自由阅读',
          cost: 2,
          date: today,
          at: `${today}T11:00:00`
        },
        {
          id: 'x3',
          childId: CHILD,
          reward: '昨日奖励',
          cost: 1,
          date: '2026-01-01',
          at: '2026-01-01T10:00:00'
        }
      ]
    })
    const [child] = buildFrameChildren(data)
    expect(child.redeem?.count).toBe(2)
    // 按兑换时间倒序，最新的「自由阅读」在前，且无 rewardId 时回退默认图标
    expect(child.redeem?.items[0]).toEqual({ emoji: '🎁', name: '自由阅读', cost: 2 })
    expect(child.redeem?.items[1]).toEqual({ emoji: '🎮', name: '玩平板', cost: 5 })
  })

  it('计算零花钱余额与今日收支，其他孩子与非今日账目不计入今日', () => {
    const data = makeData({
      ledger: [
        {
          id: 'l1',
          childId: CHILD,
          direction: 'income',
          amount: 300,
          note: '本周零花钱',
          date: today,
          at: `${today}T09:00:00`,
          by: 'parent'
        },
        {
          id: 'l2',
          childId: CHILD,
          direction: 'expense',
          amount: 100,
          note: '买文具',
          date: today,
          at: `${today}T12:00:00`,
          by: 'child'
        },
        {
          id: 'l3',
          childId: CHILD,
          direction: 'income',
          amount: 500,
          note: '上周补发',
          date: '2026-01-01',
          at: '2026-01-01T09:00:00',
          by: 'parent'
        },
        {
          id: 'l4',
          childId: 'other',
          direction: 'income',
          amount: 999,
          note: '他人零花钱',
          date: today,
          at: `${today}T09:00:00`,
          by: 'parent'
        }
      ]
    })
    const [child] = buildFrameChildren(data)
    expect(child.ledger).toEqual({ balance: 700, incomeToday: 300, expenseToday: 100 })
  })
})

describe('buildFrameChildren 待收拾任务', () => {
  const futureIso = (minutes: number): string =>
    new Date(Date.now() + minutes * 60_000).toISOString()

  function observation(over: Partial<HabitObservation> = {}): HabitObservation {
    return {
      id: 'h1',
      childId: CHILD,
      ruleId: 'rule_socks',
      kind: 'reminder',
      sceneId: 'socks',
      title: '袜子乱丢',
      expectedAction: '把袜子放进脏衣篮',
      weight: 1,
      at: futureIso(-10),
      date: today,
      status: 'pending_repair',
      repairDeadline: futureIso(90),
      createdAt: futureIso(-10),
      updatedAt: futureIso(-10),
      ...over
    }
  }

  it('只带出本孩子在修复窗口内的待收拾，并回查公约图标', () => {
    const data = makeData({
      habitRules: [
        {
          id: 'rule_socks',
          sceneId: 'socks',
          icon: '🧦',
          title: '袜子乱丢',
          expectedAction: '把袜子放进脏衣篮',
          weight: 1,
          repeatThreshold: 3,
          deductMedals: 1,
          repairWindowHours: 12,
          enabled: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ],
      habitObservations: [
        observation(),
        observation({ id: 'h2', status: 'repaired', title: '已修好' }),
        observation({ id: 'h3', repairDeadline: futureIso(-1), title: '已超时' }),
        observation({ id: 'h4', childId: 'other', title: '别人家的' })
      ]
    })
    const [child] = buildFrameChildren(data)
    expect(child.tidy).toHaveLength(1)
    expect(child.tidy?.[0]).toMatchObject({ emoji: '🧦', title: '袜子乱丢' })
    expect(child.tidy?.[0].deadlineLabel).toMatch(/^还剩 /)
  })

  it('收拾板块关闭时完全不展示', () => {
    const data = makeData({
      settings: { habit: { enabled: false } } as AppData['settings'],
      habitObservations: [observation()]
    })
    const [child] = buildFrameChildren(data)
    expect(child.tidy).toBeUndefined()
  })

  it('没有待收拾任务时不生成空数组', () => {
    const [child] = buildFrameChildren(makeData())
    expect(child.tidy).toBeUndefined()
  })

  it('有待收拾的孩子排在最前，不会被两人位置挤到屏幕外', () => {
    const data = makeData({
      children: [
        { id: 'c1', name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' },
        { id: 'c2', name: '小月', avatar: '🐰', color: '#4a90e2', createdAt: '2026-01-01' },
        { id: 'c3', name: '小豆', avatar: '🐯', color: '#22c55e', createdAt: '2026-01-01' }
      ],
      habitRules: [
        {
          id: 'rule_socks',
          sceneId: 'socks',
          icon: '🧦',
          title: '袜子乱丢',
          expectedAction: '把袜子放进脏衣篮',
          weight: 1,
          repeatThreshold: 3,
          deductMedals: 1,
          repairWindowHours: 12,
          enabled: true,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z'
        }
      ],
      habitObservations: [observation({ id: 'h9', childId: 'c3' })]
    })
    const frames = buildFrameChildren(data, 2, undefined, 'cast')
    expect(frames.map((row) => row.name)).toEqual(['小豆', '小星'])
    expect(frames[0].tidy).toHaveLength(1)
  })
})

describe('buildFrameChildren 各端展示过滤', () => {
  const twoKids = (): AppData =>
    makeData({
      children: [
        { id: 'c1', name: '小星', avatar: '🦊', color: '#ff9f43', createdAt: '2026-01-01' },
        { id: 'c2', name: '小月', avatar: '🐰', color: '#4a90e2', createdAt: '2026-01-01' }
      ]
    })

  it('投屏端关掉展示的孩子不进帧，电视端不受影响', () => {
    const data = twoKids()
    data.children[1].channels = { phone: true, tv: true, cast: false, desktop: true }
    expect(buildFrameChildren(data, 9, undefined, 'cast').map((c) => c.name)).toEqual(['小星'])
    expect(buildFrameChildren(data, 9, undefined, 'tv').map((c) => c.name)).toEqual(['小星', '小月'])
  })

  it('没有 channels 字段的老数据默认全部展示', () => {
    const data = twoKids()
    expect(buildFrameChildren(data, 9, undefined, 'cast')).toHaveLength(2)
  })
})
