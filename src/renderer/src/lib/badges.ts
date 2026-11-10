import type { Activity, AppData, BadgeAward, BadgeRule, WorkGroup } from '@shared/types'
import { addDays, startOfWeek, todayKey, uid, weekDates } from './date'

export interface BadgeProgress {
  rule: BadgeRule
  earned: boolean
  earnedDate?: string
  current: number
  target: number
  percent: number
  hint: string
}

interface Metrics {
  total: number
  streak: number
  activityCounts: Record<string, number>
  fullWeeks: number
  goalWeeks: number
  currentWeekDays: number
  currentWeekGoals: number
  workTotal: number
  workWeekStreak: number
  workShared: number
  workGroupCounts: Record<string, number>
  goalsDone: number
  goalDoneIds: Set<string>
}

function activeActivities(data: AppData): Activity[] {
  return data.activities.filter((a) => !a.archived)
}

function countInWeek(data: AppData, childId: string, weekStart: string): Record<string, number> {
  const days = new Set(weekDates(weekStart))
  const result: Record<string, number> = {}
  for (const c of data.checkins) {
    if (c.childId !== childId || !days.has(c.date)) continue
    result[c.activityId] = (result[c.activityId] ?? 0) + 1
  }
  return result
}

function computeMetrics(data: AppData, childId: string): Metrics {
  const checkins = data.checkins.filter((c) => c.childId === childId)
  const byDate = new Map<string, number>()
  const activityCounts: Record<string, number> = {}

  for (const c of checkins) {
    byDate.set(c.date, (byDate.get(c.date) ?? 0) + 1)
    activityCounts[c.activityId] = (activityCounts[c.activityId] ?? 0) + 1
  }

  const today = todayKey()
  let cursor = byDate.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (byDate.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }

  const activities = activeActivities(data)
  const currentWeekStart = startOfWeek(today)
  let fullWeeks = 0
  let goalWeeks = 0

  const dates = [...byDate.keys()].sort()
  if (dates.length > 0) {
    let weekStart = startOfWeek(dates[0])
    // 最多回溯两年，避免异常数据导致死循环
    let guard = 0
    while (weekStart <= currentWeekStart && guard < 120) {
      guard += 1
      const days = weekDates(weekStart)
      const covered = days.filter((d) => byDate.has(d)).length
      if (covered === 7) fullWeeks += 1
      if (activities.length > 0) {
        const counts = countInWeek(data, childId, weekStart)
        if (activities.every((a) => (counts[a.id] ?? 0) >= a.weeklyGoal)) goalWeeks += 1
      }
      weekStart = addDays(weekStart, 7)
    }
  }

  const currentCounts = countInWeek(data, childId, currentWeekStart)
  const currentWeekDays = weekDates(currentWeekStart).filter((d) => byDate.has(d)).length
  const currentWeekGoals = activities.filter(
    (a) => (currentCounts[a.id] ?? 0) >= a.weeklyGoal
  ).length

  const workGroupById = new Map<string, WorkGroup>()
  for (const activity of data.activities) {
    if (activity.type === 'work') {
      workGroupById.set(activity.id, activity.group ?? (activity.id === 'act_ai' ? 'ai' : 'code'))
    }
  }
  const workCheckins = checkins.filter((c) => workGroupById.has(c.activityId))
  const workGroupCounts: Record<string, number> = {}
  for (const checkin of workCheckins) {
    const group = workGroupById.get(checkin.activityId)
    if (!group) continue
    workGroupCounts[group] = (workGroupCounts[group] ?? 0) + 1
  }
  const workWeeks = new Set(workCheckins.map((c) => startOfWeek(c.date)))
  let weekCursor = workWeeks.has(currentWeekStart) ? currentWeekStart : addDays(currentWeekStart, -7)
  let workWeekStreak = 0
  while (workWeeks.has(weekCursor)) {
    workWeekStreak += 1
    weekCursor = addDays(weekCursor, -7)
  }

  const doneGoals = (data.goals ?? []).filter((g) => g.childId === childId && g.status === 'done')

  return {
    total: checkins.length,
    streak,
    activityCounts,
    fullWeeks,
    goalWeeks,
    currentWeekDays,
    currentWeekGoals,
    workTotal: workCheckins.length,
    workWeekStreak,
    workShared: workCheckins.filter((c) => c.shared).length,
    workGroupCounts,
    goalsDone: doneGoals.length,
    goalDoneIds: new Set(doneGoals.map((g) => g.id))
  }
}

