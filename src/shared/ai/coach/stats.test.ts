import { describe, expect, it } from 'vitest'
import type { AppData, CoachSettings, Insight } from '../../types'
import {
  appendCoachStateEvent,
  applyCoachCardEvent,
  coachAdoptionOutcome,
  coachCountersInRange,
  coachFamilyCloseRate,
  coachMetrics,
  coachSuppression,
  coachTriggerPriority,
  decrementCoachMetric,
  emptyCoachSettings,
  markCoachCardNotified,
  normalizeCoachSettings,
  pruneCoachSettings,
  recordCoachMetric,
  snapshotCoachTaskBeforeRemoval
} from './stats'
import type { CoachCardData } from './types'

function coachWithDays(): CoachSettings {
  let coach = emptyCoachSettings()
  coach = recordCoachMetric(coach, {
    date: '2026-12-17',
    trigger: 'inactive_3d',
    childId: 'c1',
    event: 'exposed'
  })
  coach = recordCoachMetric(coach, {
    date: '2026-12-17',
    trigger: 'inactive_3d',
    childId: 'c1',
    event: 'adopted_task'
  })
  coach = recordCoachMetric(coach, { date: '2026-12-17', event: 'notify_sent' })
  return coach
}

function cardData(overrides: Partial<CoachCardData> = {}): CoachCardData {
  return {
    trigger: 'inactive_3d',
    state: 'exposed',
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
    createdAt: '2026-12-17T19:00:00.000Z',
    dataDate: '2026-12-17',
    ...overrides
  }
}

function insight(overrides: Partial<Insight> = {}): Insight {
  return {
    id: 'i1',
    childId: 'c1',
    kind: 'parentSuggestion',
    audience: 'parent',
    title: '已经 3 天没有打卡',
    content: '今晚先做阅读',
    date: '2026-12-17',
    at: '2026-12-17T19:00:00.000Z',
    read: false,
    dismissed: false,
    ...overrides
  }
}

function emptyData(): AppData {
  return {
    schemaVersion: 20,
    children: [],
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
    settings: { assistant: { coach: emptyCoachSettings() } },
    activeChildId: 'c1'
  } as unknown as AppData
}

