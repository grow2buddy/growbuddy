import { describe, expect, it } from 'vitest'
import type { Activity, Checkin } from '../types'
import { buildBuddyDailySummary } from './summary'

const TODAY = '2026-12-30'

function activity(id: string, name: string, weeklyGoal = 3, archived = false): Activity {
  return {
    id,
    name,
    emoji: '🌱',
    category: 'habit',
    type: 'behavior',
    weeklyGoal,
    archived
  }
}

function checkin(activityId: string, date: string, extra: Partial<Checkin> = {}): Checkin {
  return {
    id: `${activityId}_${date}`,
    childId: 'c1',
    activityId,
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'child',
    ...extra
  }
}

describe('每日打卡总结', () => {
  const read = activity('read', '阅读', 3)
  const run = activity('run', '跳绳', 2)

  it('把今日、近期、对比和本周目标写成孩子能一眼扫完的几行', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      childName: '东东',
      activities: [read, run],
      checkins: [
        checkin('read', '2026-12-28'),
        checkin('read', '2026-12-29'),
        checkin('read', '2026-12-30'),
        checkin('run', '2026-12-27'),
        checkin('read', '2026-12-20')
      ]
    })

    expect(summary.stats).toMatchObject({
      todayDone: 1,
      todayTotal: 2,
      todayRemaining: 1,
      windowCheckins: 4,
      windowActiveDays: 4,
      previousCheckins: 1,
      delta: 3,
      streak: 4,
      weekGoalsMet: 1,
      weekGoalsTotal: 2
    })
    expect(summary.stats.best).toEqual({ name: '阅读', count: 3, streak: 3 })

    expect(summary.chat).toContain('东东，12 月 30 日 周三的小结')
    expect(summary.chat).toContain('今天完成 1/2，还剩 1 项。')
    expect(summary.chat).toContain('最近 7 天打卡 4 次，有 4 天来打卡，连着 4 天没断。')
    expect(summary.chat).toContain('「阅读」最稳：3 次，连着 3 天。')
    expect(summary.chat).toContain('比上一个 7 天多 3 次。')
    expect(summary.chat).toContain('本周已经有 1/2 项达标。')

    expect(summary.headline).toBe('今天 1/2，近 7 天 4 次')
    expect(summary.brief).toBe('今天还剩 1 项，7 天打卡 4 次。')
    expect(summary.speech).toBe('今天还剩 1 项。这 7 天打卡 4 次。比上周多 3 次。')
  })

  it('还没有打卡项目时只说明现状，不编造次数', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [],
      checkins: []
    })
    expect(summary.stats.todayTotal).toBe(0)
    expect(summary.chat).toContain('今天还没有打卡项目')
    expect(summary.chat).not.toContain('最稳')
    expect(summary.speech).toBe('今天还没有打卡项目。最近 7 天还没打卡，先挑一件开始吧。')
    expect(summary.brief).toBe('今天还没有打卡项目，7 天还没打卡。')
  })

  it('今天全部完成时播报改成完成口径', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [read, run],
      checkins: [checkin('read', '2026-12-30'), checkin('run', '2026-12-30')]
    })
    expect(summary.stats.todayRemaining).toBe(0)
    expect(summary.chat).toContain('今天的 2 项全部完成')
    expect(summary.brief).toBe('今天 2 项都完成啦，7 天打卡 2 次。')
    expect(summary.speech.startsWith('今天的 2 项都完成啦。')).toBe(true)
  })

  it('补签只修连续天数，不算真实打卡次数与最稳项目', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [read],
      checkins: [
        checkin('read', '2026-12-26', { repair: true }),
        checkin('read', '2026-12-27', { repair: true }),
        checkin('read', '2026-12-28'),
        checkin('read', '2026-12-29'),
        checkin('read', '2026-12-30')
      ]
    })
    expect(summary.stats.windowCheckins).toBe(3)
    expect(summary.stats.windowActiveDays).toBe(3)
    expect(summary.stats.best).toEqual({ name: '阅读', count: 3, streak: 3 })
    expect(summary.chat).toContain('最近 7 天打卡 3 次')
  })

  it('比上周少的时候不说「多」，也不出现负数', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [read],
      checkins: [
        checkin('read', '2026-12-29'),
        checkin('read', '2026-12-18'),
        checkin('read', '2026-12-19'),
        checkin('read', '2026-12-20')
      ]
    })
    expect(summary.stats.delta).toBe(-2)
    expect(summary.chat).toContain('比上一个 7 天少 2 次，慢慢来也行。')
    expect(summary.speech).toContain('比上周少 2 次。')
  })

  it('次数相同时按连续天数挑最稳的一项，结果稳定', () => {
    const a = activity('a', '练字', 3)
    const b = activity('b', '口算', 3)
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [a, b],
      checkins: [checkin('a', '2026-12-27'), checkin('a', '2026-12-28'), checkin('b', '2026-12-29'), checkin('b', '2026-12-30')]
    })
    expect(summary.stats.best?.name).toBe('口算')
    expect(summary.stats.best?.streak).toBe(2)
  })

  it('别的孩子的打卡不计入本人总结', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [read],
      checkins: [
        checkin('read', '2026-12-30'),
        { ...checkin('read', '2026-12-30'), id: 'other', childId: 'c2' }
      ]
    })
    expect(summary.stats.windowCheckins).toBe(1)
    expect(summary.stats.todayDone).toBe(1)
  })

  it('归档项目不出现在今日与最稳项目里', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: TODAY,
      activities: [read, activity('old', '旧项目', 1, true)],
      checkins: [checkin('old', '2026-12-30'), checkin('old', '2026-12-29')]
    })
    expect(summary.stats.todayTotal).toBe(1)
    expect(summary.stats.best).toBeNull()
  })
})