function groupLabel(group: WorkGroup | undefined): string {
  if (group === 'art') return '艺术作品'
  if (group === 'ai') return 'AI 作品'
  return '编程作品'
}

function ruleValue(rule: BadgeRule, metrics: Metrics): number {
  switch (rule.type) {
    case 'total':
      return metrics.total
    case 'streak':
      return metrics.streak
    case 'activity':
      return rule.activityId ? (metrics.activityCounts[rule.activityId] ?? 0) : 0
    case 'fullWeek':
      return metrics.fullWeeks
    case 'weeklyGoals':
      return metrics.goalWeeks
    case 'workTotal':
      return metrics.workTotal
    case 'workWeeks':
      return metrics.workWeekStreak
    case 'workShared':
      return metrics.workShared
    case 'workGroup':
      return metrics.workGroupCounts[rule.group ?? 'art'] ?? 0
    case 'goalTotal':
      return metrics.goalsDone
    case 'goalDone':
      return rule.goalId && metrics.goalDoneIds.has(rule.goalId) ? 1 : 0
  }
}

function barFor(rule: BadgeRule, metrics: Metrics, data: AppData): { current: number; target: number } {
  switch (rule.type) {
    case 'total':
      return { current: metrics.total, target: rule.threshold }
    case 'streak':
      return { current: metrics.streak, target: rule.threshold }
    case 'activity':
      return { current: rule.activityId ? (metrics.activityCounts[rule.activityId] ?? 0) : 0, target: rule.threshold }
    case 'fullWeek':
      return { current: metrics.currentWeekDays, target: 7 }
    case 'weeklyGoals':
      return { current: metrics.currentWeekGoals, target: Math.max(1, activeActivities(data).length) }
    case 'workTotal':
      return { current: metrics.workTotal, target: rule.threshold }
    case 'workWeeks':
      return { current: metrics.workWeekStreak, target: rule.threshold }
    case 'workShared':
      return { current: metrics.workShared, target: rule.threshold }
    case 'workGroup':
      return { current: metrics.workGroupCounts[rule.group ?? 'art'] ?? 0, target: rule.threshold }
    case 'goalTotal':
      return { current: metrics.goalsDone, target: rule.threshold }
    case 'goalDone':
      return { current: rule.goalId && metrics.goalDoneIds.has(rule.goalId) ? 1 : 0, target: 1 }
  }
}

function hintFor(rule: BadgeRule, metrics: Metrics, data: AppData): string {
  switch (rule.type) {
    case 'total':
      return metrics.total >= rule.threshold
        ? `已累计 ${metrics.total} 次`
        : `还差 ${rule.threshold - metrics.total} 次打卡`
    case 'streak':
      return metrics.streak >= rule.threshold
        ? `已连续 ${metrics.streak} 天`
        : metrics.streak > 0
          ? `已连续 ${metrics.streak} 天，再坚持 ${rule.threshold - metrics.streak} 天`
          : `连续打卡 ${rule.threshold} 天`
    case 'activity': {
      const activity = data.activities.find((a) => a.id === rule.activityId)
      const count = rule.activityId ? (metrics.activityCounts[rule.activityId] ?? 0) : 0
      return count >= rule.threshold
        ? `${activity?.name ?? '项目'}已累计 ${count} 次`
        : `${activity?.name ?? '项目'}还差 ${rule.threshold - count} 次`
    }
    case 'fullWeek':
      return metrics.fullWeeks >= rule.threshold
        ? `已经拿到 ${metrics.fullWeeks} 次全勤`
        : `本周已打卡 ${metrics.currentWeekDays}/7 天`
    case 'weeklyGoals':
      return metrics.currentWeekGoals >= Math.max(1, activeActivities(data).length)
        ? '本周所有目标都完成啦'
        : `本周目标完成 ${metrics.currentWeekGoals}/${activeActivities(data).length}`
    case 'workTotal':
      return metrics.workTotal >= rule.threshold
        ? `已经完成 ${metrics.workTotal} 个作品`
        : `还差 ${rule.threshold - metrics.workTotal} 个作品`
    case 'workWeeks':
      return metrics.workWeekStreak >= rule.threshold
        ? `已连续 ${metrics.workWeekStreak} 周有作品`
        : metrics.workWeekStreak > 0
          ? `已连续 ${metrics.workWeekStreak} 周，再坚持 ${rule.threshold - metrics.workWeekStreak} 周`
          : `连续 ${rule.threshold} 周都要有作品`
    case 'workShared':
      return metrics.workShared >= rule.threshold
        ? `已经展示给家人 ${metrics.workShared} 次`
        : '把作品展示给家人就能解锁'
    case 'workGroup': {
      const count = metrics.workGroupCounts[rule.group ?? 'art'] ?? 0
      const label = groupLabel(rule.group)
      return count >= rule.threshold
        ? `已完成 ${count} 个${label}`
        : `还差 ${rule.threshold - count} 个${label}`
    }
    case 'goalTotal':
      return metrics.goalsDone >= rule.threshold
        ? `已经完成 ${metrics.goalsDone} 个目标`
        : `还差 ${rule.threshold - metrics.goalsDone} 个目标`
    case 'goalDone': {
      const goal = (data.goals ?? []).find((item) => item.id === rule.goalId)
      return rule.goalId && metrics.goalDoneIds.has(rule.goalId)
        ? `已完成目标「${goal?.name ?? '专属目标'}」`
        : `完成目标「${goal?.name ?? '专属目标'}」就能解锁`
    }
  }
}

