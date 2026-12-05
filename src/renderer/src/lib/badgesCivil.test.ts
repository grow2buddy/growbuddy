import { describe, expect, it } from 'vitest'
import type { AppData, HabitObservation } from '@shared/types'
import { getBadgeProgress, syncAwards } from './badges'
import { DEFAULT_SETTINGS } from './seed'

const KID = 'child_civil'

function civilObs(id: string, date: string): HabitObservation {
  return {
    id,
    childId: KID,
    kind: 'civil',
    sceneId: 'home',
    title: '主动把鞋摆整齐',
    expectedAction: '继续保持',
    weight: 1,
    at: `${date}T09:00:00.000Z`,
    date,
    status: 'logged',
    repairDeadline: `${date}T21:00:00.000Z`,
    createdAt: `${date}T09:00:00.000Z`,
    updatedAt: `${date}T09:00:00.000Z`
  }
}

function base(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 9,
    children: [{ id: KID, name: '小满', avatar: '🐰', color: '#7ed0f0', createdAt: '2026-01-01' }],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [
      {
        id: 'rule_habit_civil_20',
        name: '文明小标兵',
        emoji: '🌟',
        description: '累计 20 个文明瞬间',
        type: 'habitCivil',
        threshold: 20,
        tier: 'bronze',
        enabled: true
      }
    ],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: { ...DEFAULT_SETTINGS },
    activeChildId: KID,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    habitRules: [],
    habitObservations: [],
    ...overrides
  } as AppData
}

describe('文明瞬间勋章', () => {
  it('只数文明瞬间，进度按累计次数算', () => {
    const data = base({
      habitObservations: [civilObs('o1', '2026-12-01'), civilObs('o2', '2026-12-02')]
    })
    const progress = getBadgeProgress(data, KID).find((item) => item.rule.id === 'rule_habit_civil_20')!
    expect(progress.current).toBe(2)
    expect(progress.target).toBe(20)
    expect(progress.earned).toBe(false)
  })

  it('累计到 20 次时 syncAwards 发勋章，且只发一次', () => {
    const observations = Array.from({ length: 20 }, (_, index) =>
      civilObs(`o${index}`, `2026-12-${String((index % 28) + 1).padStart(2, '0')}`)
    )
    const synced = syncAwards(base({ habitObservations: observations }))
    expect(synced.newAwards.some((award) => award.ruleId === 'rule_habit_civil_20')).toBe(true)
    const again = syncAwards({ ...synced.data, habitObservations: [...observations, civilObs('o21', '2026-12-05')] })
    expect(again.newAwards.some((award) => award.ruleId === 'rule_habit_civil_20')).toBe(false)
  })
})
