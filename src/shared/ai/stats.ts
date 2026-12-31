import type {
  Activity,
  AppData,
  AssistantTask,
  BadgeAward,
  Checkin,
  Child,
  Goal,
  Reward,
  TaskRun
} from '../types'
import { activityAppliesToChild } from '../activityScope'
import { addDays, dateKey, startOfWeekKey } from './time'

export interface ActivityStat {
  activity: Activity
  count: number
  weeklyGoal: number
  rate: number
  streak: number
  lastDate?: string
}

export interface ChildDigestMetrics {
  child: Child
  days: number
  startDate: string
  today: string
  totalCheckins: number
  activeDays: number
  activityStats: ActivityStat[]
  goals: Goal[]
  works: Checkin[]
  taskRuns: TaskRun[]
  activeTasks: AssistantTask[]
  rewards: Reward[]
  awards: BadgeAward[]
}

export interface HealthCandidate {
  code: string
  title: string
  detail: string
  refId?: string
}

export interface ActivityComparison {
  activityId: string
  name: string
  current: number
  previous: number
  goal: number
}

export interface DigestComparison {
  days: number
  currentCheckins: number
  previousCheckins: number
  currentActiveDays: number
  previousActiveDays: number
  activities: ActivityComparison[]
}

/** 当前周期与上一个等长周期的打卡对比，供总结与对话使用 */
export function buildDigestComparison(
  data: AppData,
  childId: string,
  today: string,
  days = 7
): DigestComparison {
  const currentStart = addDays(today, -(days - 1))
  const previousEnd = addDays(currentStart, -1)
  const previousStart = addDays(previousEnd, -(days - 1))
  const childCheckins = data.checkins.filter(
    (checkin) => checkin.childId === childId && checkin.repair !== true
  )
  const current = childCheckins.filter(
    (checkin) => checkin.date >= currentStart && checkin.date <= today
  )
  const previous = childCheckins.filter(
    (checkin) => checkin.date >= previousStart && checkin.date <= previousEnd
  )
  const countActiveDays = (list: Checkin[]): number =>
    new Set(list.map((checkin) => checkin.date)).size
  return {
    days,
    currentCheckins: current.length,
    previousCheckins: previous.length,
    currentActiveDays: countActiveDays(current),
    previousActiveDays: countActiveDays(previous),
    activities: data.activities
      .filter((activity) => !activity.archived && activityAppliesToChild(activity, childId))
      .map((activity) => ({
        activityId: activity.id,
        name: activity.name,
        current: current.filter((checkin) => checkin.activityId === activity.id).length,
        previous: previous.filter((checkin) => checkin.activityId === activity.id).length,
        goal: Math.max(1, activity.weeklyGoal)
      }))
  }
}

