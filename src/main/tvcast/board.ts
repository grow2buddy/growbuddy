import type { AppData, Checkin, ChildChannel } from '../../shared/types'
import { childShownOn, childrenForChannel } from '../../shared/childChannels'
import { activityAppliesToChild } from '../../shared/activityScope'
import { habitChecklist, habitMedalBalance, habitSettings, HABIT_PRESETS } from '../../shared/habits'
import { childWalletTotal } from '../../shared/wallets'
import type { TvEpicCard, TvTrendDay } from '../../shared/tv'
import type { TvFrameChild, TvFrameTimer } from './frame'

const STAGE_LABELS: Record<string, string> = {
  lower: '小学低年级',
  middle: '小学中年级',
  upper: '小学高年级',
  junior: '初中'
}

/** 今日是否属于该项目的必打卡日（假期表采用家长自定义 + 周末近似） */
function isRequiredOn(
  activity: AppData['activities'][number],
  holidays: readonly string[],
  today: string,
  now: Date
): boolean {
  if (!activity.required) return false
  if (activity.requiredSince && activity.requiredSince > today) return false
  const mode = activity.requiredDays ?? 'everyday'
  if (mode === 'everyday') return true
  const day = now.getDay()
  const rest = holidays.includes(today) || day === 0 || day === 6
  return mode === 'holiday' ? rest : !rest
}

function studySummaryOf(
  data: AppData,
  childId: string,
  today: string
): TvFrameChild['study'] {
  const homework = data.studyHomework ?? []
  const todays = homework.filter(
    (item) => item.childId === childId && (item.date === today || item.dueDate === today)
  )
  const recent =
    todays.slice().sort((a, b) => b.date.localeCompare(a.date))[0] ??
    homework
      .filter((item) => item.childId === childId && item.date <= today)
      .sort((a, b) => b.date.localeCompare(a.date))[0]
  if (!recent) return undefined
  const done = todays.filter((item) => item.status !== 'assigned').length
  const review = (data.insights ?? [])
    .filter(
      (item) =>
        item.kind === 'studyReview' &&
        !item.dismissed &&
        item.refId === recent.id &&
        item.childId === childId
    )
    .sort((a, b) => b.at.localeCompare(a.at))[0]
  const comment = review?.content
    .replace(/\s+/g, ' ')
    .replace(/[。！？!?].*$/, '')
    .slice(0, 42)
  return {
    total: todays.length || 1,
    done,
    subject: recent.subject,
    title: recent.title,
    status: recent.status,
    comment: comment || undefined
  }
}

function tidySummaryOf(
  data: AppData,
  childId: string
): TvFrameChild['tidy'] {
  if (!habitSettings(data).enabled) return undefined
  const pending = habitChecklist(data, childId)
  if (!pending.length) return undefined
  return pending.map((item) => {
    const rule = data.habitRules?.find((row) => row.id === item.ruleId)
    const emoji =
      rule?.icon ||
      HABIT_PRESETS.find((preset) => preset.sceneId === item.sceneId)?.icon ||
      '🧺'
    return {
      emoji,
      title: item.title,
      deadlineLabel: tidyDeadlineLabel(item.repairDeadline)
    }
  })
}