describe('教练统计与回灌', () => {
  it('按日期 + 触发 + 孩子聚合，通知单列', () => {
    const coach = coachWithDays()
    const counter = coachCountersInRange(coach, '2026-12-17', '2026-12-17')
    expect(counter.exposed).toBe(1)
    expect(counter.adoptedTask).toBe(1)
    expect(coach.days['2026-12-17'].notifySent).toBe(1)
  })

  it('「不再提示」2 次后 14 天不再出现，只有 1 次不抑制', () => {
    let coach = emptyCoachSettings()
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'inactive_3d',
      childId: 'c1',
      event: 'dismissed'
    })
    expect(
      coachSuppression(coach, { childId: 'c1', trigger: 'inactive_3d', today: '2026-12-18' })
        .suppressed
    ).toBe(false)
    coach = recordCoachMetric(coach, {
      date: '2026-12-18',
      trigger: 'inactive_3d',
      childId: 'c1',
      event: 'dismissed'
    })
    const decision = coachSuppression(coach, {
      childId: 'c1',
      trigger: 'inactive_3d',
      today: '2026-12-19'
    })
    expect(decision.reason).toBe('dismissed_twice')
    expect(decision.until).toBe('2027-01-01')
  })

  it('「稍后」3 天、已采纳 7 天内抑制', () => {
    let coach = emptyCoachSettings()
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'weekly_goal_at_risk',
      childId: 'c1',
      event: 'snoozed'
    })
    expect(
      coachSuppression(coach, {
        childId: 'c1',
        trigger: 'weekly_goal_at_risk',
        today: '2026-12-18'
      }).reason
    ).toBe('snoozed')

    let adopted = emptyCoachSettings()
    adopted = recordCoachMetric(adopted, {
      date: '2026-12-17',
      trigger: 'weekly_goal_at_risk',
      childId: 'c1',
      event: 'adopted_reminder'
    })
    expect(
      coachSuppression(adopted, {
        childId: 'c1',
        trigger: 'weekly_goal_at_risk',
        today: '2026-12-20'
      }).reason
    ).toBe('adopted')
  })

  it('10 秒内撤销采纳回退计数，不会抬高采纳率', () => {
    let coach = coachWithDays()
    coach = decrementCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'inactive_3d',
      childId: 'c1',
      event: 'adopted_task'
    })
    const counter = coachCountersInRange(coach, '2026-12-17', '2026-12-17')
    expect(counter.adoptedTask).toBe(0)
    expect(counter.exposed).toBe(1)
  })

  it('90 天后按日数据与事件自动裁剪', () => {
    let coach = coachWithDays()
    coach = appendCoachStateEvent(coach, 'notify_off', '2026-12-17T20:00:00.000Z')
    const pruned = pruneCoachSettings(coach, '2027-06-01')
    expect(pruned.days).toEqual({})
    expect(pruned.events).toEqual([])
    expect(pruneCoachSettings(coach, '2026-12-20').days['2026-12-17']).toBeTruthy()
  })

  it('关闭通知与总开关关闭分开计数，不混入关闭率', () => {
    let coach = coachWithDays()
    coach = appendCoachStateEvent(coach, 'notify_off', '2026-12-17T20:00:00.000Z')
    coach = appendCoachStateEvent(coach, 'coach_off', '2026-12-17T20:10:00.000Z')
    coach = appendCoachStateEvent(coach, 'assistant_off', '2026-12-17T20:20:00.000Z')
    const data = emptyData()
    data.settings.assistant.coach = coach
    const metrics = coachMetrics(data, '2026-12-17', 28)
    expect(metrics.notifyCloseRate).toBe(1)
    expect(metrics.coachOffEvents).toBe(1)
    expect(metrics.assistantOffEvents).toBe(1)
  })

  it('降级率分母是生成次数，解析失败率分母是模型调用次数', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 4; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'milestone',
        childId: 'c1',
        event: 'gen_call'
      })
    }
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'gen_ok'
    })
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'gen_fallback'
    })
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'gen_parse_fail'
    })
    const data = emptyData()
    data.settings.assistant.coach = coach
    const metrics = coachMetrics(data, '2026-12-17', 28)
    expect(metrics.fallbackRate).toBeCloseTo(0.5)
    expect(metrics.parseFailRate).toBeCloseTo(0.25)
  })

  it('低采纳触发降优先级，28 天曝光 ≥20 且零采纳则停用', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 20; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'milestone',
        childId: 'c1',
        event: 'exposed'
      })
    }
    expect(coachTriggerPriority(coach, 'milestone', '2026-12-17').penalty).toBe(3)
    expect(coachTriggerPriority(coach, 'milestone', '2026-12-17').disabled).toBe(true)
  })

  it('家庭近 14 天关闭率 >50% 时降频', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 3; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'inactive_3d',
        childId: 'c1',
        event: 'exposed'
      })
    }
    for (let index = 0; index < 2; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'inactive_3d',
        childId: 'c1',
        event: 'dismissed'
      })
    }
    expect(coachFamilyCloseRate(coach, '2026-12-17').degrade).toBe(true)
  })

  it('7 日完成只认 task_runs.done，partial/skipped 不算', () => {
    const data = emptyData()
    data.assistantTasks = [
      {
        id: 't1',
        childId: 'c1',
        title: '今晚先做阅读',
        kind: 'smart',
        status: 'active',
        schedule: { type: 'once', date: '2026-12-17', time: '19:30' },
        steps: [],
        source: 'agent',
        tags: [],
        createdAt: '2026-12-17T19:00:00.000Z',
        updatedAt: '2026-12-17T19:00:00.000Z'
      }
    ]
    data.taskRuns = [
      {
        id: 'r1',
        taskId: 't1',
        childId: 'c1',
        date: '2026-12-18',
        at: '2026-12-18T19:00:00.000Z',
        status: 'partial'
      },
      {
        id: 'r2',
        taskId: 't1',
        childId: 'c1',
        date: '2026-12-18',
        at: '2026-12-18T19:30:00.000Z',
        status: 'skipped'
      }
    ]
    const ins = insight({
      adoptedTaskId: 't1',
      data: { coach: cardData({ state: 'adopted', adoptedAt: '2026-12-17T19:00:00.000Z' }) }
    })
    expect(coachAdoptionOutcome(data, ins)?.completedWithin7d).toBe(false)

    data.taskRuns.push({
      id: 'r3',
      taskId: 't1',
      childId: 'c1',
      date: '2026-12-19',
      at: '2026-12-19T19:00:00.000Z',
      status: 'done'
    })
    expect(coachAdoptionOutcome(data, ins)?.completedWithin7d).toBe(true)
  })

  it('任务被删除后，快照仍能复算 7 日完成率', () => {
    const data = emptyData()
    data.assistantTasks = [
      {
        id: 't1',
        childId: 'c1',
        title: '今晚先做阅读',
        kind: 'smart',
        status: 'done',
        schedule: { type: 'once', date: '2026-12-17', time: '19:30' },
        steps: [],
        source: 'agent',
        tags: [],
        createdAt: '2026-12-17T19:00:00.000Z',
        updatedAt: '2026-12-17T19:00:00.000Z'
      }
    ]
    data.taskRuns = [
      {
        id: 'r1',
        taskId: 't1',
        childId: 'c1',
        date: '2026-12-18',
        at: '2026-12-18T19:00:00.000Z',
        status: 'done'
      }
    ]
    data.insights = [
      insight({
        adoptedTaskId: 't1',
        data: { coach: cardData({ state: 'adopted', adoptedAt: '2026-12-17T19:00:00.000Z' }) }
      })
    ]
    const withSnapshot = snapshotCoachTaskBeforeRemoval(
      data,
      't1',
      '2026-12-20T10:00:00.000Z'
    )
    const removed: AppData = {
      ...withSnapshot,
      assistantTasks: [],
      taskRuns: []
    }
    const outcome = coachAdoptionOutcome(removed, removed.insights[0])
    expect(outcome?.source).toBe('snapshot')
    expect(outcome?.completedWithin7d).toBe(true)
  })

  it('旧数据缺少 coach 字段时按默认关闭补齐', () => {
    const normalized = normalizeCoachSettings(undefined)
    expect(normalized.enabled).toBe(false)
    expect(normalized.notify).toBe(true)
    expect(normalized.days).toEqual({})
    const dirty = normalizeCoachSettings({ enabled: true, notify: false, days: { bad: {} } })
    expect(dirty.enabled).toBe(true)
    expect(dirty.notify).toBe(false)
    expect(dirty.days).toEqual({})
  })

  it('通知频次只统计 sent，suppressed 不算', () => {
    let coach = emptyCoachSettings()
    coach = recordCoachMetric(coach, { date: '2026-12-17', event: 'notify_sent' })
    coach = recordCoachMetric(coach, { date: '2026-12-17', event: 'notify_suppressed' })
    const data = emptyData()
    data.settings.assistant.coach = coach
    expect(coachMetrics(data, '2026-12-17', 28).notifyPerDayMax).toBe(1)
  })

  it('打开未曝光的卡片时补 exposedAt，并同时记曝光 (B4)', () => {
    const fresh = applyCoachCardEvent(
      cardData({ state: 'unread', exposedAt: undefined }),
      'opened',
      '2026-12-17T20:00:00.000Z'
    )
    expect(fresh?.counted).toEqual(['exposed', 'opened'])
    expect(fresh?.card.exposedAt).toBe('2026-12-17T20:00:00.000Z')
    expect(fresh?.card.openedAt).toBe('2026-12-17T20:00:00.000Z')

    const exposed = applyCoachCardEvent(
      cardData({ exposedAt: '2026-12-17T19:00:00.000Z' }),
      'opened',
      '2026-12-17T20:00:00.000Z'
    )
    expect(exposed?.counted).toEqual(['opened'])
    expect(applyCoachCardEvent(cardData({ openedAt: '2026-12-17T19:30:00.000Z' }), 'opened', '2026-12-17T20:00:00.000Z')).toBeNull()
  })

  it('M4 起点取通知与曝光的较早者 (B2)', () => {
    const data = emptyData()
    data.insights = [
      insight({
        id: 'i1',
        date: '2026-12-15',
        at: '2026-12-15T09:00:00.000Z',
        data: {
          coach: cardData({
            state: 'unread',
            notifiedAt: '2026-12-15T09:00:00.000Z',
            exposedAt: '2026-12-16T09:00:00.000Z'
          })
        }
      })
    ]
    data.checkins = [
      {
        id: 'k1',
        childId: 'c1',
        activityId: 'a1',
        date: '2026-12-15',
        at: '2026-12-15T20:00:00.000Z',
        by: 'child'
      }
    ]
    // 打卡发生在曝光之前、通知之后：只有以通知为起点才算恢复
    expect(coachMetrics(data, '2026-12-17', 28).recoveryRate).toBe(1)
    expect(markCoachCardNotified(cardData({ notifiedAt: 'x' }), '2026-12-17T10:00:00.000Z').notifiedAt).toBe('x')
  })

  it('M4 按每孩首触发统计，不重复累加同一孩子的多张卡 (B3)', () => {
    const data = emptyData()
    data.insights = [
      insight({
        id: 'i1',
        date: '2026-12-10',
        at: '2026-12-10T09:00:00.000Z',
        data: { coach: cardData({ exposedAt: '2026-12-10T09:00:00.000Z' }) }
      }),
      insight({
        id: 'i2',
        date: '2026-12-16',
        at: '2026-12-16T09:00:00.000Z',
        data: { coach: cardData({ exposedAt: '2026-12-16T09:00:00.000Z' }) }
      }),
      insight({
        id: 'i3',
        childId: 'c2',
        date: '2026-12-16',
        at: '2026-12-16T09:00:00.000Z',
        data: { coach: cardData({ exposedAt: '2026-12-16T09:00:00.000Z' }) }
      })
    ]
    data.checkins = [
      {
        id: 'k1',
        childId: 'c1',
        activityId: 'a1',
        date: '2026-12-17',
        at: '2026-12-17T09:00:00.000Z',
        by: 'child'
      },
      {
        id: 'k2',
        childId: 'c2',
        activityId: 'a1',
        date: '2026-12-17',
        at: '2026-12-17T09:00:00.000Z',
        by: 'child'
      }
    ]
    // c1 只认首张（12-10，打卡超出 48 小时）；c2 首张在 12-16，算恢复
    expect(coachMetrics(data, '2026-12-17', 28).recoveryRate).toBe(0.5)
  })

  it('M1 子口径：卡片曝光后打开与通知直点打开可拆分统计 (B1)', () => {
    const data = emptyData()
    data.insights = [
      // 卡片内曝光并在卡片内打开
      insight({
        id: 'i1',
        data: {
          coach: cardData({
            exposedAt: '2026-12-17T09:00:00.000Z',
            exposedVia: 'card',
            openedAt: '2026-12-17T09:10:00.000Z',
            openedVia: 'card'
          })
        }
      }),
      // 通知发出后被点击打开，曝光由打开补记，来源为通知
      insight({
        id: 'i2',
        data: {
          coach: cardData({
            notifiedAt: '2026-12-17T10:00:00.000Z',
            exposedAt: '2026-12-17T10:05:00.000Z',
            exposedVia: 'notification',
            openedAt: '2026-12-17T10:05:00.000Z',
            openedVia: 'notification'
          })
        }
      }),
      // 只在卡片内曝光、未打开
      insight({
        id: 'i3',
        data: {
          coach: cardData({
            exposedAt: '2026-12-17T11:00:00.000Z',
            exposedVia: 'card',
            notifiedAt: '2026-12-17T11:01:00.000Z'
          })
        }
      })
    ]
    const metrics = coachMetrics(data, '2026-12-17', 28)
    expect(metrics.openRateByCard).toBe(0.5)
    expect(metrics.openRateByNotification).toBe(0.5)
  })

  it('通知直点打开会同时把 exposedVia/openedVia 标为 notification (B1)', () => {
    const applied = applyCoachCardEvent(
      cardData({ state: 'unread' }),
      'opened',
      '2026-12-17T20:00:00.000Z',
      undefined,
      'notification'
    )
    expect(applied?.counted).toEqual(['exposed', 'opened'])
    expect(applied?.card.exposedVia).toBe('notification')
    expect(applied?.card.openedVia).toBe('notification')
    const fromCard = applyCoachCardEvent(cardData({}), 'opened', '2026-12-17T20:00:00.000Z')
    expect(fromCard?.card.openedVia).toBe('card')
  })

  it('退场与复活：出现采纳后不再停用 (R1)', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 20; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'milestone',
        childId: 'c1',
        event: 'exposed'
      })
    }
    expect(coachTriggerPriority(coach, 'milestone', '2026-12-17').disabled).toBe(true)
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'adopted_task'
    })
    expect(coachTriggerPriority(coach, 'milestone', '2026-12-17').disabled).toBe(false)
  })

  it('退场与复活：曝光滑出 28 天窗口后恢复出卡 (R1)', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 20; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-11-01',
        trigger: 'milestone',
        childId: 'c1',
        event: 'exposed'
      })
    }
    expect(coachTriggerPriority(coach, 'milestone', '2026-11-20').disabled).toBe(true)
    expect(coachTriggerPriority(coach, 'milestone', '2026-12-10').disabled).toBe(false)
  })

  it('近 14 天低采纳只降 3 档，不会误停用', () => {
    let coach = emptyCoachSettings()
    for (let index = 0; index < 20; index += 1) {
      coach = recordCoachMetric(coach, {
        date: '2026-12-17',
        trigger: 'milestone',
        childId: 'c1',
        event: 'exposed'
      })
    }
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'adopted_task'
    })
    // 20 次曝光、1 次采纳 = 5%，按 <5% 的严格小于口径不降档
    const decision = coachTriggerPriority(coach, 'milestone', '2026-12-17')
    expect(decision.penalty).toBe(0)
    expect(decision.disabled).toBe(false)
    coach = recordCoachMetric(coach, {
      date: '2026-12-17',
      trigger: 'milestone',
      childId: 'c1',
      event: 'exposed'
    })
    // 21 次曝光、1 次采纳 <5%：降 3 档但不停用
    const low = coachTriggerPriority(coach, 'milestone', '2026-12-17')
    expect(low.penalty).toBe(3)
    expect(low.disabled).toBe(false)
  })
})
