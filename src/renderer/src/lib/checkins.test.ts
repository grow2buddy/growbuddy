import { describe, expect, it } from 'vitest'
import type { AppData, BadgeAward, BadgeRule, Checkin, Goal } from '@shared/types'
import { undoCheckinInData } from './checkins'
import { balanceOf, calibrateBadges, syncAwards } from './badges'
import { DEFAULT_SETTINGS } from './seed'

const CHILD_ID = 'child_1'
const ACTIVITY_ID = 'act_read'
const DATE = '2026-11-15'
const NOW = '2026-11-15T09:00:00.000Z'

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'chk_1',
    childId: CHILD_ID,
    activityId: ACTIVITY_ID,
    date: DATE,
    at: NOW,
    by: 'child',
    ...overrides
  }
}

function makeGoal(overrides: Partial<Goal> = {}): Goal {
  return {
    id: 'goal_1',
    childId: CHILD_ID,
    name: '读 10 本书',
    category: 'reading',
    startDate: '2026-11-01',
    endDate: '2026-12-01',
    target: 10,
    unit: '本',
    progress: 3,
    status: 'active',
    boundActivityId: ACTIVITY_ID,
    stepPerCheckin: 1,
    createdAt: NOW,
    updatedAt: NOW,
    history: [
      { id: 'gp_1', at: 1, date: '2026-11-13', amount: 1, by: 'checkin' },
      { id: 'gp_2', at: 2, date: '2026-11-14', amount: 1, by: 'parent' },
      { id: 'gp_3', at: 3, date: DATE, amount: 1, by: 'checkin' }
    ],
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 1,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: NOW }],
    activities: [],
    goals: [],
    checkins: [makeCheckin()],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: {
      parentPin: '1234',
      autoLaunch: false,
      parent: { idleMinutes: 0 },
      checkin: { enabled: false, weekdayStart: '18:00' },
      epic: { showPinyin: true, speakRate: 0.9 },
      display: {
        enabled: false,
        weekdayStart: '19:00',
        holidayAllDay: false,
        holidays: [],
        idleMinutes: 0,
        carouselSeconds: 0,
        exitHoldSeconds: 3
      },
      tvCast: DEFAULT_SETTINGS.tvCast,
      tvClient: DEFAULT_SETTINGS.tvClient,
      mi: {
        enabled: false,
        deviceId: '',
        deviceName: '',
        reminderEnabled: false,
        reminderTimes: [],
        announceCheckin: false,
        announceBadge: false,
        announceGoal: false,
        announceRedeem: false
      },
      timer: { warnMinutes: 0, announce: false, autoOffTv: false, autoCast: false, tvDeviceId: '', tvDeviceName: '' },
      redeem: { enabled: false, weekdayStart: '16:30', weekdayEnd: '21:30' },
      assistant: DEFAULT_SETTINGS.assistant,
      ai: DEFAULT_SETTINGS.ai,
      hardware: DEFAULT_SETTINGS.hardware
    },
    activeChildId: CHILD_ID,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    ...overrides
  }
}