/** 修复窗口剩余时间；超时项不会进入待收拾清单，这里只兜底空串 */
function tidyDeadlineLabel(iso: string): string {
  const diff = Date.parse(iso) - Date.now()
  if (!Number.isFinite(diff) || diff <= 0) return ''
  const hours = Math.floor(diff / 3_600_000)
  if (hours >= 1) return `还剩 ${hours} 小时`
  return `还剩 ${Math.max(1, Math.floor(diff / 60_000))} 分钟`
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 今日兑换概览：最近两项奖励名与消耗勋章数 */
function redeemSummaryOf(
  data: AppData,
  childId: string,
  today: string
): TvFrameChild['redeem'] {
  const items = (data.redemptions ?? [])
    .filter((item) => item.childId === childId && item.date === today)
    .sort((a, b) => b.at.localeCompare(a.at))
  if (!items.length) return undefined
  const rewards = data.rewards ?? []
  const mapped = items.slice(0, 2).map((item) => {
    const reward = rewards.find((rule) => rule.id === item.rewardId)
    return {
      emoji: reward?.emoji ?? '🎁',
      name: item.reward,
      cost: item.cost
    }
  })
  return { count: items.length, items: mapped }
}

/** 记账概览：当前零花钱余额与今日收支，金额单位：分 */
function ledgerSummaryOf(
  data: AppData,
  childId: string,
  today: string
): TvFrameChild['ledger'] {
  let incomeToday = 0
  let expenseToday = 0
  for (const entry of data.ledger ?? []) {
    if (entry.childId !== childId) continue
    if (entry.direction === 'income') {
      if (entry.date === today) incomeToday += entry.amount
    } else if (entry.date === today) {
      expenseToday += entry.amount
    }
  }
  // v1.23：默认显示全部活跃钱包总余额（含有效转账净流入），不再只算 ledger
  return { balance: childWalletTotal(data, childId), incomeToday, expenseToday }
}

export function dateKeyOf(now: Date): string {
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`
}

function shiftDate(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  parsed.setDate(parsed.getDate() + days)
  return dateKeyOf(parsed)
}

/** 连续有打卡记录的天数；今天还没打卡时从昨天开始算 */
export function streakOf(data: AppData, childId: string, today: string): number {
  const dates = new Set(
    data.checkins.filter((item) => item.childId === childId).map((item) => item.date)
  )
  let cursor = dates.has(today) ? today : shiftDate(today, -1)
  let count = 0
  while (dates.has(cursor) && count < 3650) {
    count += 1
    cursor = shiftDate(cursor, -1)
  }
  return count
}

function weekStartKey(today: string): string {
  const date = new Date(`${today}T00:00:00`)
  if (Number.isNaN(date.getTime())) return today
  const offset = date.getDay() === 0 ? 6 : date.getDay() - 1
  return shiftDate(today, -offset)
}

function timeLabelOf(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

/** 近 7 天日期（今天在最后），用于看板趋势条 */
export function trendDatesOf(today: string, days = 7): string[] {
  const list: string[] = []
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    list.push(shiftDate(today, -offset))
  }
  return list
}

/** 把一个日期计数表整理成 7 天趋势；label 用星期的单字，今天显示「今」 */
export function buildTrend(
  counts: Map<string, number>,
  today: string,
  days = 7
): TvTrendDay[] {
  return trendDatesOf(today, days).map((date) => {
    const parsed = new Date(`${date}T00:00:00`)
    const isToday = date === today
    return {
      date,
      label: isToday ? '今' : '日一二三四五六'[parsed.getDay()] ?? '',
      count: counts.get(date) ?? 0,
      isToday
    }
  })
}

/** 正在进行的计时，按结束时间排序后显示在电视看板底部；传 channel 时只保留该端可见孩子的计时 */
export function buildFrameTimers(
  data: AppData | null,
  now: Date,
  channel?: ChildChannel
): TvFrameTimer[] {
  if (!data) return []
  return (data.timers ?? [])
    .filter((timer) => timer.status === 'running')
    .filter((timer) => {
      if (!channel) return true
      const child = data.children.find((item) => item.id === timer.childId)
      return child ? childShownOn(child, channel) : true
    })
    .map((timer) => ({ timer, endsAt: Date.parse(timer.endsAt) }))
    .filter(({ endsAt }) => Number.isFinite(endsAt) && endsAt > now.getTime())
    .sort((a, b) => a.endsAt - b.endsAt)
    .slice(0, 4)
    .map(({ timer, endsAt }) => {
      const end = new Date(endsAt)
      return {
        emoji: timer.emoji || '⏱️',
        title: timer.title,
        childName: data.children.find((child) => child.id === timer.childId)?.name ?? '',
        minutes: timer.minutes,
        endsAtLabel: `${pad2(end.getHours())}:${pad2(end.getMinutes())}`,
        endsAt: end.toISOString()
      }
    })
}

/**
 * 今日看板内容。投屏截图与电视端 JSON 共用，默认最多两个孩子，
 * 电视端传 3 以适配宽屏三列布局。
 */
export function buildFrameChildren(
  data: AppData | null,
  limit = 2,
  epicOf?: (childId: string) => TvEpicCard[] | undefined,
  channel?: ChildChannel
): TvFrameChild[] {
  if (!data) return []
  const today = dateKeyOf(new Date())
  const now = new Date()
  const weekStart = weekStartKey(today)
  const holidays = data.settings?.display?.holidays ?? []
  const activities = data.activities.filter((activity) => !activity.archived)
  const visibleChildren = channel ? childrenForChannel(data.children, channel) : data.children
  const rows = visibleChildren.map((child) => {
    // 投屏看板按孩子各算各的：只统计这个孩子适用（或全家共用）的项目
    const childActivities = activities.filter((activity) => activityAppliesToChild(activity, child.id))
    const requiredActivities = childActivities.filter((activity) =>
      isRequiredOn(activity, holidays, today, now)
    )
    const todays = data.checkins.filter(
      (item) => item.childId === child.id && item.date === today && !item.repair
    )
    const doneIds = new Set(todays.map((item) => item.activityId))
    const done = childActivities.filter((activity) => doneIds.has(activity.id)).length
    const total = childActivities.length
    const weekCount = data.checkins.filter(
      (item) =>
        item.childId === child.id &&
        item.date >= weekStart &&
        item.date <= today &&
        !item.repair
    ).length
    const lastCheckin = todays.reduce<Checkin | null>((latest, item) => {
      if (!latest) return item
      return Date.parse(item.at) > Date.parse(latest.at) ? item : latest
    }, null)
    const firstCheckin = todays.reduce<Checkin | null>((earliest, item) => {
      if (!earliest) return item
      return Date.parse(item.at) < Date.parse(earliest.at) ? item : earliest
    }, null)
    const trendCounts = new Map<string, number>()
    for (const item of data.checkins) {
      if (item.childId === child.id && !item.repair) {
        trendCounts.set(item.date, (trendCounts.get(item.date) ?? 0) + 1)
      }
    }
    const badgeBalance = habitMedalBalance(data, child.id)
    const workCount = data.checkins.filter(
      (item) => item.childId === child.id && (item.images?.length ?? 0) > 0
    ).length
    const awards = data.awards
      .filter((award) => award.childId === child.id && award.date === today)
      .map((award) => {
        const rule = data.rules.find((item) => item.id === award.ruleId)
        return rule
          ? { emoji: rule.emoji, name: rule.name }
          : { emoji: '📜', name: '史诗关卡' }
      })
    const goals = (data.goals ?? [])
      .filter((goal) => goal.childId === child.id && goal.status === 'active')
      .slice(0, 2)
      .map((goal) => ({
        name: goal.name,
        progress: goal.progress,
        target: goal.target,
        unit: goal.unit
      }))
    return {
      id: child.id,
      frame: {
        name: child.name,
        avatar: child.avatar,
        color: child.color,
        stageLabel: STAGE_LABELS[child.stage ?? 'lower'] ?? '小学低年级',
        done,
        total,
        percent: total === 0 ? 0 : (done / total) * 100,
        streak: streakOf(data, child.id, today),
        weekCount,
        lastCheckinLabel: lastCheckin ? timeLabelOf(lastCheckin.at) : '',
        todayCount: todays.length,
        firstCheckinLabel: firstCheckin ? timeLabelOf(firstCheckin.at) : '',
        badgeBalance,
        workCount,
        trend: buildTrend(trendCounts, today),
        requiredDone: requiredActivities.filter((activity) => doneIds.has(activity.id)).length,
        requiredTotal: requiredActivities.length,
        study: studySummaryOf(data, child.id, today),
        tidy: tidySummaryOf(data, child.id),
        redeem: redeemSummaryOf(data, child.id, today),
        ledger: ledgerSummaryOf(data, child.id, today),
        items: childActivities
          .map((activity) => ({
            emoji: activity.emoji,
            name: activity.name,
            done: doneIds.has(activity.id),
            required: isRequiredOn(activity, holidays, today, now)
          }))
          .sort((a, b) => {
            if (a.required !== b.required) return a.required ? -1 : 1
            if (a.done !== b.done) return a.done ? 1 : -1
            return 0
          }),
        awards,
        goals,
        epic: epicOf?.(child.id)
      }
    }
  })
  // 今天有打卡/勋章等动态的孩子优先，其次当前选中的孩子，再按完成度排序
  // 有待收拾的孩子排最前：看板只放得下两个孩子，要收拾的事不能被挤到屏幕外
  rows.sort((a, b) => {
    const tidyA = (a.frame.tidy?.length ?? 0) > 0
    const tidyB = (b.frame.tidy?.length ?? 0) > 0
    if (tidyA !== tidyB) return tidyA ? -1 : 1
    const activeA = a.frame.todayCount > 0 || a.frame.awards.length > 0
    const activeB = b.frame.todayCount > 0 || b.frame.awards.length > 0
    if (activeA !== activeB) return activeA ? -1 : 1
    if (a.id === data.activeChildId) return -1
    if (b.id === data.activeChildId) return 1
    return b.frame.done - a.frame.done
  })
  return rows.slice(0, Math.max(1, limit)).map((row) => row.frame)
}
