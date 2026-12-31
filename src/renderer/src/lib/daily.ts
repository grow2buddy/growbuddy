import type {
  Activity,
  AppData,
  BadgeAward,
  Checkin,
  Goal,
  GoalProgress,
  LedgerEntry,
  MedalAdjustment,
  Redemption,
  Timer
} from '@shared/types'
import type { EpicStageRecord } from '@shared/epic'
import { activityAppliesToChild } from '@shared/activityScope'
import { dateKey } from './date'

export interface DailyGoalEvent {
  goal: Goal
  entry: GoalProgress
}

/** 家长中心「今日动态」在所选日期下的汇总数据 */
export interface DailySummary {
  date: string
  /** 当天打卡记录，按时间倒序 */
  checkins: Checkin[]
  /** 当天完成的未归档项目数 */
  doneCount: number
  /** 未归档项目总数 */
  totalCount: number
  /** 完成度百分比（0-100） */
  percent: number
  /** 当天未完成的未归档项目 */
  pending: Activity[]
  /** 当天提交的作品型打卡 */
  works: Checkin[]
  /** 当天获得的勋章 */
  awards: BadgeAward[]
  /** 当天勋章实际计入余额的枚数 */
  medals: number
  /** 家长当天做的勋章调整 */
  adjustments: MedalAdjustment[]
  /** 当天推进的目标进度 */
  goalEvents: DailyGoalEvent[]
  /** 当天完成的目标 */
  completedGoals: Goal[]
  /** 当天兑换的奖励 */
  redemptions: Redemption[]
  /** 当天孩子的账目 */
  ledger: LedgerEntry[]
  /** 当天开始的计时器，按开始时间倒序 */
  timers: Timer[]
  /** 当天通过的史诗关卡，按时间倒序 */
  epicStages: EpicStageRecord[]
}

/**
 * 汇总某个孩子在某一天的动态。
 * 打卡与作品统计未归档项目，历史打卡记录仍会展示；
 * 勋章调整和计时器按本地日期归属。
 */
export function dailySummaryOf(data: AppData, childId: string, date: string): DailySummary {
  const activities = data.activities.filter(
    (activity) => !activity.archived && activityAppliesToChild(activity, childId)
  )
  const activityById = new Map(data.activities.map((activity) => [activity.id, activity]))

  const checkins = data.checkins
    .filter((checkin) => checkin.childId === childId && checkin.date === date)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const doneIds = new Set(checkins.map((checkin) => checkin.activityId))
  const doneCount = activities.filter((activity) => doneIds.has(activity.id)).length
  const pending = activities.filter((activity) => !doneIds.has(activity.id))
  const percent = activities.length === 0 ? 0 : Math.round((doneCount / activities.length) * 100)

  const works = checkins.filter(
    (checkin) => activityById.get(checkin.activityId)?.type === 'work'
  )

  const awards = data.awards.filter(
    (award) => award.childId === childId && award.date === date
  )
  const medals = awards.reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const adjustments = data.medalAdjustments.filter(
    (item) => item.childId === childId && (item.date ?? dateKey(new Date(item.at))) === date
  )

  const goals = data.goals ?? []
  const goalEvents = goals
    .filter((goal) => goal.childId === childId)
    .flatMap((goal) =>
      goal.history.filter((entry) => entry.date === date).map((entry) => ({ goal, entry }))
    )
  const completedGoals = goals.filter(
    (goal) =>
      goal.childId === childId &&
      goal.status === 'done' &&
      goal.completedAt !== undefined &&
      dateKey(new Date(goal.completedAt)) === date
  )

  const redemptions = data.redemptions.filter(
    (record) => record.childId === childId && record.date === date
  )
  const ledger = (data.ledger ?? []).filter(
    (entry) => entry.childId === childId && entry.date === date
  )
  const timers = data.timers
    .filter(
      (timer) => timer.childId === childId && dateKey(new Date(timer.startedAt)) === date
    )
    .sort((a, b) => (a.startedAt < b.startedAt ? 1 : -1))

  const epicStages = (data.epicStageRecords ?? [])
    .filter(
      (record) =>
        record.childId === childId &&
        record.date === date &&
        (!record.tell || Boolean(record.tell.confirmedAt))
    )
    .sort((a, b) => (a.at < b.at ? 1 : -1))

  return {
    date,
    checkins,
    doneCount,
    totalCount: activities.length,
    percent,
    pending,
    works,
    awards,
    medals,
    adjustments,
    goalEvents,
    completedGoals,
    redemptions,
    ledger,
    timers,
    epicStages
  }
}