function activityStreak(checkins: Checkin[], activityId: string, today: string): number {
  const dates = new Set(
    checkins.filter((checkin) => checkin.activityId === activityId).map((checkin) => checkin.date)
  )
  let cursor = dates.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (dates.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

export function collectDigestMetrics(
  data: AppData,
  childId: string,
  today: string,
  days = 7
): ChildDigestMetrics {
  const child = data.children.find((item) => item.id === childId) ?? {
    id: childId,
    name: '孩子',
    avatar: '🙂',
    color: '#f59e0b',
    createdAt: new Date().toISOString()
  }
  const startDate = addDays(today, -(days - 1))
  const childCheckins = data.checkins.filter(
    (checkin) => checkin.childId === childId && checkin.repair !== true
  )
  const windowCheckins = childCheckins.filter(
    (checkin) => checkin.date >= startDate && checkin.date <= today
  )
  const activeDays = new Set(windowCheckins.map((checkin) => checkin.date)).size
  const activityStats = data.activities
    .filter((activity) => !activity.archived && activityAppliesToChild(activity, childId))
    .map((activity) => {
      const activityCheckins = childCheckins.filter(
        (checkin) => checkin.activityId === activity.id
      )
      const count = activityCheckins.filter(
        (checkin) => checkin.date >= startDate && checkin.date <= today
      ).length
      const last = activityCheckins
        .map((checkin) => checkin.date)
        .sort()
        .at(-1)
      return {
        activity,
        count,
        weeklyGoal: Math.max(1, activity.weeklyGoal),
        rate: Math.min(1, count / Math.max(1, activity.weeklyGoal)),
        streak: activityStreak(childCheckins, activity.id, today),
        lastDate: last
      }
    })

  const goals = data.goals.filter((goal) => goal.childId === childId)
  const works = windowCheckins
    .filter((checkin) => Boolean(checkin.note?.trim()) || (checkin.images?.length ?? 0) > 0)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 10)
  const taskRuns = data.taskRuns.filter(
    (run) => run.childId === childId && run.date >= startDate && run.date <= today
  )
  const activeTasks = data.assistantTasks.filter(
    (task) =>
      task.status === 'active' && (task.childId === childId || task.childId === null)
  )
  const awards = data.awards.filter(
    (award) =>
      award.childId === childId &&
      award.date >= addDays(today, -30) &&
      award.date <= today
  )

  return {
    child,
    days,
    startDate,
    today,
    totalCheckins: windowCheckins.length,
    activeDays,
    activityStats,
    goals,
    works,
    taskRuns,
    activeTasks,
    rewards: data.rewards.filter((reward) => !reward.archived),
    awards
  }
}

/** 面向家长的项目健康检查，作为 AI 建议的候选问题 */
export function projectHealth(
  data: AppData,
  childId: string,
  today: string
): HealthCandidate[] {
  const candidates: HealthCandidate[] = []
  const childCheckins = data.checkins.filter(
    (checkin) => checkin.childId === childId && checkin.repair !== true
  )
  const previousWeekStart = addDays(startOfWeekKey(today), -7)
  const thisWeekStart = startOfWeekKey(today)
  const nextWeekStart = addDays(thisWeekStart, 7)

  for (const activity of data.activities.filter(
    (item) => !item.archived && activityAppliesToChild(item, childId)
  )) {
    const dates = childCheckins
      .filter((checkin) => checkin.activityId === activity.id)
      .map((checkin) => checkin.date)
      .sort()
    const last = dates.at(-1)
    if (!last || last < addDays(today, -14)) {
      candidates.push({
        code: 'inactive_activity',
        title: `「${activity.name}」很久没打卡了`,
        detail: last ? `上次打卡是 ${last}。` : '还没有任何打卡记录。',
        refId: activity.id
      })
    }
    const weekCount = (start: string, end: string) =>
      dates.filter((date) => date >= start && date < end).length
    const lastWeek = weekCount(previousWeekStart, thisWeekStart)
    const thisWeek = weekCount(thisWeekStart, nextWeekStart)
    const goal = Math.max(1, activity.weeklyGoal)
    if (lastWeek < goal * 0.5 && thisWeek < goal * 0.5) {
      candidates.push({
        code: 'weekly_goal_high',
        title: `「${activity.name}」周目标可能偏高`,
        detail: `最近两周分别完成 ${lastWeek} 次和 ${thisWeek} 次，目标为每周 ${goal} 次。`,
        refId: activity.id
      })
    } else if (lastWeek >= goal * 0.9 && thisWeek >= goal * 0.9) {
      candidates.push({
        code: 'weekly_goal_low',
        title: `「${activity.name}」周目标可以轻松达成`,
        detail: `最近两周分别完成 ${lastWeek} 次和 ${thisWeek} 次，可考虑适当增加挑战。`,
        refId: activity.id
      })
    }
    const streak = activityStreak(childCheckins, activity.id, today)
    if (streak >= 14) {
      candidates.push({
        code: 'streak_high',
        title: `「${activity.name}」已连续 ${streak} 天`,
        detail: '可以考虑升级目标或增加一点新挑战。',
        refId: activity.id
      })
    }
  }

  const recentAwardRuleIds = new Set(
    data.awards
      .filter((award) => award.date >= addDays(today, -30) && award.date <= today)
      .map((award) => award.ruleId)
  )
  for (const rule of data.rules) {
    const threshold = rule.levels?.[0] ?? rule.threshold
    if (rule.enabled && threshold > 30 && !recentAwardRuleIds.has(rule.id)) {
      candidates.push({
        code: 'badge_threshold_high',
        title: `勋章「${rule.name}」门槛可能偏高`,
        detail: `需要累计 ${threshold} 次，近 30 天无人获得。`,
        refId: rule.id
      })
    }
  }

  for (const reward of data.rewards.filter((item) => !item.archived)) {
    if (reward.stock === 0) {
      candidates.push({
        code: 'reward_empty',
        title: `奖励「${reward.name}」已兑完`,
        detail: '库存为 0，孩子可能失去兑换动力。',
        refId: reward.id
      })
    }
  }
  const lastRedemption = data.redemptions
    .filter((record) => record.childId === childId)
    .map((record) => record.date)
    .sort()
    .at(-1)
  if (!lastRedemption || lastRedemption < addDays(today, -30)) {
    candidates.push({
      code: 'reward_stale',
      title: '奖励区很久没有兑换',
      detail: lastRedemption ? `上次兑换是 ${lastRedemption}。` : '还没有兑换记录。'
    })
  }

  for (const goal of data.goals.filter(
    (item) => item.childId === childId && item.status === 'active'
  )) {
    if (goal.endDate < today) {
      candidates.push({
        code: 'goal_expired',
        title: `目标「${goal.name}」已过截止日期`,
        detail: `截止 ${goal.endDate}，进度 ${goal.progress}/${goal.target}。`,
        refId: goal.id
      })
    }
  }

  return candidates.slice(0, 8)
}

/** 无 AI 时的本地总结，保证关闭模型也能产出洞察 */
export function localDigestSummary(
  metrics: ChildDigestMetrics,
  comparison?: DigestComparison
): {
  title: string
  content: string
} {
  const reached = metrics.activityStats.filter(
    (stat) => stat.count > 0 && stat.count >= stat.weeklyGoal
  )
  const best = [...metrics.activityStats]
    .filter((stat) => stat.count > 0)
    .sort((a, b) => b.streak - a.streak || b.count - a.count)[0]
  const parts = [
    `近 ${metrics.days} 天，${metrics.child.name}共打卡 ${metrics.totalCheckins} 次，覆盖 ${metrics.activeDays} 天。`
  ]
  if (reached.length > 0) {
    parts.push(`达成周目标：${reached.map((stat) => stat.activity.name).join('、')}。`)
  }
  if (best) {
    parts.push(
      `表现最稳定的是「${best.activity.name}」，本周 ${best.count} 次${
        best.streak > 1 ? `，连续 ${best.streak} 天` : ''
      }。`
    )
  }
  if (metrics.taskRuns.length > 0) {
    parts.push(`完成家庭任务 ${metrics.taskRuns.filter((run) => run.status === 'done').length} 次。`)
  }
  if (comparison) {
    const diff = comparison.currentCheckins - comparison.previousCheckins
    if (diff > 0) {
      parts.push(`比上一个 ${comparison.days} 天多打卡 ${diff} 次。`)
    } else if (diff < 0) {
      parts.push(
        `比上一个 ${comparison.days} 天少 ${Math.abs(diff)} 次，可以先从最容易的一项目重新开始。`
      )
    } else {
      parts.push(`打卡次数与上一个 ${comparison.days} 天基本持平。`)
    }
  }
  return { title: '近期成长小结', content: parts.join('') }
}

export function todayKeyLocal(now: Date = new Date()): string {
  return dateKey(now)
}
