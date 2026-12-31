import { describe, expect, it } from 'vitest'
import type { Activity, Checkin } from '../types'
import {
  appendBuddyChatMessages,
  clearBuddyChatMessages,
  getBuddyChatMessages,
  BUDDY_CHAT_LIMIT
} from './history'
import { isChildAllowedDraft, isChildBlockedDraft } from './actions'
import { buildTodaySchedule } from './schedule'

function activity(
  id: string,
  name: string,
  archived = false,
  overrides: Partial<Activity> = {}
): Activity {
  return {
    id,
    name,
    emoji: '🌱',
    category: 'habit',
    type: 'behavior',
    weeklyGoal: 1,
    archived,
    ...overrides
  }
}

function checkin(id: string, childId: string, activityId: string, date: string): Checkin {
  return { id, childId, activityId, date, at: `${date}T08:00:00.000Z`, by: 'child' }
}

describe('伙伴对话历史（分孩子隔离）', () => {
  it('空记录返回空数组，追加后按孩子隔离', () => {
    const next = appendBuddyChatMessages(undefined, 'c1', [
      { id: 'm1', role: 'user', content: '你好', at: '2026-12-22T08:00:00.000Z' }
    ])
    expect(getBuddyChatMessages(next, 'c1')).toHaveLength(1)
    expect(getBuddyChatMessages(next, 'c2')).toHaveLength(0)
  })

  it('两个孩子的历史互不串写', () => {
    let record = appendBuddyChatMessages(undefined, 'c1', [
      { id: 'a', role: 'user', content: 'c1', at: 't1' }
    ])
    record = appendBuddyChatMessages(record, 'c2', [
      { id: 'b', role: 'user', content: 'c2', at: 't2' }
    ])
    expect(getBuddyChatMessages(record, 'c1').map((m) => m.content)).toEqual(['c1'])
    expect(getBuddyChatMessages(record, 'c2').map((m) => m.content)).toEqual(['c2'])
  })

  it('截断到 60 条，保留最新的一段', () => {
    const msgs = Array.from({ length: BUDDY_CHAT_LIMIT + 10 }, (_, i) => ({
      id: `m${i}`,
      role: 'user' as const,
      content: `c${i}`,
      at: `t${i}`
    }))
    const record = appendBuddyChatMessages(undefined, 'c1', msgs)
    const list = getBuddyChatMessages(record, 'c1')
    expect(list).toHaveLength(BUDDY_CHAT_LIMIT)
    expect(list[0].content).toBe(`c10`)
    expect(list[BUDDY_CHAT_LIMIT - 1].content).toBe(`c${BUDDY_CHAT_LIMIT + 9}`)
  })

  it('清空只清当前孩子，其他孩子保留', () => {
    let record = appendBuddyChatMessages(undefined, 'c1', [
      { id: 'a', role: 'user', content: 'x', at: 't1' }
    ])
    record = appendBuddyChatMessages(record, 'c2', [
      { id: 'b', role: 'user', content: 'y', at: 't2' }
    ])
    record = clearBuddyChatMessages(record, 'c1')
    expect(getBuddyChatMessages(record, 'c1')).toHaveLength(0)
    expect(getBuddyChatMessages(record, 'c2')).toHaveLength(1)
  })
})

describe('孩子端动作白名单', () => {
  it('打卡/查询/兑换/计时/背诵引导允许', () => {
    expect(isChildAllowedDraft({ type: 'checkin', activity: '跳绳' })).toBe(true)
    expect(isChildAllowedDraft({ type: 'query', kind: 'today' })).toBe(true)
    expect(isChildAllowedDraft({ type: 'redeem', reward: '贴纸' })).toBe(true)
    expect(isChildAllowedDraft({ type: 'timer', minutes: 10, title: '阅读' })).toBe(true)
    expect(isChildAllowedDraft({ type: 'recite', title: '静夜思' })).toBe(true)
  })

  it('建提醒/建任务/记记忆在孩子端丢弃', () => {
    expect(isChildBlockedDraft({ type: 'createReminder', title: '阅读', emoji: '📖', times: ['19:00'], weekdays: [], childId: null, channel: 'mi' })).toBe(true)
    expect(isChildBlockedDraft({ type: 'createTask', title: '任务', reason: '', steps: [], schedule: { type: 'daily', time: '19:00' }, childId: null })).toBe(true)
    expect(isChildBlockedDraft({ type: 'addMemory', kind: 'habit', content: '喜欢画画', tags: [] })).toBe(true)
    expect(isChildAllowedDraft({ type: 'createReminder', title: '阅读', emoji: '📖', times: ['19:00'], weekdays: [], childId: null, channel: 'mi' })).toBe(false)
  })
})

