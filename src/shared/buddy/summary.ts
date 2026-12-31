import type { Activity, Checkin } from '../types'
import { activityAppliesToChild } from '../activityScope'
import { addDays, startOfWeek, weekdayShort } from '../date'
import { buildTodaySchedule } from './schedule'

/**
 * 孩子端的「近期打卡总结」。
 *
 * 每天第一次进首页时，小芽要能立刻说清「总体情况」，所以这里全部本地派生：
 * 不调模型、不等网络、不写库，离线与未配置 AI 时也有同一份结果。
 * 文案只讲事实（次数 / 天数 / 对比），不评价孩子，也不承诺奖励。
 */

/** 近期窗口默认长度：一周，够看出趋势又不至于太长 */
export const SUMMARY_DAYS = 7

export interface BuddyDailySummaryStats {
  /** 今天已完成项数 */
  todayDone: number
  /** 今天需要做的项数（与打卡页、今日安排卡同口径） */
  todayTotal: number
  /** 今天还剩几项 */
  todayRemaining: number
  /** 近期窗口内的真实打卡次数（不含补签） */
  windowCheckins: number
  /** 近期窗口内有打卡的天数 */
  windowActiveDays: number
  /** 上一个等长窗口的打卡次数，用于「比上周多 / 少」 */
  previousCheckins: number
  /** 与上一个窗口的差值，正数表示更多 */
  delta: number
  /** 连续来打卡的天数（今天还没打卡时从昨天算起） */
  streak: number
  /** 近期最稳的一项；没有打卡时为 null */
  best: { name: string; count: number; streak: number } | null
  /** 本周已达成周目标的项目数 */
  weekGoalsMet: number
  /** 本周有周目标的在册项目数 */
  weekGoalsTotal: number
}

export interface BuddyDailySummary {
  childId: string
  date: string
  /** 概览一行，如「今天 2/5，近 7 天 18 次」 */
  headline: string
  /** 聊天气泡正文：可多行，孩子一眼能扫完 */
  chat: string
  /** 小芽气泡上的一句话，越短越好（气泡窄，控制在 20 字以内） */
  brief: string
  /** 小芽播报的一句话，不带换行，尽量控制在 60 字以内 */
  speech: string
  stats: BuddyDailySummaryStats
}

export interface BuddyDailySummaryInput {
  childId: string
  /** 本地日期 YYYY-MM-DD */
  today: string
  /** 今天的展示名次等不需要；名字只用于播报里的称呼（可省略） */
  childName?: string
  activities: readonly Activity[]
  checkins: readonly Checkin[]
  /** 节假日 / 调休，决定今天哪些项目算「必打卡」 */
  holidays?: readonly string[]
  /** 近期窗口长度，默认 7 天 */
  days?: number
}

/** 同一天有打卡即算「来过」，与连续天数的口径一致（补签不算真实打卡） */
function activeDates(checkins: readonly Checkin[]): Set<string> {
  return new Set(checkins.map((item) => item.date))
}

/** 连续天数：今天打过就从今天往前数，否则从昨天往前数（和首页「连续打卡」同口径） */
function streakEndingAt(dates: Set<string>, today: string): number {
  let cursor = dates.has(today) ? today : addDays(today, -1)
  let count = 0
  while (dates.has(cursor)) {
    count += 1
    cursor = addDays(cursor, -1)
  }
  return count
}

/** 单项连续天数：只数这一项自己的日子 */
function itemStreak(dates: Set<string>, today: string): number {
  return streakEndingAt(dates, today)
}

