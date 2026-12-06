import { describe, expect, it } from 'vitest'
import type {
  Activity,
  AppData,
  Checkin
} from '@shared/types'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '@shared/study'
import { addDays } from '@shared/date'
import { buildChildProfile, slimProfile } from './profile'

const TODAY = '2026-12-06'
const KID = 'c1'

function activity(overrides: Partial<Activity>): Activity {
  return {
    id: 'a1',
    name: '阅读',
    emoji: '📖',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 1,
    ...overrides
  }
}

function checkin(overrides: Partial<Checkin>): Checkin {
  return {
    id: `chk-${Math.random()}`,
    childId: KID,
    activityId: 'a1',
    date: TODAY,
    at: `${TODAY}T09:00:00.000Z`,
    by: 'child',
    ...overrides
  }
}

function card(overrides: Partial<StudyKnowledgeCard>): StudyKnowledgeCard {
  return {
    id: 'k1',
    childId: KID,
    subject: '数学',
    name: '进位加法',
    due: TODAY,
    stability: 4,
    difficulty: 5,
    elapsedDays: 3,
    scheduledDays: 2,
    reps: 2,
    lapses: 2,
    state: 2,
    lastReview: TODAY,
    createdAt: TODAY,
    updatedAt: TODAY,
    ...overrides
  }
}

function homework(overrides: Partial<StudyHomework>): StudyHomework {
  return {
    id: 'h1',
    childId: KID,
    stage: 'lower',
    subject: '数学',
    title: '口算练习',
    date: TODAY,
    status: 'assigned',
    at: `${TODAY}T08:00:00.000Z`,
    by: 'child',
    createdAt: `${TODAY}T08:00:00.000Z`,
    updatedAt: `${TODAY}T08:00:00.000Z`,
    ...overrides
  }
}

function score(overrides: Partial<StudyScore>): StudyScore {
  return {
    id: 's1',
    childId: KID,
    stage: 'lower',
    subject: '数学',
    examName: '单元测',
    date: TODAY,
    score: 40,
    fullScore: 100,
    at: `${TODAY}T08:00:00.000Z`,
    by: 'parent',
    createdAt: `${TODAY}T08:00:00.000Z`,
    updatedAt: `${TODAY}T08:00:00.000Z`,
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [{ id: KID, name: '小满', avatar: '🐰', color: '#7ed0f0', createdAt: '2026-01-01' }],
    activities: [],
    goals: [],
    checkins: [],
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
    settings: {} as AppData['settings'],
    activeChildId: KID,
    ...overrides
  } as AppData
}

describe('buildChildProfile', () => {
  it('空数据返回数据不足的兜底画像', () => {
    const profile = buildChildProfile(null, KID, TODAY)
    expect(profile.stability.score).toBeNull()
    expect(profile.stability.level).toBe('insufficient')
    expect(profile.weaknesses).toHaveLength(0)
    expect(profile.interests).toHaveLength(0)
    expect(profile.recent.summary).toContain('积累数据')
  })

  it('近 14 天连续打卡判定为稳定', () => {
    const days = Array.from({ length: 14 }, (_, i) => addDays(TODAY, i - 13))
    const data = makeData({
      activities: [activity({})],
      checkins: days.map((date) => checkin({ date }))
    })
    const profile = buildChildProfile(data, KID, TODAY)
    expect(profile.stability.activeDays).toBe(14)
    expect(profile.stability.streak).toBe(14)
    expect(profile.stability.score).not.toBeNull()
    expect(profile.stability.level).toBe('stable')
    expect(profile.totals.checkins).toBe(14)
  })

  it('识别低掌握知识点与低分学科作为薄弱项', () => {
    const data = makeData({
      activities: [],
      checkins: [],
      studyKnowledge: [card({})],
      studyScores: [score({})],
      studyHomework: [homework({})]
    })
    const profile = buildChildProfile(data, KID, TODAY)
    const kinds = profile.weaknesses.map((w) => w.kind)
    expect(kinds).toContain('knowledge')
    expect(kinds).toContain('subject')
    // high 严重度排在 medium 之前
    const rank = { high: 0, medium: 1, low: 2 }
    const severities = profile.weaknesses.map((w) => rank[w.severity])
    expect(severities).toEqual([...severities].sort((a, b) => a - b))
  })

  it('按打卡类别与作品方向归纳兴趣偏好', () => {
    const data = makeData({
      activities: [
        activity({ id: 'a-read', category: 'reading', name: '阅读' }),
        activity({ id: 'a-code', category: 'create', type: 'work', group: 'code', name: '编程' })
      ],
      checkins: [
        checkin({ activityId: 'a-read', date: TODAY }),
        checkin({ activityId: 'a-read', date: addDays(TODAY, -1) }),
        checkin({ activityId: 'a-code', date: TODAY, images: [{ path: 'x.png', width: 1, height: 1, size: 1, mime: 'image/png' }] })
      ]
    })
    const profile = buildChildProfile(data, KID, TODAY)
    const labels = profile.interests.map((i) => i.label)
    expect(labels).toContain('阅读')
    expect(labels).toContain('编程')
  })

  it('近 7 天打卡多于前 7 天判定为上升', () => {
    const checkins: Checkin[] = []
    for (let i = 1; i <= 5; i += 1) checkins.push(checkin({ date: addDays(TODAY, -(i - 1)) }))
    for (let i = 8; i <= 8; i += 1) checkins.push(checkin({ date: addDays(TODAY, -i) }))
    const data = makeData({ activities: [activity({})], checkins })
    const profile = buildChildProfile(data, KID, TODAY)
    expect(profile.recent.checkins.current).toBe(5)
    expect(profile.recent.checkins.previous).toBe(1)
    expect(profile.recent.checkins.trend).toBe('up')
    expect(profile.recent.overall).toBe('up')
  })
})

describe('slimProfile', () => {
  it('截断薄弱项与兴趣条数，保留核心趋势', () => {
    const cards = Array.from({ length: 5 }, (_, i) =>
      card({ id: `k${i}`, name: `知识点${i}`, subject: '数学' })
    )
    const data = makeData({
      studyKnowledge: cards,
      activities: Array.from({ length: 5 }, (_, i) =>
        activity({ id: `a${i}`, name: `项目${i}`, category: i % 2 ? 'sport' : 'reading' })
      ),
      checkins: Array.from({ length: 5 }, (_, i) =>
        checkin({ activityId: `a${i}`, date: addDays(TODAY, -i) })
      )
    })
    const profile = buildChildProfile(data, KID, TODAY)
    const slim = slimProfile(profile)
    expect(slim.weaknesses.length).toBeLessThanOrEqual(3)
    expect(slim.interests.length).toBeLessThanOrEqual(4)
    expect(slim.recent.overall).toBe(profile.recent.overall)
  })
})
