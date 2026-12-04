import { describe, expect, it } from 'vitest'
import type {
  Activity,
  AppData,
  BadgeAward,
  Checkin,
  Goal,
  LedgerEntry,
  MedalAdjustment,
  Redemption,
  Timer
} from '@shared/types'
import { dailySummaryOf } from './daily'
import { DEFAULT_SETTINGS } from './seed'

const CHILD_ID = 'child_1'
const OTHER_CHILD_ID = 'child_2'
const DATE = '2026-11-15'
const NOW = '2026-11-15T09:00:00.000Z'

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: 'act_read',
    name: '阅读',
    emoji: '📚',
    category: 'reading',
    type: 'behavior',
    weeklyGoal: 5,
    ...overrides
  }
}

function checkin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'chk_1',
    childId: CHILD_ID,
    activityId: 'act_read',
    date: DATE,
    at: '2026-11-15T09:00:00',
    by: 'child',
    ...overrides
  }
}

function award(overrides: Partial<BadgeAward> = {}): BadgeAward {
  return {
    id: 'award_1',
    childId: CHILD_ID,
    ruleId: 'rule_1',
    date: DATE,
    at: '2026-11-15T09:10:00',
    ...overrides
  }
}

function adjustment(overrides: Partial<MedalAdjustment> = {}): MedalAdjustment {
  return {
    id: 'adj_1',
    childId: CHILD_ID,
    amount: 1,
    reason: '主动帮忙',
    at: '2026-11-15T10:00:00',
    by: 'parent',
    ...overrides
  }
}

function redemption(overrides: Partial<Redemption> = {}): Redemption {
  return {
    id: 'red_1',
    childId: CHILD_ID,
    reward: '看一集动画',
    cost: 2,
    date: DATE,
    at: '2026-11-15T19:00:00',
    type: 'screen',
    device: '电视',
    minutes: 30,
    used: false,
    ...overrides
  }
}

function ledgerEntry(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'ledger_1',
    childId: CHILD_ID,
    direction: 'income',
    amount: 500,
    note: '零花钱',
    date: DATE,
    at: '2026-11-15T08:30:00',
    by: 'parent',
    ...overrides
  }
}

function timer(overrides: Partial<Timer> = {}): Timer {
  return {
    id: 'timer_1',
    childId: CHILD_ID,
    title: '看电视',
    emoji: '📺',
    minutes: 20,
    startedAt: '2026-11-15T09:00:00',
    endsAt: '2026-11-15T09:20:00',
    status: 'finished',
    source: 'manual',
    createdBy: 'parent',
    action: 'none',
    ...overrides
  }
}