export function buildBuddyDailySummary(input: BuddyDailySummaryInput): BuddyDailySummary {
  const { childId, today, childName } = input
  const days = Math.max(1, Math.round(input.days ?? SUMMARY_DAYS))
  const activities = input.activities.filter(
    (activity) => !activity.archived && activityAppliesToChild(activity, childId)
  )
  const own = input.checkins.filter((item) => item.childId === childId)
  const real = own.filter((item) => item.repair !== true)

  const schedule = buildTodaySchedule(
    input.activities,
    input.checkins,
    childId,
    today,
    input.holidays ?? []
  )
  const todayDone = schedule.done.length
  const todayTotal = schedule.total
  const todayRemaining = Math.max(0, todayTotal - todayDone)

  const windowStart = addDays(today, -(days - 1))
  const previousStart = addDays(windowStart, -days)
  const previousEnd = addDays(windowStart, -1)
  const inWindow = real.filter((item) => item.date >= windowStart && item.date <= today)
  const previous = real.filter((item) => item.date >= previousStart && item.date <= previousEnd)

  const windowDates = activeDates(inWindow)
  const streak = streakEndingAt(activeDates(real), today)

  // 最稳的一项：次数最多，同次数时比连续天数，再同就按项目顺序，保证结果稳定
  let best: BuddyDailySummaryStats['best'] = null
  for (const activity of activities) {
    const itemCheckins = real.filter((item) => item.activityId === activity.id)
    const count = itemCheckins.filter(
      (item) => item.date >= windowStart && item.date <= today
    ).length
    if (count === 0) continue
    const itemDays = itemStreak(activeDates(itemCheckins), today)
    if (!best || count > best.count || (count === best.count && itemDays > best.streak)) {
      best = { name: activity.name, count, streak: itemDays }
    }
  }

  const weekStart = startOfWeek(today)
  const weekCounts = new Map<string, number>()
  for (const item of real) {
    if (item.date < weekStart || item.date > today) continue
    weekCounts.set(item.activityId, (weekCounts.get(item.activityId) ?? 0) + 1)
  }
  const weekGoalsTotal = activities.length
  const weekGoalsMet = activities.filter(
    (activity) => (weekCounts.get(activity.id) ?? 0) >= Math.max(1, activity.weeklyGoal || 1)
  ).length

  const stats: BuddyDailySummaryStats = {
    todayDone,
    todayTotal,
    todayRemaining,
    windowCheckins: inWindow.length,
    windowActiveDays: windowDates.size,
    previousCheckins: previous.length,
    delta: inWindow.length - previous.length,
    streak,
    best,
    weekGoalsMet,
    weekGoalsTotal
  }

  return {
    childId,
    date: today,
    headline: headlineOf(stats, days),
    chat: chatOf(stats, today, days, childName),
    brief: briefOf(stats, days),
    speech: speechOf(stats, days),
    stats
  }
}

function headlineOf(stats: BuddyDailySummaryStats, days: number): string {
  if (stats.todayTotal === 0) return `近 ${days} 天打卡 ${stats.windowCheckins} 次`
  return `今天 ${stats.todayDone}/${stats.todayTotal}，近 ${days} 天 ${stats.windowCheckins} 次`
}

function todayLine(stats: BuddyDailySummaryStats): string {
  if (stats.todayTotal === 0) return '今天还没有打卡项目，等爸爸妈妈添加几个再一起看。'
  if (stats.todayDone === 0) return `今天的 ${stats.todayTotal} 项都还没开始，从最想做的那件起就好。`
  if (stats.todayRemaining === 0) return `今天的 ${stats.todayTotal} 项全部完成，可以歇一会儿啦。`
  return `今天完成 ${stats.todayDone}/${stats.todayTotal}，还剩 ${stats.todayRemaining} 项。`
}

function windowLine(stats: BuddyDailySummaryStats, days: number): string {
  if (stats.windowCheckins === 0) return `最近 ${days} 天还没有打卡记录，今天挑一件开始吧。`
  const streakPart = stats.streak >= 2 ? `，连着 ${stats.streak} 天没断` : ''
  return `最近 ${days} 天打卡 ${stats.windowCheckins} 次，有 ${stats.windowActiveDays} 天来打卡${streakPart}。`
}