describe('今日安排卡派生', () => {
  const today = '2026-12-22'

  it('已完成 / 进行中 / 待完成三步分组，进行中取首个未完成', () => {
    const activities = [activity('a1', '阅读'), activity('a2', '跳绳'), activity('a3', '画画')]
    const checkins = [checkin('k1', 'c1', 'a1', today)]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect(schedule.done.map((i) => i.id)).toEqual(['a1'])
    expect(schedule.active?.id).toBe('a2')
    expect(schedule.pending.map((i) => i.id)).toEqual(['a3'])
    expect(schedule.allDone).toBe(false)
    expect(schedule.total).toBe(3)
  })

  it('全部完成时无进行中、无待完成', () => {
    const activities = [activity('a1', '阅读'), activity('a2', '跳绳')]
    const checkins = [checkin('k1', 'c1', 'a1', today), checkin('k2', 'c1', 'a2', today)]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect(schedule.done).toHaveLength(2)
    expect(schedule.active).toBeNull()
    expect(schedule.pending).toHaveLength(0)
    expect(schedule.allDone).toBe(true)
  })

  it('归档项目不计入安排', () => {
    const activities = [activity('a1', '阅读'), activity('a2', '旧项目', true)]
    const schedule = buildTodaySchedule(activities, [], 'c1', today)
    expect(schedule.total).toBe(1)
    expect(schedule.active?.id).toBe('a1')
    expect(schedule.pending).toHaveLength(0)
  })

  it('其他孩子或其他日期的打卡不算完成', () => {
    const activities = [activity('a1', '阅读')]
    const checkins = [
      checkin('k1', 'c2', 'a1', today),
      checkin('k2', 'c1', 'a1', '2026-12-21')
    ]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect(schedule.done).toHaveLength(0)
    expect(schedule.active?.id).toBe('a1')
  })

  it('限定给别的孩子的项目不进这个孩子的今日安排', () => {
    const activities = [
      activity('shared', '全家阅读'),
      activity('own', '我的口算', false, { childIds: ['c1'] }),
      activity('other', '弟弟的钢琴', false, { childIds: ['c2'] })
    ]
    const mine = buildTodaySchedule(activities, [], 'c1', today)
    expect(mine.total).toBe(2)
    expect([mine.active?.id, ...mine.pending.map((item) => item.id)]).not.toContain('other')

    const brothers = buildTodaySchedule(activities, [], 'c2', today)
    expect(brothers.total).toBe(2)
    expect([brothers.active?.id, ...brothers.pending.map((item) => item.id)]).not.toContain('own')
  })

  it('今天生效的必打卡优先，非必打卡日不错误置顶或标记', () => {
    const activities = [
      activity('optional', '自由阅读', false, { weeklyGoal: 7 }),
      activity('holiday', '假期跳绳', false, { required: true, requiredDays: 'holiday' }),
      activity('future', '未来必打', false, { required: true, requiredSince: '2026-12-23' }),
      activity('school', '整理书包', false, { required: true, requiredDays: 'school' })
    ]
    const schedule = buildTodaySchedule(activities, [], 'c1', today)
    expect(schedule.active?.id).toBe('school')
    expect(schedule.active?.requiredToday).toBe(true)
    expect(schedule.pending.map((item) => item.id)).toEqual(['optional', 'holiday', 'future'])
    expect(schedule.pending.every((item) => !item.requiredToday)).toBe(true)
  })

  it('同一必打级别按本周目标缺口与剩余天数排序，目标已完成的后置', () => {
    const activities = [
      activity('steady', '每天阅读', false, { weeklyGoal: 2 }),
      activity('catch-up', '英语练习', false, { weeklyGoal: 5 }),
      activity('almost', '跳绳', false, { weeklyGoal: 5 }),
      activity('met', '自由画画', false, { weeklyGoal: 1 })
    ]
    const checkins = [
      ...Array.from({ length: 4 }, (_, index) =>
        checkin(`almost-${index}`, 'c1', 'almost', '2026-12-21')
      ),
      checkin('met-1', 'c1', 'met', '2026-12-21')
    ]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect([schedule.active, ...schedule.pending].map((item) => item?.id)).toEqual([
      'catch-up',
      'steady',
      'almost',
      'met'
    ])
    expect(schedule.pending.find((item) => item.id === 'almost')?.weekCount).toBe(4)
  })

  it('必打卡内部也按周目标紧急度排序，已完成项保持原顺序', () => {
    const activities = [
      activity('done-a', '已完成 A', false, { required: true }),
      activity('required-met', '必打目标已达成', false, { required: true, weeklyGoal: 1 }),
      activity('required-open', '必打目标待追赶', false, { required: true, weeklyGoal: 4 }),
      activity('done-b', '已完成 B', false, { required: true })
    ]
    const checkins = [
      checkin('done-a-today', 'c1', 'done-a', today),
      checkin('done-b-today', 'c1', 'done-b', today),
      checkin('required-met-week', 'c1', 'required-met', '2026-12-21')
    ]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect(schedule.active?.id).toBe('required-open')
    expect(schedule.pending.map((item) => item.id)).toEqual(['required-met'])
    expect(schedule.done.map((item) => item.id)).toEqual(['done-a', 'done-b'])
  })

  it('周目标只统计当前孩子本周真实打卡，补签和未来记录不计入', () => {
    const activities = [activity('reading', '阅读', false, { weeklyGoal: 5 })]
    const checkins = [
      checkin('week', 'c1', 'reading', '2026-12-21'),
      { ...checkin('repair', 'c1', 'reading', '2026-12-21'), repair: true },
      checkin('other-child', 'c2', 'reading', '2026-12-21'),
      checkin('future', 'c1', 'reading', '2026-12-23'),
      checkin('last-week', 'c1', 'reading', '2026-12-20')
    ]
    const schedule = buildTodaySchedule(activities, checkins, 'c1', today)
    expect(schedule.active?.weekCount).toBe(1)
    expect(schedule.active?.weeklyGoal).toBe(5)
  })
})
