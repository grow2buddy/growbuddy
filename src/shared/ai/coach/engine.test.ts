import { describe, expect, it } from 'vitest'
import type { AiChatResult, AppData, Checkin } from '../../types'
import { evaluateCoach, generateCoachCard } from './engine'
import { buildCoachCandidates } from './rules'
import { emptyCoachCounter, emptyCoachDay } from './stats'

function checkin(id: string, childId: string, date: string): Checkin {
  return { id, childId, activityId: 'a1', date, at: `${date}T19:00:00.000Z`, by: 'child' }
}

function data(): AppData {
  return {
    schemaVersion: 20,
    children: [
      { id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' },
      { id: 'c2', name: '小月', avatar: '🐰', color: 'pink', createdAt: '2026-01-01' }
    ],
    activities: [
      { id: 'a1', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 }
    ],
    checkins: [checkin('k1', 'c1', '2026-12-14'), checkin('k2', 'c2', '2026-12-14')],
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
    insights: [],
    habitRules: [],
    habitObservations: [],
    studyHomework: [],
    studyScores: [],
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

function candidateOf(source: AppData) {
  const candidates = buildCoachCandidates(source, 'c1', '2026-12-17')
  return candidates[0]
}

function legalOutput(childId: string): string {
  return JSON.stringify({
    message: '小满已经 3 天没有打卡，今晚先做阅读。',
    action: {
      type: 'task',
      title: '今晚先做阅读',
      steps: ['从阅读开始'],
      time: '19:30',
      childId
    },
    evidence: ['daysInactive', 'lastActivityName']
  })
}

describe('教练生成与评估', () => {
  it('没有模型时直接用本地模板，不改数字', async () => {
    const source = data()
    const candidate = candidateOf(source)
    const generation = await generateCoachCard({
      candidate,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z'
    })
    expect(generation.source).toBe('template')
    expect(generation.parseFail).toBe(false)
    expect(generation.modelCalls).toBe(0)
    expect(generation.card.message).toContain('3')
    expect(generation.card.title).toBe(candidate.title)
  })

  it('模型返回非法 JSON 时降级并记 parseFail', async () => {
    const source = data()
    const candidate = candidateOf(source)
    const generation = await generateCoachCard({
      candidate,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z',
      chat: async () => ({ ok: true, text: 'not json' })
    })
    expect(generation.parseFail).toBe(true)
    expect(generation.modelCalls).toBe(1)
    expect(generation.source).toBe('template')
  })

  it('合法模型输出写入卡片，保留模型来源', async () => {
    const source = data()
    const candidate = candidateOf(source)
    const generation = await generateCoachCard({
      candidate,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z',
      chat: async () => ({ ok: true, text: legalOutput('c1'), model: 'fake' }),
      otherChildNames: ['小月']
    })
    expect(generation.source).toBe('ai')
    expect(generation.card.message).toContain('3 天')
    expect(generation.card.evidence).toEqual(['daysInactive', 'lastActivityName'])
    expect(generation.card.model).toBe('fake')
  })

  it('模型抛错按模板兜底且不阻塞', async () => {
    const source = data()
    const candidate = candidateOf(source)
    const generation = await generateCoachCard({
      candidate,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z',
      chat: async () => {
        throw new Error('network')
      }
    })
    expect(generation.source).toBe('template')
    expect(generation.error).toBe('network')
    expect(generation.modelCalls).toBe(1)
  })

  it('教练或 AI 关闭时不评估', async () => {
    const source = data()
    source.settings.assistant.coach.enabled = false
    const off = await evaluateCoach({ data: source, today: '2026-12-17', now: '2026-12-17T09:00:00.000Z' })
    expect(off).toMatchObject({ skipped: true, reason: 'coach_off' })

    source.settings.assistant.coach.enabled = true
    source.settings.ai.enabled = false
    const aiOff = await evaluateCoach({ data: source, today: '2026-12-17', now: '2026-12-17T09:00:00.000Z' })
    expect(aiOff).toMatchObject({ skipped: true, reason: 'ai_off' })
  })

  it('同户最多 2 张卡，且每张卡只调用 1 次模型', async () => {
    const source = data()
    let calls = 0
    const result = await evaluateCoach({
      data: source,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z',
      chat: async (): Promise<AiChatResult> => {
        calls += 1
        return { ok: false, error: 'offline' }
      }
    })
    expect(result.skipped).toBe(false)
    expect(result.generations.length).toBe(2)
    expect(calls).toBe(2)
    expect(result.generations.every((item) => item.source === 'template')).toBe(true)
  })

  it('28 天曝光 ≥20 且零采纳的触发不再出卡，并回报 downranked', async () => {
    const source = data()
    const days = source.settings.assistant.coach.days
    for (let day = 1; day <= 16; day += 1) {
      const date = `2026-12-${String(day).padStart(2, '0')}`
      days[date] = {
        ...emptyCoachDay(),
        cards: { 'inactive_3d|c1': { ...emptyCoachCounter(), exposed: 2 } }
      }
    }
    const result = await evaluateCoach({
      data: source,
      today: '2026-12-17',
      now: '2026-12-17T09:00:00.000Z',
      chat: async (): Promise<AiChatResult> => ({ ok: false, error: 'offline' })
    })
    expect(result.skipped).toBe(false)
    expect(result.downranked).toContain('inactive_3d')
    expect(result.generations.every((item) => item.candidate.trigger !== 'inactive_3d')).toBe(true)
  })
})