function bestLine(stats: BuddyDailySummaryStats): string {
  if (!stats.best) return ''
  const streakPart = stats.best.streak >= 2 ? `，连着 ${stats.best.streak} 天` : ''
  return `「${stats.best.name}」最稳：${stats.best.count} 次${streakPart}。`
}

function compareLine(stats: BuddyDailySummaryStats, days: number): string {
  if (stats.previousCheckins === 0 && stats.windowCheckins === 0) return ''
  if (stats.previousCheckins === 0) return `上一个 ${days} 天还没有记录，这次已经打卡 ${stats.windowCheckins} 次。`
  if (stats.delta > 0) return `比上一个 ${days} 天多 ${stats.delta} 次。`
  if (stats.delta < 0) return `比上一个 ${days} 天少 ${Math.abs(stats.delta)} 次，慢慢来也行。`
  return `和上一个 ${days} 天一样多。`
}

function weekLine(stats: BuddyDailySummaryStats): string {
  if (stats.weekGoalsTotal === 0) return ''
  if (stats.weekGoalsMet === 0) return `本周 ${stats.weekGoalsTotal} 项周目标都还差一点。`
  if (stats.weekGoalsMet === stats.weekGoalsTotal) return `本周 ${stats.weekGoalsTotal} 项周目标全部达成。`
  return `本周已经有 ${stats.weekGoalsMet}/${stats.weekGoalsTotal} 项达标。`
}

function chatOf(
  stats: BuddyDailySummaryStats,
  today: string,
  days: number,
  childName?: string
): string {
  const [, month, day] = today.split('-').map(Number)
  const head = `${childName ? `${childName}，` : ''}${month} 月 ${day} 日 ${weekdayShort(today)}的小结`
  const lines = [
    head,
    `· ${todayLine(stats)}`,
    `· ${windowLine(stats, days)}`,
    ...(bestLine(stats) ? [`· ${bestLine(stats)}`] : []),
    ...(compareLine(stats, days) ? [`· ${compareLine(stats, days)}`] : []),
    ...(weekLine(stats) ? [`· ${weekLine(stats)}`] : [])
  ]
  return lines.join('\n')
}

/** 气泡只有一两行的地方：今天还差多少 + 近期次数，超出的对比留给播报与聊天 */
function briefOf(stats: BuddyDailySummaryStats, days: number): string {
  const today =
    stats.todayTotal === 0
      ? '今天还没有打卡项目'
      : stats.todayRemaining === 0
        ? `今天 ${stats.todayTotal} 项都完成啦`
        : stats.todayDone === 0
          ? `今天 ${stats.todayTotal} 项还没开始`
          : `今天还剩 ${stats.todayRemaining} 项`
  const window =
    stats.windowCheckins > 0 ? `${days} 天打卡 ${stats.windowCheckins} 次` : `${days} 天还没打卡`
  return `${today}，${window}。`
}

/** 播报只说两句：今天还差什么 + 近期趋势，句子短、不带编号与换行 */
function speechOf(stats: BuddyDailySummaryStats, days: number): string {
  const parts: string[] = []
  if (stats.todayTotal === 0) {
    parts.push('今天还没有打卡项目。')
  } else if (stats.todayRemaining === 0) {
    parts.push(`今天的 ${stats.todayTotal} 项都完成啦。`)
  } else if (stats.todayDone === 0) {
    parts.push(`今天还有 ${stats.todayRemaining} 项没开始。`)
  } else {
    parts.push(`今天还剩 ${stats.todayRemaining} 项。`)
  }
  if (stats.windowCheckins > 0) {
    parts.push(`这 ${days} 天打卡 ${stats.windowCheckins} 次。`)
    if (stats.delta > 0) parts.push(`比上周多 ${stats.delta} 次。`)
    else if (stats.delta < 0 && stats.previousCheckins > 0) {
      parts.push(`比上周少 ${Math.abs(stats.delta)} 次。`)
    }
  } else {
    parts.push(`最近 ${days} 天还没打卡，先挑一件开始吧。`)
  }
  return parts.join('')
}