function goal(overrides: Partial<Goal> = {}): Goal {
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
    createdAt: NOW,
    updatedAt: NOW,
    history: [],
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 1,
    children: [
      { id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: NOW },
      { id: OTHER_CHILD_ID, name: '小山', avatar: '🦊', color: 'mint', createdAt: NOW }
    ],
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

describe('dailySummaryOf 打卡与作品', () => {
  it('按孩子和日期筛选打卡，统计完成度与未完成项目', () => {
    const data = makeData({
      activities: [
        activity(),
        activity({ id: 'act_draw', name: '画画', category: 'create', type: 'work' }),
        activity({ id: 'act_sport', name: '跳绳', category: 'sport' }),
        activity({ id: 'act_old', name: '旧项目', archived: true })
      ],
      checkins: [
        checkin(),
        checkin({ id: 'chk_old', activityId: 'act_old', at: '2026-11-15T08:00:00' }),
        checkin({ id: 'chk_other_day', date: '2026-11-14' }),
        checkin({ id: 'chk_other_child', childId: OTHER_CHILD_ID })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.checkins.map((item) => item.id)).toEqual(['chk_1', 'chk_old'])
    expect(summary.doneCount).toBe(1)
    expect(summary.totalCount).toBe(3)
    expect(summary.percent).toBe(33)
    expect(summary.pending.map((item) => item.id)).toEqual(['act_draw', 'act_sport'])
    expect(summary.works).toEqual([])
  })

  it('打卡按时间倒序，作品型打卡单独汇总', () => {
    const data = makeData({
      activities: [
        activity(),
        activity({ id: 'act_draw', name: '画画', category: 'create', type: 'work' })
      ],
      checkins: [
        checkin({ id: 'chk_morning', at: '2026-11-15T08:00:00' }),
        checkin({
          id: 'chk_evening',
          activityId: 'act_draw',
          at: '2026-11-15T20:00:00',
          note: '画了一只恐龙'
        })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.checkins.map((item) => item.id)).toEqual(['chk_evening', 'chk_morning'])
    expect(summary.works.map((item) => item.id)).toEqual(['chk_evening'])
    expect(summary.doneCount).toBe(2)
    expect(summary.percent).toBe(100)
    expect(summary.pending).toEqual([])
  })

  it('没有项目时完成度为 0', () => {
    const summary = dailySummaryOf(makeData(), CHILD_ID, DATE)
    expect(summary.doneCount).toBe(0)
    expect(summary.totalCount).toBe(0)
    expect(summary.percent).toBe(0)
  })
})

describe('dailySummaryOf 勋章、奖励、记账与计时器', () => {
  it('汇总当天勋章数量并忽略其他孩子和日期', () => {
    const data = makeData({
      awards: [
        award({ id: 'award_1' }),
        award({ id: 'award_2', medals: 3 }),
        award({ id: 'award_other_day', date: '2026-11-14' }),
        award({ id: 'award_other_child', childId: OTHER_CHILD_ID })
      ],
      medalAdjustments: [
        adjustment({ id: 'adj_today' }),
        adjustment({ id: 'adj_other_day', at: '2026-11-14T23:59:00' }),
        adjustment({ id: 'adj_other_child', childId: OTHER_CHILD_ID })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.awards.map((item) => item.id)).toEqual(['award_1', 'award_2'])
    expect(summary.medals).toBe(4)
    expect(summary.adjustments.map((item) => item.id)).toEqual(['adj_today'])
  })

  it('按日期筛选奖励兑换与账目', () => {
    const data = makeData({
      redemptions: [
        redemption({ id: 'red_today' }),
        redemption({ id: 'red_other_day', date: '2026-11-14' }),
        redemption({ id: 'red_other_child', childId: OTHER_CHILD_ID })
      ],
      ledger: [
        ledgerEntry({ id: 'ledger_today' }),
        ledgerEntry({ id: 'ledger_other_day', date: '2026-11-14' }),
        ledgerEntry({ id: 'ledger_other_child', childId: OTHER_CHILD_ID })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.redemptions.map((item) => item.id)).toEqual(['red_today'])
    expect(summary.ledger.map((item) => item.id)).toEqual(['ledger_today'])
  })

  it('汇总当天开始的计时器，按开始时间倒序', () => {
    const data = makeData({
      timers: [
        timer({ id: 'timer_morning', startedAt: '2026-11-15T08:00:00' }),
        timer({ id: 'timer_evening', startedAt: '2026-11-15T20:00:00' }),
        timer({ id: 'timer_other_day', startedAt: '2026-11-14T20:00:00' }),
        timer({ id: 'timer_other_child', childId: OTHER_CHILD_ID })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.timers.map((item) => item.id)).toEqual(['timer_evening', 'timer_morning'])
  })
})

describe('dailySummaryOf 目标进展', () => {
  it('汇总当天推进的目标进度与当天完成的目标', () => {
    const data = makeData({
      goals: [
        goal({
          id: 'goal_active',
          history: [
            { id: 'gp_1', at: 1, date: '2026-11-14', amount: 1, by: 'checkin' },
            { id: 'gp_2', at: 2, date: DATE, amount: 1, by: 'parent' },
            { id: 'gp_3', at: 3, date: DATE, amount: 1, by: 'child' }
          ]
        }),
        goal({
          id: 'goal_done',
          status: 'done',
          completedAt: '2026-11-15T18:00:00',
          history: [{ id: 'gp_done', at: 10, date: DATE, amount: 1, by: 'child' }]
        }),
        goal({ id: 'goal_done_other_day', status: 'done', completedAt: '2026-11-14T18:00:00' }),
        goal({ id: 'goal_done_without_time', status: 'done' }),
        goal({ id: 'goal_other_child', childId: OTHER_CHILD_ID })
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.goalEvents.map((item) => item.entry.id)).toEqual(['gp_2', 'gp_3', 'gp_done'])
    expect(summary.goalEvents.map((item) => item.goal.id)).toEqual([
      'goal_active',
      'goal_active',
      'goal_done'
    ])
    expect(summary.completedGoals.map((item) => item.id)).toEqual(['goal_done'])
  })
})

describe('dailySummaryOf 史诗关卡', () => {
  it('只汇总当天、当前孩子的史诗通关记录并按时间倒序', () => {
    const data = makeData({
      epicStageRecords: [
        {
          id: 'er_1',
          childId: CHILD_ID,
          epicId: 'poetry',
          stageId: 'poem_open_1',
          stageTitle: '咏鹅',
          stageEmoji: '🦢',
          date: DATE,
          at: '2026-11-15T09:00:00.000Z',
          by: 'child',
          play: { template: 'assemble', attempts: 1, durationMs: 1000 }
        },
        {
          id: 'er_2',
          childId: CHILD_ID,
          epicId: 'poetry',
          stageId: 'poem_open_2',
          stageTitle: '静夜思',
          stageEmoji: '🌕',
          date: DATE,
          at: '2026-11-15T20:00:00.000Z',
          by: 'child',
          play: { template: 'matchScene', attempts: 2, durationMs: 2000 },
          work: { note: '月光', images: [] }
        },
        {
          id: 'er_3',
          childId: CHILD_ID,
          epicId: 'poetry',
          stageId: 'poem_land_1',
          stageTitle: '望庐山瀑布',
          stageEmoji: '💦',
          date: '2026-11-14',
          at: '2026-11-14T20:00:00.000Z',
          by: 'child',
          play: { template: 'assemble', attempts: 1, durationMs: 1000 }
        },
        {
          id: 'er_4',
          childId: OTHER_CHILD_ID,
          epicId: 'poetry',
          stageId: 'poem_open_1',
          stageTitle: '咏鹅',
          stageEmoji: '🦢',
          date: DATE,
          at: '2026-11-15T09:30:00.000Z',
          by: 'child',
          play: { template: 'assemble', attempts: 1, durationMs: 1000 }
        }
      ]
    })

    const summary = dailySummaryOf(data, CHILD_ID, DATE)

    expect(summary.epicStages.map((item) => item.id)).toEqual(['er_2', 'er_1'])
  })
})

describe('dailySummaryOf 空日期', () => {
  it('没有任何记录时返回空汇总', () => {
    const summary = dailySummaryOf(makeData({ activities: [activity()] }), CHILD_ID, DATE)

    expect(summary.date).toBe(DATE)
    expect(summary.checkins).toEqual([])
    expect(summary.doneCount).toBe(0)
    expect(summary.totalCount).toBe(1)
    expect(summary.percent).toBe(0)
    expect(summary.pending.map((item) => item.id)).toEqual(['act_read'])
    expect(summary.works).toEqual([])
    expect(summary.awards).toEqual([])
    expect(summary.medals).toBe(0)
    expect(summary.adjustments).toEqual([])
    expect(summary.goalEvents).toEqual([])
    expect(summary.completedGoals).toEqual([])
    expect(summary.redemptions).toEqual([])
    expect(summary.ledger).toEqual([])
    expect(summary.timers).toEqual([])
    expect(summary.epicStages).toEqual([])
  })
})
