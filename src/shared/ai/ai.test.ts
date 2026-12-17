import { describe, expect, it } from 'vitest'
import type { AssistantReminder, AssistantTask, AppData, MemoryItem } from '../types'
import { dateKey, isDigestDue, isReminderDue, pruneFires, weekKey } from './time'
import { isTaskDue, taskDueKey, taskScheduleLabel, taskStepsForDate } from './task'
import { mergeMemories, selectMemories, trimMemories } from './memory'
import { parseDigestOutcome } from './digest'
import { buildDigestComparison, collectDigestMetrics, localDigestSummary, projectHealth } from './stats'

const NOW = new Date('2026-11-16T19:05:00')

function reminder(overrides: Partial<AssistantReminder> = {}): AssistantReminder {
  return {
    id: 'rem1',
    title: '吃维生素 D',
    emoji: '💊',
    childId: null,
    times: ['19:00'],
    weekdays: null,
    channel: 'system',
    enabled: true,
    createdAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

function task(overrides: Partial<AssistantTask> = {}): AssistantTask {
  return {
    id: 'task1',
    childId: null,
    title: '整理书桌',
    kind: 'family',
    status: 'active',
    schedule: { type: 'daily', time: '19:00' },
    steps: [],
    source: 'parent',
    tags: [],
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

function memory(overrides: Partial<MemoryItem> = {}): MemoryItem {
  return {
    id: 'mem1',
    childId: 'c1',
    kind: 'habit',
    content: '晚饭后主动读绘本',
    tags: ['阅读'],
    confidence: 0.8,
    source: 'ai',
    evidence: ['连续打卡'],
    pinned: false,
    status: 'active',
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    lastSeenAt: '2026-11-01T00:00:00.000Z',
    ...overrides
  }
}

describe('时间与周期判断', () => {
  it('提醒在 10 分钟窗口内触发且只触发一次键', () => {
    const key = isReminderDue(reminder(), NOW)
    expect(key).toBe(`rem1|${dateKey(NOW)}|19:00`)
    expect(isReminderDue(reminder(), new Date('2026-11-16T18:40:00'))).toBeNull()
  })

  it('关闭的提醒与不匹配的星期不触发', () => {
    expect(isReminderDue(reminder({ enabled: false }), NOW)).toBeNull()
    expect(isReminderDue(reminder({ weekdays: [0] }), NOW)).toBeNull()
  })

  it('每日总结在设定时间之后只触发一次', () => {
    expect(isDigestDue(NOW, '20:30')).toBe(false)
    expect(isDigestDue(new Date('2026-11-16T20:35:00'), '20:30')).toBe(true)
  })

  it('清理 7 天之前的触发记录', () => {
    const fires = pruneFires(
      {
        '2026-11-01 a': '2026-11-01T19:00:00.000Z',
        '2026-11-15 b': '2026-11-15T19:00:00.000Z'
      },
      NOW
    )
    expect(Object.keys(fires)).toEqual(['2026-11-15 b'])
  })

  it('周键按周一为一周起点', () => {
    expect(weekKey('2026-11-16')).toBe('2026-W47')
    expect(weekKey('2026-11-22')).toBe('2026-W47')
    expect(weekKey('2026-11-23')).toBe('2026-W48')
  })
})

describe('任务调度', () => {
  it('每日任务按时间与星期判断，键包含日期', () => {
    expect(isTaskDue(task(), NOW)).toBe(true)
    expect(taskDueKey(task(), NOW)).toBe(`task|task1|${dateKey(NOW)}`)
    expect(isTaskDue(task({ schedule: { type: 'daily', time: '20:00' } }), NOW)).toBe(false)
    expect(isTaskDue(task({ schedule: { type: 'weekly', weekdays: [0] } }), NOW)).toBe(false)
  })

  it('单次任务只在指定日期触发', () => {
    const once = task({ schedule: { type: 'once', date: '2026-11-16', time: '19:00' } })
    expect(isTaskDue(once, NOW)).toBe(true)
    expect(
      isTaskDue(task({ schedule: { type: 'once', date: '2026-11-17', time: '19:00' } }), NOW)
    ).toBe(false)
  })

  it('周期文案可读', () => {
    expect(taskScheduleLabel({ type: 'daily', time: '19:00' })).toContain('每天')
    expect(taskScheduleLabel({ type: 'weekly', weekdays: [1, 3] })).toContain('每周')
  })

  it('周期任务只保留当天步骤状态，单次任务不重置', () => {
    const steps = [
      { id: 's1', title: '收拾桌面', done: true, doneAt: '2026-11-15T19:00:00' },
      { id: 's2', title: '放好文具', done: true, doneAt: '2026-11-16T18:00:00' }
    ]
    expect(taskStepsForDate(task({ steps }), NOW)).toEqual([
      { id: 's1', title: '收拾桌面', done: false, doneAt: undefined },
      steps[1]
    ])
    expect(
      taskStepsForDate(task({ schedule: { type: 'once', date: '2026-11-15' }, steps }), NOW)
    ).toEqual(steps)
  })
})

describe('记忆合并与检索', () => {
  it('相似内容合并置信度而不是重复入库', () => {
    const merged = mergeMemories(
      [memory({ content: '晚饭后主动读绘本', confidence: 0.6 })],
      'c1',
      [{ kind: 'habit', content: '晚饭后主动读绘本', confidence: 0.8, evidence: ['本周 4 次'] }],
      '2026-11-16T00:00:00.000Z'
    )
    expect(merged).toHaveLength(1)
    expect(merged[0].confidence).toBeGreaterThan(0.6)
    expect(merged[0].lastSeenAt).toBe('2026-11-16T00:00:00.000Z')
  })

  it('检索优先返回置顶与命中关键词的记忆', () => {
    const items = [
      memory({ id: 'a', content: '喜欢乐高拼搭', tags: ['乐高'], pinned: false }),
      memory({ id: 'b', content: '怕黑，睡前需要小夜灯', tags: [], pinned: true }),
      memory({ id: 'c', content: '不喜欢吃胡萝卜', tags: [], pinned: false })
    ]
    const picked = selectMemories(items, 'c1', { text: '乐高 小夜灯' }, { limit: 2 })
    expect(picked.map((item) => item.id)).toContain('a')
    expect(picked.map((item) => item.id)).toContain('b')
  })

  it('超过上限时归档低置信度非置顶记忆', () => {
    const items = Array.from({ length: 5 }, (_, index) =>
      memory({ id: `m${index}`, confidence: index / 10, pinned: index === 4 })
    )
    const trimmed = trimMemories(items, 'c1', 3)
    expect(trimmed.filter((item) => item.status === 'active')).toHaveLength(3)
    expect(trimmed.find((item) => item.id === 'm4')?.status).toBe('active')
  })
})

describe('总结解析', () => {
  it('解析合法 JSON 并按 schema 过滤非法字段', () => {
    const outcome = parseDigestOutcome(
      JSON.stringify({
        memories: [
          { kind: 'habit', content: '每天主动喝水', confidence: 0.9, evidence: ['连续 3 天'] },
          { kind: 'unknown', content: '会被丢弃' }
        ],
        summary: { title: '本周状态', content: '整体稳定' },
        suggestions: [{ title: '增加户外', content: '周末安排一次公园活动' }],
        taskIdeas: [
          {
            title: '睡前收书包',
            reason: '最近两周有 3 次忘带',
            steps: ['检查课表', '装好水杯'],
            schedule: { type: 'daily', time: '20:30' }
          }
        ],
        encouragement: '你今天很专注'
      }),
      { childId: 'c1', date: '2026-11-16', model: 'test-model' }
    )
    expect(outcome).not.toBeNull()
    expect(outcome?.memories).toHaveLength(1)
    expect(outcome?.suggestions[0].title).toBe('增加户外')
    expect(outcome?.taskIdeas[0].schedule.time).toBe('20:30')
    expect(outcome?.encouragement).toBe('你今天很专注')
  })

  it('非 JSON 输出返回 null 以触发本地降级', () => {
    expect(parseDigestOutcome('模型说了一段话', { childId: 'c1', date: '2026-11-16' })).toBeNull()
  })
})

describe('统计与项目健康度', () => {
  function minimalData(): AppData {
    return {
      schemaVersion: 15,
      children: [{ id: 'c1', name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-01-01' }],
      activities: [
        { id: 'a1', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 },
        { id: 'a2', name: '数学练习', emoji: '🔢', category: 'habit', type: 'behavior', weeklyGoal: 3 }
      ],
      goals: [
        {
          id: 'g1',
          childId: 'c1',
          name: '读完 10 本书',
          category: 'reading',
          startDate: '2026-09-01',
          endDate: '2026-10-01',
          target: 10,
          unit: '本',
          progress: 2,
          status: 'active',
          milestones: [],
          stepPerCheckin: 1,
          createdAt: '2026-09-01T00:00:00.000Z',
          updatedAt: '2026-09-01T00:00:00.000Z',
          history: []
        }
      ],
      checkins: [
        {
          id: 'k1',
          childId: 'c1',
          activityId: 'a1',
          date: '2026-11-15',
          at: '2026-11-15T19:00:00.000Z',
          by: 'child',
          note: '读了恐龙书',
          images: [],
          shared: false
        }
      ],
      ledger: [],
      rules: [],
      awards: [],
      rewards: [],
      redemptions: [],
      timers: [],
      timerPresets: [],
      medalAdjustments: [],
      badgeRounds: [],
      settings: {
        parentPin: '1234',
        autoLaunch: false,
        parent: { idleMinutes: 0 },
        checkin: { enabled: false, weekdayStart: '18:00' },
        epic: { showPinyin: true, speakRate: 1 },
        display: { enabled: false, weekdayStart: '19:00', holidayAllDay: false, holidays: [], idleMinutes: 0, carouselSeconds: 0, exitHoldSeconds: 3 },
        tvCast: { enabled: false, times: [], durationMinutes: 30, refreshSeconds: 30, rendererId: '', rendererName: '', rendererHost: '', rendererLocation: '', rendererControlUrl: '', powerOn: 'auto', powerOnSceneId: '', powerOnSceneName: '', powerOff: 'auto', powerOffSceneId: '', powerOffSceneName: '', weekendPush: { enabled: false, weekendsOnly: true, requirePresent: false, slots: [{ kind: 'morning', time: '09:00', enabled: true }, { kind: 'afternoon', time: '15:00', enabled: true }, { kind: 'evening', time: '18:30', enabled: true }] } },
        tvClient: { deviceId: '', deviceName: '', host: '', port: 5555, token: '', appVersion: '', installedAt: null, lastSeenAt: null, epicRequirePin: true },
        mi: { enabled: false, deviceId: '', deviceName: '', reminderEnabled: false, reminderTimes: [], announceCheckin: false, announceBadge: false, announceGoal: false, announceRedeem: false },
        timer: { warnMinutes: 3, announce: false, autoOffTv: false, autoCast: false, tvDeviceId: '', tvDeviceName: '' },
        redeem: { enabled: false, weekdayStart: '16:30', weekdayEnd: '21:30' },
        assistant: {
          enabled: true,
          reminders: [],
          digestTime: '20:30',
          weeklyDigestDay: 0,
          autoWorkReview: false,
          allowImageToCloud: false,
          reminderFires: {},
          lastDigestDate: '',
          lastWeeklyDigest: '',
          schoolReminder: {
            enabled: false,
            time: '07:20',
            city: '',
            weekdays: [1, 2, 3, 4, 5],
            customItems: []
          },
          deskCheck: { deviceId: '', checklist: ['课本'] },
          lastSchoolReminderDate: '',
          chatMessages: [],
          coach: {
            enabled: false,
            notify: true,
            lastEvaluateSlot: '',
            lastNotifyDate: '',
            days: {},
            events: []
          }
        },
        ai: {
          enabled: false,
          activeProviderId: '',
          model: '',
          visionModel: '',
          temperature: 0.4,
          maxTokens: 1200
        },
        hardware: {
          bridgeEnabled: false,
          port: 8787,
          devices: [],
          allowAnnounce: true,
          allowCamera: false,
          allowCast: true,
          cameraRetentionDays: 30,
          rfidBindings: {},
          terminal: {
            defaultChildId: '',
            city: '',
            weatherEnabled: true,
            voice: { enabled: true, route: 'auto', provider: 'sapi' },
            voiceTypes: {},
            voiceprint: { enabled: false, threshold: 0.65, profiles: {} },
            reminders: []
          },
          ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: false, allowAnalysis: true }
        }
      },
      activeChildId: 'c1',
      memories: [],
      assistantTasks: [],
      taskRuns: [],
      insights: [],
      epicEnrollments: [],
      epicStageRecords: []
    }
  }

  it('统计能识别不活跃项目与过期目标', () => {
    const metrics = collectDigestMetrics(minimalData(), 'c1', '2026-11-16')
    const health = projectHealth(minimalData(), 'c1', '2026-11-16')
    expect(metrics.totalCheckins).toBe(1)
    expect(health.some((item) => item.code === 'inactive_activity')).toBe(true)
    expect(health.some((item) => item.code === 'goal_expired')).toBe(true)
  })

  it('连续两周高达成率时提示周目标可能偏低', () => {
    const data = minimalData()
    data.activities[0].weeklyGoal = 2
    data.checkins = ['2026-11-09', '2026-11-10', '2026-11-16', '2026-11-17'].map(
      (date, index) => ({
        ...data.checkins[0],
        id: `goal-low-${index}`,
        date,
        at: `${date}T19:00:00.000Z`
      })
    )
    const health = projectHealth(data, 'c1', '2026-11-18')
    expect(health.some((item) => item.code === 'weekly_goal_low' && item.refId === 'a1')).toBe(true)
  })

  it('无 AI 时本地总结仍能给出可读文本', () => {
    const metrics = collectDigestMetrics(minimalData(), 'c1', '2026-11-16')
    const summary = localDigestSummary(metrics)
    expect(summary.title).toBeTruthy()
    expect(summary.content.length).toBeGreaterThan(0)
  })

  it('趋势对比区分当前周期与上一个周期', () => {
    const comparison = buildDigestComparison(minimalData(), 'c1', '2026-11-16', 7)
    expect(comparison.currentCheckins).toBe(1)
    expect(comparison.previousCheckins).toBe(0)
    expect(comparison.activities.find((item) => item.activityId === 'a1')).toMatchObject({
      current: 1,
      previous: 0,
      goal: 5
    })
  })

  it('本地总结在有对比数据时补充趋势句', () => {
    const data = minimalData()
    const metrics = collectDigestMetrics(data, 'c1', '2026-11-16')
    const comparison = buildDigestComparison(data, 'c1', '2026-11-16', 7)
    const summary = localDigestSummary(metrics, comparison)
    expect(summary.content).toContain('多打卡 1 次')
  })
})
