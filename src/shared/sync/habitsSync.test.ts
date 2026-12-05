import { describe, expect, it } from 'vitest'
import { buildHabitObservation } from '../habits'
import type { MobileOp } from '../types'
import type { AppData } from '../types'
import { buildPart } from './snapshot'
import { applyParts, emptyParts } from './merge'

const AT = '2026-12-05T10:00:00.000Z'

function emptyData(overrides: Partial<AppData> = {}): AppData {
  return {
    children: [],
    activities: [],
    checkins: [],
    awards: [],
    redemptions: [],
    rules: [],
    goals: [],
    rewards: [],
    ledger: [],
    settings: {
      checkin: { enabled: false, weekdayStart: '18:00' },
      redeem: { enabled: false, weekdayStart: '18:00', weekdayEnd: '21:00' }
    },
    ...overrides
  } as AppData
}

describe('习惯提醒同步分区', () => {
  it('下发公约与最近 30 天内的记录', () => {
    const observation = buildHabitObservation({
      id: 'h1',
      childId: 'c1',
      rule: {
        id: 'r1',
        sceneId: 'sock',
        icon: '🧦',
        title: '袜子乱丢',
        expectedAction: '放进脏衣篮',
        weight: 1,
        repeatThreshold: 3,
        deductMedals: 1,
        repairWindowHours: 12,
        enabled: true,
        sort: 0,
        createdAt: AT,
        updatedAt: AT
      },
      at: AT,
      location: '卧室'
    })
    const data = emptyData({
      habitRules: [
        {
          id: 'r1',
          sceneId: 'sock',
          icon: '🧦',
          title: '袜子乱丢',
          expectedAction: '放进脏衣篮',
          weight: 1,
          repeatThreshold: 3,
          deductMedals: 1,
          repairWindowHours: 12,
          enabled: true,
          sort: 0,
          createdAt: AT,
          updatedAt: AT
        }
      ],
      habitObservations: [observation]
    })
    const part = buildPart(data, 'habits') as { rules: unknown[]; observations: unknown[] }
    expect(part.rules).toHaveLength(1)
    expect(part.observations).toHaveLength(1)
    expect((part.observations[0] as { location?: string }).location).toBe('卧室')
  })

  it('手机端重放创建与修复后本地可见', () => {
    const created = buildHabitObservation({
      id: 'h2',
      childId: 'c1',
      title: '垃圾没进桶',
      expectedAction: '捡起来扔进桶',
      weight: 2,
      at: AT
    })
    const ops: MobileOp[] = [
      { id: 'op1', kind: 'habit.create', payload: created },
      { id: 'op2', kind: 'habit.repair', payload: { id: 'h2', at: AT, autoApprove: true } }
    ]
    const parts = applyParts(emptyParts(), {}, ops)
    expect(parts.habits.observations).toHaveLength(1)
    expect(parts.habits.observations[0].status).toBe('repaired')
  })

  it('自证即通过关闭时修复转待确认，再修一次视为重复', () => {
    const created = buildHabitObservation({
      id: 'h3',
      childId: 'c1',
      title: '鞋子乱放',
      expectedAction: '放回鞋架',
      at: AT
    })
    const first = applyParts(emptyParts(), {}, [
      { id: 'op1', kind: 'habit.create', payload: created },
      { id: 'op2', kind: 'habit.repair', payload: { id: 'h3', at: AT, autoApprove: false } }
    ])
    expect(first.habits.observations[0].status).toBe('pending_confirm')
    const second = applyParts(first, {}, [
      { id: 'op3', kind: 'habit.repair', payload: { id: 'h3', at: AT, autoApprove: true } }
    ])
    expect(second.habits.observations[0].status).toBe('pending_confirm')
  })

  it('手机端加的家庭空间进共享清单并随 habit 分区下发', () => {
    const parts = applyParts(emptyParts(), {}, [
      { id: 'op1', kind: 'habit.room', payload: { name: '奶奶家' } },
      { id: 'op2', kind: 'habit.room', payload: { name: '奶奶家' } }
    ])
    // 重复提交同一空间不重复入清单
    expect(parts.habits.settings.rooms).toEqual(['奶奶家'])
    const data = emptyData({ settings: { ...emptyData().settings, habit: parts.habits.settings } })
    const part = buildPart(data, 'habits') as { settings: { rooms?: string[] } }
    expect(part.settings.rooms).toEqual(['奶奶家'])
  })

  it('合并时未下发的分区不覆盖本地习惯数据', () => {
    const parts = applyParts(emptyParts(), {
      meta: {
        children: [{ id: 'c1', name: '小芽', avatar: '🌱', color: '#ffb020', createdAt: AT }],
        activities: [],
        goals: [],
        rules: [],
        rewards: [],
        settings: {
          checkin: { enabled: false, weekdayStart: '18:00' },
          redeem: { enabled: false, weekdayStart: '18:00', weekdayEnd: '21:00' },
          epic: { showPinyin: true, speakRate: 1 }
        },
        hasParentPin: false,
        activeChildId: 'c1'
      }
    })
    expect(parts.habits.observations).toHaveLength(0)
  })
})