export function getBadgeProgress(data: AppData, childId: string): BadgeProgress[] {
  const metrics = computeMetrics(data, childId)
  const awards = new Map<string, BadgeAward>()
  for (const award of data.awards) {
    if (award.childId === childId) awards.set(award.ruleId, award)
  }

  return data.rules
    .filter((rule) => rule.enabled || awards.has(rule.id))
    .map((rule) => {
      const award = awards.get(rule.id)
      const bar = barFor(rule, metrics, data)
      const isMet = ruleValue(rule, metrics) >= rule.threshold
      const percent = award ? 100 : Math.max(0, Math.min(99, Math.round((bar.current / Math.max(1, bar.target)) * 100)))
      return {
        rule,
        earned: Boolean(award),
        earnedDate: award?.date,
        current: bar.current,
        target: bar.target,
        percent: isMet && !award ? 100 : percent,
        hint: hintFor(rule, metrics, data)
      }
    })
}

/** 检查所有孩子是否满足新勋章条件，返回补发的勋章 */
export function syncAwards(data: AppData): { data: AppData; newAwards: BadgeAward[] } {
  const existing = new Set(data.awards.map((a) => `${a.childId}|${a.ruleId}`))
  const newAwards: BadgeAward[] = []
  const today = todayKey()

  for (const child of data.children) {
    const metrics = computeMetrics(data, child.id)
    for (const rule of data.rules) {
      if (!rule.enabled) continue
      if (existing.has(`${child.id}|${rule.id}`)) continue
      if (ruleValue(rule, metrics) >= rule.threshold) {
        const award: BadgeAward = {
          id: uid('award'),
          childId: child.id,
          ruleId: rule.id,
          date: today,
          at: new Date().toISOString()
        }
        existing.add(`${child.id}|${rule.id}`)
        newAwards.push(award)
      }
    }
  }

  if (newAwards.length === 0) return { data, newAwards }
  return { data: { ...data, awards: [...data.awards, ...newAwards] }, newAwards }
}

export function currentStreak(data: AppData, childId: string): number {
  return computeMetrics(data, childId).streak
}

export function balanceOf(
  data: AppData,
  childId: string
): { earned: number; adjusted: number; spent: number; balance: number } {
  const earned = data.awards.filter((a) => a.childId === childId).length
  const adjusted = data.medalAdjustments
    .filter((item) => item.childId === childId)
    .reduce((sum, item) => sum + item.amount, 0)
  const spent = data.redemptions.filter((r) => r.childId === childId).reduce((sum, r) => sum + r.cost, 0)
  return { earned, adjusted, spent, balance: earned + adjusted - spent }
}

/** 孩子尚未核销的屏幕时间券，按设备汇总 */
export function screenVoucherSummary(
  data: AppData,
  childId: string
): { device: string; count: number; minutes: number }[] {
  const grouped = new Map<string, { device: string; count: number; minutes: number }>()
  for (const record of data.redemptions) {
    if (record.childId !== childId || record.type !== 'screen' || record.used !== false) continue
    const device = record.device?.trim() || '屏幕时间'
    const item = grouped.get(device) ?? { device, count: 0, minutes: 0 }
    item.count += 1
    item.minutes += record.minutes ?? 0
    grouped.set(device, item)
  }
  return [...grouped.values()]
}

export function todayCheckins(data: AppData, childId: string, date = todayKey()) {
  return data.checkins.filter((c) => c.childId === childId && c.date === date)
}
