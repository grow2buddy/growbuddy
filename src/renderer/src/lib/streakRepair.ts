import type {
  AppData,
  Checkin,
  CheckinSettings,
  MedalAdjustment,
  StreakRepairSettings
} from '@shared/types'
import { addDays, formatCN, nowISO, todayKey, uid } from './date'
import { neutralDateSet } from '@shared/exemptions'

/** 补签物化成打卡记录时使用的“活动”id，旧版本客户端只会把它当成一条未知项目 */
export const STREAK_REPAIR_ACTIVITY_ID = 'act_streak_repair'
export const STREAK_REPAIR_NOTE = '勋章补签'

/** 只允许补最近 7 天内的断点，太久的缺口就让它过去 */
export const STREAK_REPAIR_WINDOW_DAYS = 7

export const DEFAULT_STREAK_REPAIR: StreakRepairSettings = {
  enabled: true,
  medals: 3,
  maxDays: 3
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

/** 读取并修正补签配置，旧数据没有这一段时直接给默认值 */
export function resolveStreakRepairSettings(
  checkin?: Pick<CheckinSettings, 'repair'>
): StreakRepairSettings {
  const raw = checkin?.repair
  return {
    enabled: raw?.enabled ?? DEFAULT_STREAK_REPAIR.enabled,
    medals: clampInt(raw?.medals, 1, 20, DEFAULT_STREAK_REPAIR.medals),
    maxDays: clampInt(raw?.maxDays, 1, 7, DEFAULT_STREAK_REPAIR.maxDays)
  }
}

/** 所有算作“有打卡”的日期（真实打卡 + 补签），只服务连续天数 */
export function streakDateKeys(data: AppData, childId: string): Set<string> {
  return new Set(
    data.checkins.filter((checkin) => checkin.childId === childId).map((checkin) => checkin.date)
  )
}

export interface StreakRepairPlan {
  /** 需要补的日期，从早到晚 */
  dates: string[]
  /** 补这几天一共要花的勋章 */
  totalMedals: number
  /** 当前仍在延续的连续天数 */
  currentDays: number
  /** 中断之前那一段连续天数 */
  previousDays: number
  /** 补完之后这段连续的终点天数；今天还没打卡时，再打今天就能到 restoredStreak + 1 */
  restoredStreak: number
  /** 今天是否已经打过卡 */
  checkedToday: boolean
}

/**
 * 算出“把断掉的连续打卡接回来”需要补哪几天。
 * 规则：当前这一段连续必须还在（今天或昨天有记录），往前找到第一段缺口，
 * 缺口长度不超过 maxDays 且落在窗口内、缺口上游还有一段连续，才算可补。
 */
export function planStreakRepair(
  data: AppData,
  childId: string,
  today = todayKey(),
  settings: StreakRepairSettings = DEFAULT_STREAK_REPAIR
): StreakRepairPlan | null {
  if (!settings.enabled) return null
  const dates = streakDateKeys(data, childId)
  // 外出 / 生病等整日豁免不算断点，也不该花勋章去补
  const exempt = neutralDateSet(data, childId)
  const checkedToday = dates.has(today)

  let cursor = checkedToday ? today : addDays(today, -1)
  let currentDays = 0
  while (dates.has(cursor) || exempt.has(cursor)) {
    if (dates.has(cursor)) currentDays += 1
    cursor = addDays(cursor, -1)
  }
  // 今天和昨天都没打卡时 cursor 就停在昨天，缺口从这里往回找；
  // 补完之后今天再打一次卡，连续天数就能接上。

  // cursor 已经落在当前这一段之前的第一个缺口上
  const windowStart = addDays(today, -STREAK_REPAIR_WINDOW_DAYS)
  const gaps: string[] = []
  let probe = cursor
  while (!dates.has(probe) && probe >= windowStart) {
    if (exempt.has(probe)) {
      probe = addDays(probe, -1)
      continue
    }
    if (gaps.length >= settings.maxDays) return null
    gaps.push(probe)
    probe = addDays(probe, -1)
  }
  // 缺口一直延伸到窗口外面还没有接上，说明已无可救
  if (probe < windowStart) return null
  if (gaps.length === 0) return null

  let previousDays = 0
  let back = probe
  while (dates.has(back) || exempt.has(back)) {
    if (dates.has(back)) previousDays += 1
    if (previousDays >= 3650) break
    back = addDays(back, -1)
  }

  const datesAsc = [...gaps].reverse()
  return {
    dates: datesAsc,
    totalMedals: datesAsc.length * settings.medals,
    currentDays,
    previousDays,
    restoredStreak: currentDays + datesAsc.length + previousDays,
    checkedToday
  }
}

/** 把补签计划写进数据：一条带 repair 标记的打卡 + 一条负向勋章调整 */
export function applyStreakRepair(
  data: AppData,
  childId: string,
  plan: StreakRepairPlan,
  today = todayKey()
): AppData {
  const at = nowISO()
  const records: Checkin[] = plan.dates.map((date) => ({
    id: uid('chk'),
    childId,
    activityId: STREAK_REPAIR_ACTIVITY_ID,
    date,
    at,
    by: 'child',
    repair: true,
    note: STREAK_REPAIR_NOTE
  }))
  const adjustment: MedalAdjustment = {
    id: uid('adj'),
    childId,
    amount: -plan.totalMedals,
    reason: plan.dates.length === 1 ? `补签 ${formatCN(plan.dates[0])}` : `补签 ${plan.dates.length} 天`,
    at,
    date: today,
    by: 'child'
  }
  return {
    ...data,
    checkins: [...data.checkins, ...records],
    medalAdjustments: [...data.medalAdjustments, adjustment]
  }
}

/** 一句给孩子看的文案，例如「补上 12月2日，连续天数回到 12 天」 */
export function streakRepairSummary(plan: StreakRepairPlan): string {
  const when =
    plan.dates.length === 1 ? formatCN(plan.dates[0]) : `${formatCN(plan.dates[0])} 等 ${plan.dates.length} 天`
  if (!plan.checkedToday) {
    return `补上 ${when}，今天再打个卡就回到 ${plan.restoredStreak + 1} 天`
  }
  return `补上 ${when}，连续天数回到 ${plan.restoredStreak} 天`
}
