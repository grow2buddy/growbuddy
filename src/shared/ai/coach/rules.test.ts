import { describe, expect, it } from 'vitest'
import type { AppData, Checkin } from '../../types'
import { buildCoachCandidates, pickDailyCards } from './rules'

function checkin(
  id: string,
  childId: string,
  date: string,
  activityId = 'a1'
): Checkin {
  return {
    id,
    childId,
    activityId,
    date,
    at: `${date}T19:00:00.000Z`,
    by: 'child'
  }
}

function baseData(): AppData {
  return {
    schemaVersion: 20,
    children: [
      { id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' },
      { id: 'c2', name: '小月', avatar: '🐰', color: 'pink', createdAt: '2026-01-01' }
    ],
    activities: [
      {
        id: 'a1',
        name: '阅读',
        emoji: '📖',
        category: 'reading',
        type: 'behavior',
        weeklyGoal: 5
      }
    ],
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

function dates(count: number, end: string, childId = 'c1', activityId = 'a1'): Checkin[] {
  const list: Checkin[] = []
  let cursor = end
  for (let index = 0; index < count; index += 1) {
    list.push(checkin(`k${index}`, childId, cursor, activityId))
    const [y, m, d] = cursor.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    date.setDate(date.getDate() - 1)
    cursor = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`
  }
  return list
}

describe('教练触发规则', () => {
  it('连续 3 天没打卡触发 inactive_3d，2 天不触发', () => {
    const data = baseData()
    data.checkins = [checkin('k1', 'c1', '2026-12-14')]
    const hit = buildCoachCandidates(data, 'c1', '2026-12-17')
    const candidate = hit.find((item) => item.trigger === 'inactive_3d')
    expect(candidate?.facts.daysInactive).toBe(3)
    expect(candidate?.priority).toBe(1)
    expect(candidate?.allowedActions).toEqual(['task'])

    data.checkins = [checkin('k1', 'c1', '2026-12-15')]
    const miss = buildCoachCandidates(data, 'c1', '2026-12-17')
    expect(miss.some((item) => item.trigger === 'inactive_3d')).toBe(false)
  })

  it('没有任何历史打卡时不触发任何规则', () => {
    const data = baseData()
    expect(buildCoachCandidates(data, 'c1', '2026-12-17')).toEqual([])
  })

  it('本周剩余 ≤2 天且完成不足时触发 weekly_goal_at_risk', () => {
    const data = baseData()
    data.checkins = [
      checkin('k1', 'c1', '2026-12-15'),
      checkin('k2', 'c1', '2026-12-16')
    ]
    const hit = buildCoachCandidates(data, 'c1', '2026-12-19')
    const candidate = hit.find((item) => item.trigger === 'weekly_goal_at_risk')
    expect(candidate?.facts.missing).toBe(3)
    expect(candidate?.facts.remainingDays).toBe(2)
    expect(candidate?.title).toContain('还差 3 次')

    // 周五还剩 3 天，不触发
    const miss = buildCoachCandidates(data, 'c1', '2026-12-18')
    expect(miss.some((item) => item.trigger === 'weekly_goal_at_risk')).toBe(false)
  })

  it('连续两周不到目标 50% 时触发 goal_too_high', () => {
    const data = baseData()
    data.checkins = [
      checkin('k1', 'c1', '2026-12-01'),
      checkin('k2', 'c1', '2026-12-02'),
      checkin('k3', 'c1', '2026-12-08'),
      checkin('k4', 'c1', '2026-12-09')
    ]
    const hit = buildCoachCandidates(data, 'c1', '2026-12-17')
    const candidate = hit.find((item) => item.trigger === 'goal_too_high')
    expect(candidate?.facts.donePrev2).toBe(2)
    expect(candidate?.facts.donePrev1).toBe(2)
    expect(candidate?.allowedActions).toEqual(['none'])

    // 其中一周达到 3 次（>50%），不触发
    data.checkins.push(checkin('k5', 'c1', '2026-12-10'))
    const miss = buildCoachCandidates(data, 'c1', '2026-12-17')
    expect(miss.some((item) => item.trigger === 'goal_too_high')).toBe(false)
  })

  it('连续两周 ≥90% 且连续 14 天才触发 goal_too_low_or_streak', () => {
    const data = baseData()
    data.activities[0].weeklyGoal = 3
    data.checkins = dates(15, '2026-12-17')
    const hit = buildCoachCandidates(data, 'c1', '2026-12-17')
    const candidate = hit.find((item) => item.trigger === 'goal_too_low_or_streak')
    expect(candidate?.facts.streakDays).toBe(15)

    data.checkins = dates(13, '2026-12-17')
    const miss = buildCoachCandidates(data, 'c1', '2026-12-17')
    expect(miss.some((item) => item.trigger === 'goal_too_low_or_streak')).toBe(false)
  })

  it('14 天内同一公约修复 ≥3 次触发 repair_repeat', () => {
    const data = baseData()
    const base = {
      childId: 'c1',
      ruleId: 'rule_socks',
      batchId: undefined,
      kind: 'reminder' as const,
      sceneId: 'socks',
      title: '袜子放进脏衣篮',
      expectedAction: '脱下来放进篮子',
      weight: 1 as const,
      repairDeadline: '2026-12-17T22:00:00.000Z',
      childVisible: true,
      createdAt: '2026-12-15T10:00:00.000Z',
      updatedAt: '2026-12-15T10:00:00.000Z'
    }
    data.habitObservations = ['2026-12-10', '2026-12-13', '2026-12-16'].map((date, index) => ({
      ...base,
      id: `obs${index}`,
      at: `${date}T10:00:00.000Z`,
      date,
      status: 'repaired' as const,
      repairedAt: `${date}T11:00:00.000Z`
    }))
    const hit = buildCoachCandidates(data, 'c1', '2026-12-17')
    const candidate = hit.find((item) => item.trigger === 'repair_repeat')
    expect(candidate?.facts.repairCount).toBe(3)
    expect(candidate?.allowedActions).toEqual(['reminder'])

    data.habitObservations = data.habitObservations.slice(0, 2)
    const miss = buildCoachCandidates(data, 'c1', '2026-12-17')
    expect(miss.some((item) => item.trigger === 'repair_repeat')).toBe(false)
  })

  it('学科完成率近两周下降 ≥10% 触发 study_decline，9% 不触发', () => {
    const data = baseData()
    const homework = (id: string, date: string, status: 'done' | 'assigned'): never =>
      ({
        id,
        childId: 'c1',
        stage: 'middle',
        subject: '数学',
        title: '口算',
        date,
        status,
        at: `${date}T18:00:00.000Z`,
        by: 'child',
        createdAt: `${date}T18:00:00.000Z`,
        updatedAt: `${date}T18:00:00.000Z`
      }) as never
    data.studyHomework = [
      homework('h1', '2026-12-01', 'done'),
      homework('h2', '2026-12-02', 'done'),
      homework('h3', '2026-12-08', 'done'),
      homework('h4', '2026-12-08', 'assigned'),
      homework('h5', '2026-12-09', 'assigned'),
      homework('h6', '2026-12-09', 'assigned'),
      homework('h7', '2026-12-10', 'assigned'),
      homework('h8', '2026-12-10', 'assigned'),
      homework('h9', '2026-12-11', 'assigned'),
      homework('h10', '2026-12-11', 'assigned'),
      homework('h11', '2026-12-12', 'assigned')
    ]
    const hit = buildCoachCandidates(data, 'c1', '2026-12-17')
    const candidate = hit.find((item) => item.trigger === 'study_decline')
    expect(candidate?.facts.previousValue).toBe(100)
    expect(candidate?.facts.currentValue).toBe(11)
    expect(candidate?.facts.declinePct).toBe(89)

    // 只下降 8%（100 → 92）不触发
    const mild = baseData()
    mild.studyHomework = [
      homework('m1', '2026-12-01', 'done'),
      homework('m2', '2026-12-02', 'done'),
      ...Array.from({ length: 12 }, (_, index) =>
        homework(
          `m${index + 3}`,
          `2026-12-${String(8 + Math.floor(index / 2)).padStart(2, '0')}`,
          index < 11 ? 'done' : 'assigned'
        )
      )
    ]
    const noHit = buildCoachCandidates(mild, 'c1', '2026-12-17')
    expect(noHit.some((item) => item.trigger === 'study_decline')).toBe(false)
  })

  it('连续 14 天触发 milestone；累计跨过 100 次也触发', () => {
    const data = baseData()
    data.checkins = dates(14, '2026-12-17')
    const streak = buildCoachCandidates(data, 'c1', '2026-12-17').find(
      (item) => item.trigger === 'milestone'
    )
    expect(streak?.facts.streakDays).toBe(14)

    const hundred = baseData()
    hundred.checkins = Array.from({ length: 100 }, (_, index) =>
      checkin(`k${index}`, 'c1', '2026-12-17')
    )
    const total = buildCoachCandidates(hundred, 'c1', '2026-12-17').find(
      (item) => item.trigger === 'milestone'
    )
    expect(total?.facts.totalCheckins).toBe(100)
    expect(total?.title).toContain('100')
  })

  it('同户两个孩子的候选最多取 2 张，且每个孩子 1 张', () => {
    const data = baseData()
    data.checkins = [
      checkin('k1', 'c1', '2026-12-14'),
      checkin('k2', 'c2', '2026-12-14'),
      checkin('k3', 'c1', '2026-12-19', 'a1')
    ]
    const perChild = ['c1', 'c2'].map((childId) =>
      buildCoachCandidates(data, childId, '2026-12-19')
    )
    const picked = pickDailyCards(perChild)
    expect(picked.length).toBeLessThanOrEqual(2)
    expect(new Set(picked.map((item) => item.facts.childId)).size).toBe(picked.length)
  })
})
