import { describe, expect, it } from 'vitest'
import type { AppData } from '../types'
import { buildAssistantNudges } from './nudge'

function data(overrides: Partial<AppData> = {}): AppData {
  const base = {
    schemaVersion: 20,
    children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' }],
    activities: [
      { id: 'a1', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 }
    ],
    checkins: [],
    settings: {
      assistant: {
        enabled: true,
        reminders: [],
        schoolReminder: { enabled: false, time: '07:20', city: '杭州', weekdays: [1, 2, 3, 4, 5], customItems: [] }
      },
      ai: { enabled: true, activeProviderId: 'p1', model: 'm', visionModel: '', temperature: 0.4, maxTokens: 1200 }
    },
    activeChildId: 'c1'
  }
  return { ...base, ...overrides } as unknown as AppData
}

describe('小芽本地建议', () => {
  it('近 3 天没有打卡时提示重新开始', () => {
    const nudges = buildAssistantNudges(data(), 'c1', '2026-11-16')
    expect(nudges.some((item) => item.id === 'inactive')).toBe(true)
    expect(nudges[0].prompt).toContain('小任务')
  })

  it('今天有打卡时不再提示不活跃', () => {
    const base = data()
    const nudges = buildAssistantNudges(
      {
        ...base,
        checkins: [
          {
            id: 'k1',
            childId: 'c1',
            activityId: 'a1',
            date: '2026-11-16',
            at: '2026-11-16T19:00:00.000Z',
            by: 'child',
            note: '',
            images: [],
            shared: false
          }
        ],
        settings: {
          ...base.settings,
          assistant: {
            ...base.settings.assistant,
            reminders: [
              {
                id: 'rem1',
                title: '阅读',
                emoji: '📚',
                childId: null,
                times: ['19:00'],
                weekdays: null,
                channel: 'system',
                enabled: true,
                createdAt: '2026-11-01T00:00:00.000Z'
              }
            ]
          }
        }
      },
      'c1',
      '2026-11-16'
    )
    expect(nudges.some((item) => item.id === 'inactive')).toBe(false)
    expect(nudges.some((item) => item.id === 'reminder_off')).toBe(false)
  })

  it('周末周目标未达成时提示剩余缺口', () => {
    const nudges = buildAssistantNudges(data(), 'c1', '2026-11-15')
    const goal = nudges.find((item) => item.id === 'goal_a1')
    expect(goal?.title).toContain('还差 5 次')
  })

  it('未启用 AI 时给出设置提示且最多 3 条', () => {
    const base = data()
    const nudges = buildAssistantNudges(
      {
        ...base,
        settings: {
          ...base.settings,
          ai: { ...base.settings.ai, enabled: false, activeProviderId: '' }
        }
      },
      'c1',
      '2026-11-16'
    )
    expect(nudges).toHaveLength(3)
    expect(nudges.some((item) => item.id === 'ai_off')).toBe(true)
  })
})
