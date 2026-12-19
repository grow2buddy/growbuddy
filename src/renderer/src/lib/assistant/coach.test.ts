import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData, Insight } from '@shared/types'
import { addDays, dateKey } from '@shared/ai/time'
import { consumeCoachFocus, openCoachCardFromNotification, selectCoachInsight } from './coach'
import type { CoachCardData } from '@shared/ai/coach/types'

const HOUR = 60 * 60 * 1000

/**
 * 假时钟锚点：同日、跨本地零点、逼近 24h 边界、跨年、远期各跑一遍。
 * 卡片时间一律按锚点相对推算，因此断言结果与真实时钟无关（旧用例写死
 * 2026-12-17T09:00Z 且不传 now，本地 17:00 之后必然转红）。
 */
const CLOCKS = [
  '2026-12-17T09:00:00.000Z',
  '2026-12-17T23:30:00.000Z',
  '2026-12-18T08:59:59.000Z',
  '2027-03-01T02:15:00.000Z',
  '2030-06-30T18:45:00.000Z'
]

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

function insight(id: string, date: string, at: string, coach: CoachCardData | null): Insight {
  return {
    id,
    childId: 'c1',
    kind: 'parentSuggestion',
    audience: 'parent',
    title: coach?.title ?? '',
    content: coach?.message ?? '',
    data: coach ? { coach } : undefined,
    date,
    at,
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

describe.each(CLOCKS)('今日动态教练卡片选择（假时钟 %s）', (clock) => {
  const clockMs = Date.parse(clock)
  const today = dateKey(new Date(clockMs))
  /** 相对假时钟的 ISO 时间，卡片时间不再写死 */
  const at = (hoursAgo: number): string => new Date(clockMs - hoursAgo * HOUR).toISOString()

  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(clockMs)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('教练、助手或 AI 关闭时都不出卡', () => {
    const base = data([insight('i1', today, at(2), card())])
    expect(selectCoachInsight(base, 'c1', today)?.id).toBe('i1')
    const coachOff = data([insight('i1', today, at(2), card())])
    coachOff.settings.assistant.coach.enabled = false
    expect(selectCoachInsight(coachOff, 'c1', today)).toBeNull()
    const aiOff = data([insight('i1', today, at(2), card())])
    aiOff.settings.ai.enabled = false
    expect(selectCoachInsight(aiOff, 'c1', today)).toBeNull()
    const assistantOff = data([insight('i1', today, at(2), card())])
    assistantOff.settings.assistant.enabled = false
    expect(selectCoachInsight(assistantOff, 'c1', today)).toBeNull()
  })

  it('状态以 data.coach.state 为准：关闭与稍后都隐藏', () => {
    const dismissed = data([insight('i1', today, at(2), card({ state: 'dismissed' }))])
    expect(selectCoachInsight(dismissed, 'c1', today)).toBeNull()
    const snoozed = data([
      insight('i1', today, at(2), card({ state: 'snoozed', snoozedUntil: addDays(today, 3) }))
    ])
    expect(selectCoachInsight(snoozed, 'c1', today)).toBeNull()
  })

  it('只展示 24 小时内的最新一张', () => {
    const old = data([insight('old', addDays(today, -2), at(48), card())])
    expect(selectCoachInsight(old, 'c1', today)).toBeNull()
    const latest = data([
      insight('a', addDays(today, -1), at(20), card()),
      insight('b', today, at(2), card({ state: 'opened' }))
    ])
    expect(selectCoachInsight(latest, 'c1', today)?.id).toBe('b')
    // 超过 24 小时即使还在「昨天」范围内也不展示
    expect(
      selectCoachInsight(data([insight('a', addDays(today, -1), at(25), card())]), 'c1', today)
    ).toBeNull()
  })

  it('通知点击卡片会先补 opened 并设置一次焦点 (B1)', () => {
    const source = data([insight('i1', today, at(2), card())])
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

describe('今日动态教练卡片选择（显式传入 now）', () => {
  const NOW = Date.parse('2026-12-17T10:00:00.000Z')
  const today = dateKey(new Date(NOW))
  const at = (msAgo: number): string => new Date(NOW - msAgo).toISOString()
  const item = (id: string, msAgo: number, coach = card()): Insight =>
    insight(id, dateKey(new Date(NOW - msAgo)), at(msAgo), coach)

  it('同日：显式 now 命中当天卡片', () => {
    const base = data([item('i1', 2 * HOUR)])
    expect(selectCoachInsight(base, 'c1', today, NOW)?.id).toBe('i1')
    const coachOff = data([item('i1', 2 * HOUR)])
    coachOff.settings.assistant.coach.enabled = false
    expect(selectCoachInsight(coachOff, 'c1', today, NOW)).toBeNull()
    const aiOff = data([item('i1', 2 * HOUR)])
    aiOff.settings.ai.enabled = false
    expect(selectCoachInsight(aiOff, 'c1', today, NOW)).toBeNull()
    const assistantOff = data([item('i1', 2 * HOUR)])
    assistantOff.settings.assistant.enabled = false
    expect(selectCoachInsight(assistantOff, 'c1', today, NOW)).toBeNull()
  })

  it('状态以 data.coach.state 为准：关闭与稍后都隐藏', () => {
    const dismissed = data([item('i1', 2 * HOUR, card({ state: 'dismissed' }))])
    expect(selectCoachInsight(dismissed, 'c1', today, NOW)).toBeNull()
    const snoozed = data([
      item('i1', 2 * HOUR, card({ state: 'snoozed', snoozedUntil: addDays(today, 3) }))
    ])
    expect(selectCoachInsight(snoozed, 'c1', today, NOW)).toBeNull()
  })

  it('只展示 24 小时内的最新一张', () => {
    const old = data([item('old', 48 * HOUR)])
    expect(selectCoachInsight(old, 'c1', today, NOW)).toBeNull()
    const latest = data([
      item('a', 20 * HOUR),
      item('b', 2 * HOUR, card({ state: 'opened' }))
    ])
    expect(selectCoachInsight(latest, 'c1', today, NOW)?.id).toBe('b')
    expect(selectCoachInsight(data([item('a', 25 * HOUR)]), 'c1', today, NOW)).toBeNull()
  })

  it('24 小时边界：恰好 24 小时仍展示，超过 1ms 不展示', () => {
    expect(selectCoachInsight(data([item('edge', 24 * HOUR)]), 'c1', today, NOW)?.id).toBe('edge')
    expect(selectCoachInsight(data([item('edge', 24 * HOUR + 1)]), 'c1', today, NOW)).toBeNull()
  })

  it('跨年：now 与卡片日期跨年时仍按 24 小时窗口判断', () => {
    const newYearNow = Date.parse('2027-01-01T12:00:00.000Z')
    const newYearToday = dateKey(new Date(newYearNow))
    const previousYear = insight(
      'ny',
      '2026-12-31',
      new Date(newYearNow - 13 * HOUR).toISOString(),
      card()
    )
    expect(selectCoachInsight(data([previousYear]), 'c1', newYearToday, newYearNow)?.id).toBe('ny')
  })
})
