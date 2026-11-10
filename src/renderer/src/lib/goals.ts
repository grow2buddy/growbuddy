import type { AppData, Goal, GoalMilestone, GoalProgress, GoalStatus } from '@shared/types'
import { diffDays, nowISO, todayKey, uid } from './date'

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  active: '进行中',
  done: '已完成',
  abandoned: '已放弃'
}

export function goalsOf(data: AppData, childId: string): Goal[] {
  return (data.goals ?? []).filter((goal) => goal.childId === childId)
}

/** 进行中的目标，按结束日期从近到远 */
export function activeGoals(data: AppData, childId: string): Goal[] {
  return goalsOf(data, childId)
    .filter((goal) => goal.status === 'active')
    .sort((a, b) => (a.endDate === b.endDate ? (a.createdAt < b.createdAt ? -1 : 1) : a.endDate < b.endDate ? -1 : 1))
}

export function doneGoals(data: AppData, childId: string): Goal[] {
  return goalsOf(data, childId)
    .filter((goal) => goal.status === 'done')
    .sort((a, b) => ((a.completedAt ?? '') < (b.completedAt ?? '') ? 1 : -1))
}

export function goalPercent(goal: Goal): number {
  if (goal.target <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((goal.progress / goal.target) * 100)))
}

export function daysLeft(goal: Goal, today = todayKey()): number {
  return diffDays(goal.endDate, today)
}

export function nextMilestone(goal: Goal): GoalMilestone | undefined {
  return (goal.milestones ?? []).filter((item) => item.at > goal.progress).sort((a, b) => a.at - b.at)[0]
}

export function isGoalFull(goal: Goal): boolean {
  return goal.progress >= goal.target
}

/** 打卡日期是否落在目标周期内 */
export function goalCoversDate(goal: Goal, date: string): boolean {
  return date >= goal.startDate && date <= goal.endDate
}

/**
 * 推进一次进度：封顶到目标总量，不会自动完成。
 * 返回 null 表示无法推进（已完成/已放弃/已满）。
 */
export function pushGoalProgress(
  goal: Goal,
  amount: number,
  options: { note?: string; by?: GoalProgress['by']; date?: string } = {}
): { goal: Goal; reached: boolean; delta: number } | null {
  if (goal.status !== 'active') return null
  const remaining = goal.target - goal.progress
  if (remaining <= 0) return null
  const step = Math.max(1, Math.round(Number(amount) || 1))
  const delta = Math.min(remaining, step)
  const at = goal.progress + delta
  const entry: GoalProgress = {
    id: uid('gp'),
    at,
    date: options.date ?? todayKey(),
    amount: delta,
    note: options.note?.trim() || undefined,
    by: options.by ?? 'child'
  }
  return {
    goal: {
      ...goal,
      progress: at,
      updatedAt: nowISO(),
      history: [...goal.history, entry]
    },
    reached: at >= goal.target,
    delta
  }
}
