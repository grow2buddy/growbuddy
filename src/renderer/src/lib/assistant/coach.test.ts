import { describe, expect, it } from 'vitest'
import type { AppData, Insight } from '@shared/types'
import { consumeCoachFocus, openCoachCardFromNotification, selectCoachInsight } from './coach'
import type { CoachCardData } from '@shared/ai/coach/types'

function card(overrides: Partial<CoachCardData> = {}): CoachCardData {
  return {
    trigger: 'inactive_3d',
    state: 'unread',
    title: '已经 3 天没有打卡',
    message: '今晚先做阅读',
    action: { type: 'task', title: '今晚先做阅读', steps: [], time: '19:30', childId: 'c1' },
    facts: {
      childId: 'c1',
      childName: '小满',
      trigger: 'inactive_3d',
      daysInactive: 3,
      dataDate: '2026-12-17'
    },
    evidence: ['daysInactive'],
    source: 'ai',
    createdAt: '2026-12-17T09:00:00.000Z',
    dataDate: '2026-12-17',
    ...overrides
  }
}

function insight(id: string, date: string, coach: CoachCardData | null): Insight {
  return {
    id,
    childId: 'c1',
    kind: 'parentSuggestion',
    audience: 'parent',
    title: coach?.title ?? '',
    content: coach?.message ?? '',
    data: coach ? { coach } : undefined,
    date,
    at: `${date}T09:00:00.000Z`,
    read: false,
    dismissed: false
  }
}

function data(insights: Insight[] = []): AppData {
  return {
    schemaVersion: 20,
    children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' }],
    activities: [],
    checkins: [],
    goals: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights,
    settings: {
      assistant: {
        enabled: true,
        reminders: [],
        chatMessages: [],
        coach: {
          enabled: true,
          notify: true,
          lastEvaluateSlot: '',
          lastNotifyDate: '',
          days: {},
          events: []
        }
      },
      ai: { enabled: true, activeProviderId: 'p1', model: 'm', visionModel: '', temperature: 0.4, maxTokens: 300 }
    },
    activeChildId: 'c1'
  } as unknown as AppData
}

describe('今日动态教练卡片选择', () => {
  // 固定时钟：卡片的 24 小时窗口按真实时间判定，测试不能跟着运行日期漂
  const NOW = Date.parse('2026-12-17T10:00:00.000Z')

  it('教练、助手或 AI 关闭时都不出卡', () => {
    const base = data([insight('i1', '2026-12-17', card())])
    expect(selectCoachInsight(base, 'c1', '2026-12-17', NOW)?.id).toBe('i1')
    const coachOff = data([insight('i1', '2026-12-17', card())])
    coachOff.settings.assistant.coach.enabled = false
    expect(selectCoachInsight(coachOff, 'c1', '2026-12-17', NOW)).toBeNull()
    const aiOff = data([insight('i1', '2026-12-17', card())])
    aiOff.settings.ai.enabled = false
    expect(selectCoachInsight(aiOff, 'c1', '2026-12-17', NOW)).toBeNull()
    const assistantOff = data([insight('i1', '2026-12-17', card())])
    assistantOff.settings.assistant.enabled = false
    expect(selectCoachInsight(assistantOff, 'c1', '2026-12-17', NOW)).toBeNull()
  })

  it('状态以 data.coach.state 为准：关闭与稍后都隐藏', () => {
    const dismissed = data([insight('i1', '2026-12-17', card({ state: 'dismissed' }))])
    expect(selectCoachInsight(dismissed, 'c1', '2026-12-17', NOW)).toBeNull()
    const snoozed = data([
      insight('i1', '2026-12-17', card({ state: 'snoozed', snoozedUntil: '2026-12-20' }))
    ])
    expect(selectCoachInsight(snoozed, 'c1', '2026-12-17', NOW)).toBeNull()
  })

  it('只展示 24 小时内的最新一张', () => {
    const old = data([insight('old', '2026-12-15', card())])
    expect(selectCoachInsight(old, 'c1', '2026-12-17', NOW)).toBeNull()
    const latest = data([
      insight('a', '2026-12-16', card()),
      insight('b', '2026-12-17', card({ state: 'opened' }))
    ])
    expect(selectCoachInsight(latest, 'c1', '2026-12-17', NOW)?.id).toBe('b')
    // 超过 24 小时即使还是「昨天」也不展示
    expect(
      selectCoachInsight(
        data([insight('a', '2026-12-16', card())]),
        'c1',
        '2026-12-17',
        Date.parse('2026-12-17T10:00:00.000Z')
      )
    ).toBeNull()
  })

  it('通知点击卡片会先补 opened 并设置一次焦点 (B1)', () => {
    const source = data([insight('i1', '2026-12-17', card())])
    const calls: string[] = []
    const ok = openCoachCardFromNotification('i1', source, {
      coachCardEvent: (insightId, event, via) => calls.push(`${insightId}:${event}:${via}`)
    })
    expect(ok).toBe(true)
    expect(calls).toEqual(['i1:opened:notification'])
    // 焦点只消费一次，卡片滚到位后即清空
    expect(consumeCoachFocus('i1')).toBe(true)
    expect(consumeCoachFocus('i1')).toBe(false)
    expect(
      openCoachCardFromNotification('missing', source, {
        coachCardEvent: () => calls.push('missing')
      })
    ).toBe(false)
  })
})