describe('undoCheckinInData', () => {
  it('记录不存在时返回 null', () => {
    expect(undoCheckinInData(makeData(), 'chk_missing')).toBeNull()
  })

  it('删除指定打卡，保留其他打卡记录', () => {
    const other = makeCheckin({ id: 'chk_2', date: '2026-11-14' })
    const result = undoCheckinInData(makeData({ checkins: [makeCheckin(), other] }), 'chk_1')
    expect(result).not.toBeNull()
    expect(result?.removed.id).toBe('chk_1')
    expect(result?.data.checkins).toEqual([other])
  })

  it('回退绑定目标的打卡进度并移除对应的进度记录', () => {
    const result = undoCheckinInData(makeData({ goals: [makeGoal()] }), 'chk_1')
    const goal = result?.data.goals[0]
    expect(goal?.progress).toBe(2)
    expect(goal?.history.map((entry) => entry.id)).toEqual(['gp_1', 'gp_2'])
    expect(result?.rollbackGoals).toEqual(['读 10 本书'])
  })

  it('不修改过期日期或其他日期的进度记录', () => {
    const goal = makeGoal({ progress: 1, history: [{ id: 'gp_old', at: 1, date: '2026-11-10', amount: 1, by: 'checkin' }] })
    const result = undoCheckinInData(makeData({ goals: [goal] }), 'chk_1')
    expect(result?.data.goals[0].progress).toBe(1)
    expect(result?.data.goals[0].history).toHaveLength(1)
    expect(result?.rollbackGoals).toEqual([])
  })

  it('已完成目标不自动回退进度', () => {
    const goal = makeGoal({ status: 'done', progress: 10 })
    const result = undoCheckinInData(makeData({ goals: [goal] }), 'chk_1')
    expect(result?.data.goals[0]).toEqual(goal)
    expect(result?.rollbackGoals).toEqual([])
  })

  it('删除打卡写扣除审计，余额只扣一次且重复删除不重复扣', () => {
    const rule: BadgeRule = {
      id: 'rule_read',
      name: '阅读达人',
      emoji: '🏅',
      description: '读一次',
      type: 'total',
      threshold: 1,
      tier: 'bronze',
      enabled: true
    }
    const award: BadgeAward = {
      id: 'award_read',
      childId: CHILD_ID,
      ruleId: rule.id,
      date: DATE,
      at: NOW,
      level: 1,
      medals: 10
    }
    const data = makeData({
      activities: [
        { id: ACTIVITY_ID, name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 1 }
      ],
      rules: [rule],
      awards: [award]
    })
    expect(balanceOf(data, CHILD_ID).balance).toBe(10)

    const result = undoCheckinInData(data, 'chk_1')!
    expect(result.revoked.map((item) => item.id)).toEqual(['award_read'])
    expect(balanceOf(result.data, CHILD_ID).balance).toBe(0)
    const audit = result.data.medalAdjustments.find((item) => item.kind === 'deduction')
    expect(audit).toMatchObject({
      amount: -10,
      sourceId: 'chk_1',
      ruleId: 'rule_read',
      occurredAt: NOW
    })

    expect(undoCheckinInData(result.data, 'chk_1')).toBeNull()
    expect(
      result.data.medalAdjustments.filter((item) => item.kind === 'deduction')
    ).toHaveLength(1)
    expect(balanceOf(result.data, CHILD_ID).balance).toBe(0)
  })

  it('删除后重新添加同一条打卡，不按同一规则再次发奖', () => {
    const rule: BadgeRule = {
      id: 'rule_read',
      name: '阅读达人',
      emoji: '🏅',
      description: '读一次',
      type: 'total',
      threshold: 1,
      tier: 'bronze',
      enabled: true
    }
    const data = makeData({
      activities: [
        { id: ACTIVITY_ID, name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 1 }
      ],
      rules: [rule],
      awards: [
        {
          id: 'award_read',
          childId: CHILD_ID,
          ruleId: rule.id,
          date: DATE,
          at: NOW,
          level: 1,
          medals: 10
        }
      ]
    })
    const removed = undoCheckinInData(data, 'chk_1')!
    const readded: AppData = { ...removed.data, checkins: [makeCheckin()] }

    const guarded = syncAwards(readded, ['chk_1'])
    expect(guarded.newAwards).toHaveLength(0)
    // 启动校准也要认这条墓碑，不能绕过删除审计重新发奖
    expect(calibrateBadges(readded).added).toHaveLength(0)
    // 不带来源 id 时会重新发奖，证明防刷依赖删除时写入的 sourceId
    expect(syncAwards(readded).newAwards).toHaveLength(1)
  })

  it('只回退同一孩子且绑定该项目的目标', () => {
    const otherChildGoal = makeGoal({ id: 'goal_other_child', childId: 'child_2' })
    const otherActivityGoal = makeGoal({ id: 'goal_other_activity', boundActivityId: 'act_sport' })
    const result = undoCheckinInData(
      makeData({ goals: [makeGoal(), otherChildGoal, otherActivityGoal] }),
      'chk_1'
    )
    expect(result?.data.goals[1]).toEqual(otherChildGoal)
    expect(result?.data.goals[2]).toEqual(otherActivityGoal)
    expect(result?.rollbackGoals).toHaveLength(1)
  })

  it('进度回退不会低于 0', () => {
    const goal = makeGoal({ progress: 0, history: [{ id: 'gp_zero', at: 0, date: DATE, amount: 2, by: 'checkin' }] })
    const result = undoCheckinInData(makeData({ goals: [goal] }), 'chk_1')
    expect(result?.data.goals[0].progress).toBe(0)
  })

  it('作品打卡的图片信息随记录一起返回，便于清理文件', () => {
    const images = [{ path: 'works/a.png', width: 100, height: 80, size: 2048, mime: 'image/png' }]
    const result = undoCheckinInData(makeData({ checkins: [makeCheckin({ images })] }), 'chk_1')
    expect(result?.removed.images).toEqual(images)
  })
})

describe('撤销后同步收回勋章', () => {
  const totalRule: BadgeRule = {
    id: 'rule_total_2',
    name: '两连打卡',
    emoji: '🌱',
    description: '累计打卡 2 次',
    type: 'total',
    threshold: 2,
    tier: 'bronze',
    enabled: true
  }

  const award: BadgeAward = {
    id: 'award_1',
    childId: CHILD_ID,
    ruleId: totalRule.id,
    date: DATE,
    at: NOW,
    level: 1,
    medals: 1
  }

  it('撤销后不再满足条件时收回勋章', () => {
    const checkins = [makeCheckin({ id: 'chk_1' }), makeCheckin({ id: 'chk_2', date: '2026-11-14' })]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [totalRule], awards: [award] }),
      'chk_1'
    )
    expect(result?.revoked).toEqual([award])
    expect(result?.data.awards).toEqual([])
  })

  it('撤销后仍满足条件时保留勋章', () => {
    const checkins = [
      makeCheckin({ id: 'chk_1' }),
      makeCheckin({ id: 'chk_2', date: '2026-11-14' }),
      makeCheckin({ id: 'chk_3', date: '2026-11-13' })
    ]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [totalRule], awards: [award] }),
      'chk_1'
    )
    expect(result?.revoked).toEqual([])
    expect(result?.data.awards).toEqual([award])
  })

  it('停用规则的勋章保留', () => {
    const result = undoCheckinInData(
      makeData({ rules: [{ ...totalRule, enabled: false }], awards: [award] }),
      'chk_1'
    )
    expect(result?.revoked).toEqual([])
    expect(result?.data.awards).toEqual([award])
  })

  it('撤销后续打卡不会误伤更早完成的连续勋章', () => {
    const streakRule: BadgeRule = {
      ...totalRule,
      id: 'rule_streak_3',
      name: '连续三天',
      type: 'streak',
      threshold: 3
    }
    const streakAward: BadgeAward = { ...award, ruleId: streakRule.id, date: '2026-11-13' }
    const checkins = [
      makeCheckin({ id: 'chk_11', date: '2026-11-11' }),
      makeCheckin({ id: 'chk_12', date: '2026-11-12' }),
      makeCheckin({ id: 'chk_13', date: '2026-11-13' }),
      makeCheckin({ id: 'chk_15', date: '2026-11-15' })
    ]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [streakRule], awards: [streakAward] }),
      'chk_15'
    )
    expect(result?.revoked).toEqual([])
    expect(result?.data.awards).toEqual([streakAward])
  })

  it('撤销连续记录中的一天时收回对应连续勋章', () => {
    const streakRule: BadgeRule = {
      ...totalRule,
      id: 'rule_streak_3',
      name: '连续三天',
      type: 'streak',
      threshold: 3
    }
    const streakAward: BadgeAward = { ...award, ruleId: streakRule.id, date: '2026-11-13' }
    const checkins = [
      makeCheckin({ id: 'chk_11', date: '2026-11-11' }),
      makeCheckin({ id: 'chk_12', date: '2026-11-12' }),
      makeCheckin({ id: 'chk_13', date: '2026-11-13' })
    ]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [streakRule], awards: [streakAward] }),
      'chk_12'
    )
    expect(result?.revoked).toEqual([streakAward])
  })

  it('周期勋章按对应周期重新核对', () => {
    const weeklyRule: BadgeRule = {
      ...totalRule,
      id: 'rule_weekly_2',
      name: '本周两次',
      repeat: 'weekly'
    }
    const currentPeriod = '2026-11-09'
    const weeklyAward: BadgeAward = { ...award, ruleId: weeklyRule.id, period: currentPeriod }
    const checkins = [
      makeCheckin({ id: 'chk_1', date: '2026-11-10' }),
      makeCheckin({ id: 'chk_2', date: '2026-11-11' })
    ]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [weeklyRule], awards: [weeklyAward] }),
      'chk_1'
    )
    expect(result?.revoked).toEqual([weeklyAward])
  })

  it('其他周期的已获得勋章不受影响', () => {
    const weeklyRule: BadgeRule = {
      ...totalRule,
      id: 'rule_weekly_2',
      name: '本周两次',
      repeat: 'weekly'
    }
    const lastWeekAward: BadgeAward = {
      ...award,
      id: 'award_last',
      ruleId: weeklyRule.id,
      period: '2026-11-02'
    }
    const checkins = [
      makeCheckin({ id: 'chk_1', date: '2026-11-10' }),
      makeCheckin({ id: 'chk_2', date: '2026-11-11' }),
      makeCheckin({ id: 'chk_last_1', date: '2026-11-03' }),
      makeCheckin({ id: 'chk_last_2', date: '2026-11-04' })
    ]
    const result = undoCheckinInData(
      makeData({ checkins, rules: [weeklyRule], awards: [lastWeekAward] }),
      'chk_1'
    )
    expect(result?.revoked).toEqual([])
    expect(result?.data.awards).toEqual([lastWeekAward])
  })
})
