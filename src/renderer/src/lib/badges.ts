import type {
  Activity,
  AppData,
  BadgeAward,
  BadgeRound,
  BadgeRule,
  BadgeTier,
  MedalAdjustment,
  WorkGroup
} from '@shared/types'
import { TIER_MEDALS, TIER_ORDER } from './constants'
import { addDays, endOfMonth, monthKey, startOfMonth, startOfWeek, todayKey, uid, weekDates } from './date'
import { activityAppliesToChild } from '@shared/activityScope'
import { civilCount } from '@shared/habits'
import { neutralDateSet } from '@shared/exemptions'

export interface BadgeProgress {
  rule: BadgeRule
  earned: boolean
  /** 重复规则当前周期是否已获得 */
  earnedThisPeriod: boolean
  /** 该规则累计获得次数（等级勋章即已达成等级数） */
  earnedCount: number
  /** 当前等级（1 起） */
  level: number
  maxLevel: number
  /** 当前展示等级对应的勋章等级 */
  tier: BadgeTier
  current: number
  target: number
  percent: number
  hint: string
}

interface Metrics {
  total: number
  streak: number
  ledgerCount: number
  ledgerStreak: number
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
  /** 累计文明瞬间（习惯提醒里正向记录的总数） */
  civilCount: number
}

interface PeriodStats {
  total: number
  ledgerCount: number
  activityCounts: Record<string, number>
  workTotal: number
  workGroupCounts: Record<string, number>
  daysCovered: number
  activityTotal: number
  weekGoalsMet: number
}

function activeActivities(data: AppData, childId?: string | null): Activity[] {
  return data.activities.filter(
    (a) => !a.archived && activityAppliesToChild(a, childId)
  )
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
  // 补签只修连续天数，不参与累计打卡、项目次数、周目标等真实统计
  const checkins = data.checkins.filter((c) => c.childId === childId && !c.repair)
  const streakDates = new Set(
    data.checkins.filter((c) => c.childId === childId).map((c) => c.date)
  )
  // 外出 / 生病等整日豁免：跳过不加也不中断，回来后连续天数照旧
  const exemptDates = neutralDateSet(data, childId)
  const byDate = new Map<string, number>()
  const activityCounts: Record<string, number> = {}

  for (const c of checkins) {
    byDate.set(c.date, (byDate.get(c.date) ?? 0) + 1)
    activityCounts[c.activityId] = (activityCounts[c.activityId] ?? 0) + 1
  }

  const today = todayKey()
  const streakCursor = streakDates.has(today) ? today : addDays(today, -1)
  const streak = walkDayStreak(streakDates, exemptDates, streakCursor)

  // 自动发放的零花钱不算孩子主动记账，避免虚增连续记账与记账笔数
  const ledger = (data.ledger ?? []).filter(
    (entry) => entry.childId === childId && !entry.allowanceId
  )
  const ledgerDates = new Set(ledger.map((entry) => entry.date))
  let ledgerCursor = ledgerDates.has(today) ? today : addDays(today, -1)
  let ledgerStreak = 0
  while (ledgerDates.has(ledgerCursor)) {
    ledgerStreak += 1
    ledgerCursor = addDays(ledgerCursor, -1)
  }

  const activities = activeActivities(data, childId)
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
    ledgerCount: ledger.length,
    ledgerStreak,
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
    goalDoneIds: new Set(doneGoals.map((g) => g.id)),
    civilCount: civilCount(data, childId)
  }
}

function groupLabel(group: WorkGroup | undefined): string {
  if (group === 'art') return '艺术作品'
  if (group === 'ai') return 'AI 作品'
  return '编程作品'
}

function periodKeyFor(rule: BadgeRule, date: string): string | undefined {
  if (rule.repeat === 'weekly') return startOfWeek(date)
  if (rule.repeat === 'monthly') return monthKey(date)
  return undefined
}

function computePeriodStats(
  data: AppData,
  childId: string,
  activities: Activity[],
  rule: BadgeRule,
  period: string
): PeriodStats {
  const start = rule.repeat === 'monthly' ? startOfMonth(period) : period
  const end = rule.repeat === 'monthly' ? endOfMonth(period) : addDays(period, 6)

  const workGroupById = new Map<string, WorkGroup>()
  for (const activity of data.activities) {
    if (activity.type === 'work') {
      workGroupById.set(activity.id, activity.group ?? (activity.id === 'act_ai' ? 'ai' : 'code'))
    }
  }

  const activityCounts: Record<string, number> = {}
  const workGroupCounts: Record<string, number> = {}
  const days = new Set<string>()
  let total = 0
  let workTotal = 0
  let ledgerCount = 0

  for (const checkin of data.checkins) {
    if (checkin.childId !== childId || checkin.date < start || checkin.date > end) continue
    if (checkin.repair) continue
    total += 1
    days.add(checkin.date)
    activityCounts[checkin.activityId] = (activityCounts[checkin.activityId] ?? 0) + 1
    const group = workGroupById.get(checkin.activityId)
    if (group) {
      workTotal += 1
      workGroupCounts[group] = (workGroupCounts[group] ?? 0) + 1
    }
  }

  for (const entry of data.ledger ?? []) {
    if (entry.allowanceId) continue
    if (entry.childId !== childId || entry.date < start || entry.date > end) continue
    ledgerCount += 1
  }

  return {
    total,
    ledgerCount,
    activityCounts,
    workTotal,
    workGroupCounts,
    daysCovered: days.size,
    activityTotal: activities.length,
    weekGoalsMet: activities.filter((a) => (activityCounts[a.id] ?? 0) >= a.weeklyGoal).length
  }
}

function levelTier(base: BadgeTier, level: number): BadgeTier {
  const baseIndex = TIER_ORDER.indexOf(base)
  return TIER_ORDER[Math.min(TIER_ORDER.length - 1, baseIndex + Math.max(0, level - 1))]
}

function awardKey(award: Pick<BadgeAward, 'childId' | 'ruleId' | 'period' | 'level'>): string {
  return `${award.childId}|${award.ruleId}|${award.period ?? ''}|${award.level ?? 1}`
}

/** 多级勋章本轮的累计基线；没有重新开始过时为 0 */
export function badgeRoundBaseline(data: AppData, childId: string, ruleId: string): number {
  let baseline = 0
  for (const item of data.badgeRounds ?? []) {
    if (item.childId === childId && item.ruleId === ruleId) {
      baseline = Math.max(baseline, item.baseline)
    }
  }
  return baseline
}

/** 本轮进度 = 累计值 - 重新开始时的基线 */
function roundValue(value: number, baseline: number): number {
  return Math.max(0, value - baseline)
}

/**
 * 满级后重新开始：清空本轮等级勋章，用勋章调整保留已得余额，并记录新的累计基线。
 * 只对模板生成的单项目累计勋章生效；未满级或规则不匹配时返回 null。
 */
export function restartBadgeRound(
  data: AppData,
  childId: string,
  ruleId: string
): { data: AppData; preserved: number; round: number } | null {
  const rule = data.rules.find((item) => item.id === ruleId)
  if (!rule || !rule.enabled || rule.type !== 'activity') return null
  if (!rule.levels || rule.levels.length < 2) return null
  if (!rule.id.startsWith('rule_tpl_')) return null

  const cleared = data.awards.filter((award) => award.childId === childId && award.ruleId === ruleId)
  const maxLevel = rule.levels.length
  const earnedLevel = cleared.reduce((max, award) => Math.max(max, award.level ?? 1), 0)
  if (earnedLevel < maxLevel) return null

  const preserved = cleared.reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const baseline = ruleValue(rule, computeMetrics(data, childId))
  const at = new Date().toISOString()
  const rounds = data.badgeRounds ?? []
  const current = rounds.find((item) => item.childId === childId && item.ruleId === ruleId)
  const round = (current?.round ?? 1) + 1
  const nextRound: BadgeRound = current
    ? { ...current, round, baseline, at }
    : { id: uid('round'), childId, ruleId, round, baseline, at }

  return {
    data: {
      ...data,
      awards: data.awards.filter((award) => award.childId !== childId || award.ruleId !== ruleId),
      medalAdjustments:
        preserved > 0
          ? [
              ...data.medalAdjustments,
              {
                id: uid('adj'),
                childId,
                amount: preserved,
                reason: `「${rule.name}」满级重新开始，保留已有勋章`,
                at,
                by: 'parent' as const
              }
            ]
          : data.medalAdjustments,
      badgeRounds: current
        ? rounds.map((item) => (item.id === current.id ? nextRound : item))
        : [...rounds, nextRound]
    },
    preserved,
    round
  }
}

function unitFor(type: BadgeRule['type']): string {
  if (type === 'streak' || type === 'ledgerStreak') return '天'
  if (type === 'ledgerCount') return '笔'
  if (type === 'workTotal' || type === 'workGroup' || type === 'goalTotal') return '个'
  return '次'
}

/** 重复规则的当前周期进度；不适用于周期规则时返回 null */
function repeatBar(rule: BadgeRule, stats: PeriodStats): { current: number; target: number } | null {
  switch (rule.type) {
    case 'total':
      return { current: stats.total, target: rule.threshold }
    case 'activity':
      return {
        current: rule.activityId ? (stats.activityCounts[rule.activityId] ?? 0) : 0,
        target: rule.threshold
      }
    case 'workTotal':
      return { current: stats.workTotal, target: rule.threshold }
    case 'workGroup':
      return { current: stats.workGroupCounts[rule.group ?? 'art'] ?? 0, target: rule.threshold }
    case 'ledgerCount':
      return { current: stats.ledgerCount, target: rule.threshold }
    case 'fullWeek':
      return { current: rule.repeat === 'weekly' ? stats.daysCovered : 0, target: 7 }
    case 'weeklyGoals':
      return {
        current: rule.repeat === 'weekly' ? stats.weekGoalsMet : 0,
        target: Math.max(1, stats.activityTotal)
      }
    default:
      return null
  }
}

function repeatValue(rule: BadgeRule, stats: PeriodStats): number {
  const bar = repeatBar(rule, stats)
  if (!bar) return 0
  if (rule.type === 'fullWeek' || rule.type === 'weeklyGoals') {
    return bar.target > 0 && bar.current >= bar.target ? 1 : 0
  }
  return bar.current
}

function ruleValue(rule: BadgeRule, metrics: Metrics, periodStats?: PeriodStats): number {
  if (rule.repeat && periodStats) {
    const bar = repeatBar(rule, periodStats)
    if (bar) return repeatValue(rule, periodStats)
  }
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
    case 'ledgerCount':
      return metrics.ledgerCount
    case 'ledgerStreak':
      return metrics.ledgerStreak
    case 'habitCivil':
      return metrics.civilCount
  }
}

function barFor(
  rule: BadgeRule,
  metrics: Metrics,
  data: AppData,
  childId: string,
  periodStats?: PeriodStats
): { current: number; target: number } {
  if (rule.repeat && periodStats) {
    const bar = repeatBar(rule, periodStats)
    if (bar) return bar
  }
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
      return {
        current: metrics.currentWeekGoals,
        target: Math.max(1, activeActivities(data, childId).length)
      }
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
    case 'ledgerCount':
      return { current: metrics.ledgerCount, target: rule.threshold }
    case 'ledgerStreak':
      return { current: metrics.ledgerStreak, target: rule.threshold }
    case 'habitCivil':
      return { current: metrics.civilCount, target: rule.threshold }
  }
}

function hintFor(
  rule: BadgeRule,
  metrics: Metrics,
  data: AppData,
  childId: string,
  periodStats?: PeriodStats
): string {
  if (rule.repeat && periodStats) {
    const label = rule.repeat === 'weekly' ? '本周' : '本月'
    switch (rule.type) {
      case 'fullWeek':
        return periodStats.daysCovered >= 7
          ? `${label}全勤达成`
          : `${label}已打卡 ${periodStats.daysCovered}/7 天`
      case 'weeklyGoals':
        return periodStats.activityTotal > 0 && periodStats.weekGoalsMet >= periodStats.activityTotal
          ? `${label}所有目标都完成啦`
          : `${label}目标完成 ${periodStats.weekGoalsMet}/${periodStats.activityTotal}`
      case 'total':
      case 'activity':
      case 'workTotal':
      case 'workGroup':
      case 'ledgerCount': {
        const current = repeatValue(rule, periodStats)
        return current >= rule.threshold
          ? `${label}已完成`
          : `${label}还差 ${rule.threshold - current} ${unitFor(rule.type)}`
      }
      default:
        break
    }
  }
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
    case 'weeklyGoals': {
      const total = Math.max(1, activeActivities(data, childId).length)
      return metrics.currentWeekGoals >= total
        ? '本周所有目标都完成啦'
        : `本周目标完成 ${metrics.currentWeekGoals}/${total}`
    }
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
    case 'ledgerCount':
      return metrics.ledgerCount >= rule.threshold
        ? `已记 ${metrics.ledgerCount} 笔`
        : `还差 ${rule.threshold - metrics.ledgerCount} 笔记账`
    case 'ledgerStreak':
      return metrics.ledgerStreak >= rule.threshold
        ? `已连续记账 ${metrics.ledgerStreak} 天`
        : metrics.ledgerStreak > 0
          ? `已连续记账 ${metrics.ledgerStreak} 天，再坚持 ${rule.threshold - metrics.ledgerStreak} 天`
          : `连续记账 ${rule.threshold} 天`
    case 'habitCivil':
      return metrics.civilCount >= rule.threshold
        ? `已经收集 ${metrics.civilCount} 个文明瞬间`
        : `还差 ${rule.threshold - metrics.civilCount} 个文明瞬间`
  }
}

function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(99, Math.round(value)))
}

function levelProgress(
  rule: BadgeRule,
  value: number,
  awards: BadgeAward[]
): { level: number; maxLevel: number; tier: BadgeTier; current: number; target: number; percent: number; hint: string } {
  const levels = [...(rule.levels ?? [])].sort((a, b) => a - b)
  const maxLevel = levels.length
  const earnedLevel = Math.min(
    maxLevel,
    Math.max(0, ...awards.map((award) => award.level ?? 1))
  )
  const displayLevel = Math.max(1, earnedLevel)
  const tier = levelTier(rule.tier, displayLevel)

  if (earnedLevel >= maxLevel) {
    const top = levels[maxLevel - 1] ?? rule.threshold
    return {
      level: maxLevel,
      maxLevel,
      tier,
      current: top,
      target: top,
      percent: 100,
      hint: `已升到最高等级 Lv.${maxLevel}`
    }
  }

  const prev = earnedLevel > 0 ? levels[earnedLevel - 1] : 0
  const next = levels[earnedLevel] ?? rule.threshold
  const span = Math.max(1, next - prev)
  const percent = clampPercent(((value - prev) / span) * 100)
  const hint =
    earnedLevel === 0
      ? `还差 ${Math.max(0, next - value)} ${unitFor(rule.type)}解锁`
      : value >= next
        ? '可以升级啦'
        : `再完成 ${next - value} ${unitFor(rule.type)}升到 Lv.${earnedLevel + 1}`

  return {
    level: displayLevel,
    maxLevel,
    tier,
    current: Math.max(0, Math.min(value, next)),
    target: next,
    percent,
    hint
  }
}

export function getBadgeProgress(data: AppData, childId: string): BadgeProgress[] {
  const metrics = computeMetrics(data, childId)
  const today = todayKey()
  const activities = activeActivities(data, childId)
  const periodCache = new Map<string, PeriodStats>()
  const awardsByRule = new Map<string, BadgeAward[]>()

  for (const award of data.awards) {
    if (award.childId !== childId) continue
    const list = awardsByRule.get(award.ruleId) ?? []
    list.push(award)
    awardsByRule.set(award.ruleId, list)
  }

  const statsFor = (rule: BadgeRule): PeriodStats | undefined => {
    const period = periodKeyFor(rule, today)
    if (!period) return undefined
    const key = `${rule.repeat}|${period}`
    const cached = periodCache.get(key)
    if (cached) return cached
    const stats = computePeriodStats(data, childId, activities, rule, period)
    periodCache.set(key, stats)
    return stats
  }

  return data.rules
    .filter((rule) => rule.enabled || awardsByRule.has(rule.id))
    .map((rule) => {
      const awards = awardsByRule.get(rule.id) ?? []
      const earned = awards.length > 0
      const period = periodKeyFor(rule, today)
      const earnedThisPeriod = rule.repeat
        ? Boolean(period && awards.some((award) => award.period === period))
        : earned
      const stats = rule.repeat ? statsFor(rule) : undefined
      const value = ruleValue(rule, metrics, stats)

      if (rule.levels?.length) {
        const progress = levelProgress(
          rule,
          roundValue(value, badgeRoundBaseline(data, childId, rule.id)),
          awards
        )
        return {
          rule,
          earned,
          earnedThisPeriod,
          earnedCount: awards.length,
          level: progress.level,
          maxLevel: progress.maxLevel,
          tier: progress.tier,
          current: progress.current,
          target: progress.target,
          percent: earned && progress.level >= progress.maxLevel ? 100 : progress.percent,
          hint: progress.hint
        }
      }

      const bar = barFor(rule, metrics, data, childId, stats)
      const percent = earnedThisPeriod
        ? 100
        : clampPercent((bar.current / Math.max(1, bar.target)) * 100)
      return {
        rule,
        earned,
        earnedThisPeriod,
        earnedCount: awards.length,
        level: 1,
        maxLevel: 1,
        tier: rule.tier,
        current: bar.current,
        target: bar.target,
        percent,
        hint: hintFor(rule, metrics, data, childId, stats)
      }
    })
}

/** 检查所有孩子是否满足新勋章条件，返回补发的勋章 */
export function syncAwards(
  data: AppData,
  sourceIds: readonly string[] = []
): { data: AppData; newAwards: BadgeAward[] } {
  const existing = new Set(data.awards.map((award) => awardKey(award)))
  // 防刷：同一来源记录被删除后重新添加时，不再为同一规则重复发奖
  const tombstonedRules = auditedRuleTombstones(data, sourceIds)
  const newAwards: BadgeAward[] = []
  const today = todayKey()
  const periodCache = new Map<string, PeriodStats>()

  const statsFor = (childId: string, rule: BadgeRule): PeriodStats | undefined => {
    const period = periodKeyFor(rule, today)
    if (!period) return undefined
    const key = `${childId}|${rule.repeat}|${period}`
    const cached = periodCache.get(key)
    if (cached) return cached
    const stats = computePeriodStats(data, childId, activeActivities(data, childId), rule, period)
    periodCache.set(key, stats)
    return stats
  }

  for (const child of data.children) {
    const metrics = computeMetrics(data, child.id)
    for (const rule of data.rules) {
      if (!rule.enabled) continue
      if (tombstonedRules.has(rule.id)) continue

      if (rule.levels?.length) {
        const levels = [...rule.levels].sort((a, b) => a - b)
        const value = roundValue(ruleValue(rule, metrics), badgeRoundBaseline(data, child.id, rule.id))
        for (let index = 0; index < levels.length; index += 1) {
          const level = index + 1
          const key = awardKey({ childId: child.id, ruleId: rule.id, level })
          if (existing.has(key)) continue
          if (value < levels[index]) break
          existing.add(key)
          newAwards.push({
            id: uid('award'),
            childId: child.id,
            ruleId: rule.id,
            date: today,
            at: new Date().toISOString(),
            level,
            medals: TIER_MEDALS[levelTier(rule.tier, level)]
          })
        }
        continue
      }

      if (rule.repeat) {
        const period = periodKeyFor(rule, today)
        if (!period) continue
        const key = awardKey({ childId: child.id, ruleId: rule.id, period, level: 1 })
        if (existing.has(key)) continue
        const stats = statsFor(child.id, rule)
        if (!stats) continue
        if (repeatValue(rule, stats) >= rule.threshold) {
          existing.add(key)
          newAwards.push({
            id: uid('award'),
            childId: child.id,
            ruleId: rule.id,
            date: today,
            at: new Date().toISOString(),
            period,
            level: 1,
            medals: TIER_MEDALS[rule.tier]
          })
        }
        continue
      }

      const key = awardKey({ childId: child.id, ruleId: rule.id, level: 1 })
      if (existing.has(key)) continue
      if (ruleValue(rule, metrics) >= rule.threshold) {
        existing.add(key)
        newAwards.push({
          id: uid('award'),
          childId: child.id,
          ruleId: rule.id,
          date: today,
          at: new Date().toISOString(),
          level: 1,
          medals: TIER_MEDALS[rule.tier]
        })
      }
    }
  }

  if (newAwards.length === 0) return { data, newAwards }
  return { data: { ...data, awards: [...data.awards, ...newAwards] }, newAwards }
}

interface PeakValue {
  value: number
  date: string
}

/** 找到第一次达到连续天数要求的日期（date 为达标当天） */
function streakPeak(
  dates: Set<string>,
  threshold: number,
  exempt: Set<string> = new Set()
): PeakValue {
  let run = 0
  let previous = ''
  // 豁免日也进入游标，保证「打卡 → 出门三天 → 打卡」算连续
  for (const date of [...new Set([...dates, ...exempt])].sort()) {
    if (!previous || addDays(previous, 1) !== date) run = 0
    if (dates.has(date)) {
      run += 1
      if (run >= threshold) return { value: run, date }
    }
    previous = date
  }
  return { value: 0, date: '' }
}

/** 从 cursor 往前数连续天数：命中日 +1，豁免日跳过不加也不中断 */
function walkDayStreak(dates: Set<string>, exempt: Set<string>, cursor: string): number {
  let streak = 0
  let day = cursor
  // 最多回溯十年，避免异常数据导致死循环
  for (let guard = 0; guard < 3650; guard += 1) {
    if (dates.has(day)) {
      streak += 1
    } else if (!exempt.has(day)) {
      break
    }
    day = addDays(day, -1)
  }
  return streak
}

/** 找到第一次达到连续有作品周数要求的周一 */
function workWeekPeak(data: AppData, childId: string, threshold: number): PeakValue {
  const workIds = new Set(
    data.activities.filter((activity) => activity.type === 'work').map((activity) => activity.id)
  )
  const weeks = new Set(
    data.checkins
      .filter(
        (checkin) =>
          checkin.childId === childId && !checkin.repair && workIds.has(checkin.activityId)
      )
      .map((checkin) => startOfWeek(checkin.date))
  )
  let run = 0
  let previous = ''
  for (const week of [...weeks].sort()) {
    run = previous && addDays(previous, 7) === week ? run + 1 : 1
    if (run >= threshold) return { value: run, date: week }
    previous = week
  }
  return { value: 0, date: '' }
}

/** 从当前周期向前回溯，最多覆盖 120 个周期，供历史勋章补算 */
function periodsFor(data: AppData, childId: string, rule: BadgeRule, today: string): string[] {
  const current = periodKeyFor(rule, today)
  if (!current) return []
  const dates: string[] = []
  for (const checkin of data.checkins) {
    if (checkin.childId === childId && !checkin.repair) dates.push(checkin.date)
  }
  for (const entry of data.ledger ?? []) {
    if (entry.childId === childId && !entry.allowanceId) dates.push(entry.date)
  }
  if (dates.length === 0) return []
  dates.sort()
  const earliest =
    rule.repeat === 'monthly' ? monthKey(dates[0]) : startOfWeek(dates[0])
  const periods: string[] = []
  let cursor = current
  let guard = 0
  // 从当前周期往回取，保证历史跨度很长时当前周期不会被 120 的上限截掉
  while (cursor >= earliest && guard < 120) {
    guard += 1
    periods.push(cursor)
    cursor =
      rule.repeat === 'monthly'
        ? monthKey(addDays(startOfMonth(cursor), -1))
        : addDays(cursor, -7)
  }
  return periods.reverse()
}

export interface BadgeCalibration {
  data: AppData
  added: BadgeAward[]
  /** 启动校准只提示、不扣减：这些勋章等待家长核对 */
  pending: BadgeAward[]
  /** 兼容旧调用方：启动校准不再自动收回 */
  revoked: BadgeAward[]
}

/**
 * 勋章校准：数据合并、恢复或启动时，把勋章重新对齐到真实记录。
 * 1. 把不再满足条件的勋章记为“待核对”，只写审计，不扣余额；
 * 2. 补发累计型、等级型漏发的勋章；
 * 3. 回补历史周/月周期勋章；
 * 4. 回补曾经达到过的连续类勋章（按达标当天记日期）。
 * 幂等：同一份数据重复执行不会重复发奖，也不会重复写待核对审计。
 */
export function calibrateBadges(data: AppData): BadgeCalibration {
  const audited = auditUnsupportedAwards(data)
  const base = audited.data
  const existing = new Set(base.awards.map((award) => awardKey(award)))
  const added: BadgeAward[] = []
  const today = todayKey()
  const now = new Date().toISOString()
  const tombstonedRules = calibrationRuleTombstones(base)

  const push = (
    childId: string,
    rule: BadgeRule,
    options: { date: string; period?: string; level?: number }
  ): void => {
    const level = options.level ?? 1
    const key = awardKey({ childId, ruleId: rule.id, period: options.period, level })
    if (existing.has(key)) return
    existing.add(key)
    added.push({
      id: uid('award'),
      childId,
      ruleId: rule.id,
      date: options.date,
      at:
        options.date === today
          ? now
          : new Date(`${options.date}T12:00:00`).toISOString(),
      ...(options.period ? { period: options.period } : {}),
      level,
      medals: TIER_MEDALS[levelTier(rule.tier, level)]
    })
  }

  for (const child of base.children) {
    const metrics = computeMetrics(base, child.id)
    for (const rule of base.rules) {
      if (!rule.enabled) continue
      if (tombstonedRules.has(rule.id)) continue

      if (rule.levels?.length) {
        const levels = [...rule.levels].sort((a, b) => a - b)
        const value = roundValue(
          ruleValue(rule, metrics),
          badgeRoundBaseline(base, child.id, rule.id)
        )
        for (let index = 0; index < levels.length; index += 1) {
          if (value < levels[index]) break
          push(child.id, rule, { date: today, level: index + 1 })
        }
        continue
      }

      if (rule.repeat) {
        for (const period of periodsFor(base, child.id, rule, today)) {
          const stats = computePeriodStats(base, child.id, activeActivities(base, child.id), rule, period)
          if (repeatValue(rule, stats) < rule.threshold) continue
          const end = rule.repeat === 'monthly' ? endOfMonth(period) : addDays(period, 6)
          push(child.id, rule, {
            date: end > today ? today : end,
            period
          })
        }
        continue
      }

      if (rule.type === 'streak') {
        const exempt = neutralDateSet(base, child.id)
        const peak = streakPeak(
          new Set(
            base.checkins
              .filter((checkin) => checkin.childId === child.id)
              .map((checkin) => checkin.date)
          ),
          rule.threshold,
          exempt
        )
        if (peak.value >= rule.threshold) push(child.id, rule, { date: peak.date })
        continue
      }

      if (rule.type === 'ledgerStreak') {
        const peak = streakPeak(
          new Set(
            (base.ledger ?? [])
              .filter((entry) => entry.childId === child.id && !entry.allowanceId)
              .map((entry) => entry.date)
          ),
          rule.threshold
        )
        if (peak.value >= rule.threshold) push(child.id, rule, { date: peak.date })
        continue
      }

      if (rule.type === 'workWeeks') {
        const peak = workWeekPeak(base, child.id, rule.threshold)
        if (peak.value >= rule.threshold) push(child.id, rule, { date: peak.date })
        continue
      }

      if (ruleValue(rule, metrics) >= rule.threshold) {
        push(child.id, rule, { date: today })
      }
    }
  }

  if (added.length === 0) {
    return { data: base, added, pending: audited.pending, revoked: [] }
  }
  return {
    data: { ...base, awards: [...base.awards, ...added] },
    added,
    pending: audited.pending,
    revoked: []
  }
}

/** 截止指定日期的连续打卡天数（含当天） */
function streakEndingOn(data: AppData, childId: string, date: string): number {
  const dates = new Set(
    data.checkins.filter((checkin) => checkin.childId === childId).map((checkin) => checkin.date)
  )
  const exempt = neutralDateSet(data, childId)
  const cursor = dates.has(date) ? date : addDays(date, -1)
  return walkDayStreak(dates, exempt, cursor)
}

/** 截止指定日期所在周的连续有作品周数 */
function workWeekStreakEndingOn(data: AppData, childId: string, date: string): number {
  const workActivityIds = new Set(
    data.activities.filter((activity) => activity.type === 'work').map((activity) => activity.id)
  )
  const weeks = new Set(
    data.checkins
      .filter((checkin) => checkin.childId === childId && workActivityIds.has(checkin.activityId))
      .map((checkin) => startOfWeek(checkin.date))
  )
  let cursor = weeks.has(startOfWeek(date)) ? startOfWeek(date) : addDays(startOfWeek(date), -7)
  let streak = 0
  while (weeks.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -7)
  }
  return streak
}

/** 截止指定日期的连续记账天数（含当天） */
function ledgerStreakEndingOn(data: AppData, childId: string, date: string): number {
  const dates = new Set(
    (data.ledger ?? [])
      .filter((entry) => entry.childId === childId)
      .map((entry) => entry.date)
  )
  let cursor = dates.has(date) ? date : addDays(date, -1)
  let streak = 0
  while (dates.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

/** 按勋章获得时的日期评估历史型指标，避免撤销后续打卡误伤更早的连续记录 */
function awardValue(
  rule: BadgeRule,
  metrics: Metrics,
  data: AppData,
  childId: string,
  award: BadgeAward
): number {
  if (rule.type === 'streak') return streakEndingOn(data, childId, award.date)
  if (rule.type === 'ledgerStreak') return ledgerStreakEndingOn(data, childId, award.date)
  if (rule.type === 'workWeeks') return workWeekStreakEndingOn(data, childId, award.date)
  return ruleValue(rule, metrics)
}

function awardStillEarned(data: AppData, rule: BadgeRule, award: BadgeAward): boolean {
  if (rule.type === 'goalDone') {
    const goal = (data.goals ?? []).find((item) => item.id === rule.goalId)
    return Boolean(goal && goal.status === 'done')
  }

  const activities = activeActivities(data, award.childId)
  if (rule.repeat && award.period && !rule.levels?.length) {
    const stats = computePeriodStats(data, award.childId, activities, rule, award.period)
    return repeatValue(rule, stats) >= rule.threshold
  }

  const metrics = computeMetrics(data, award.childId)
  const value = awardValue(rule, metrics, data, award.childId, award)
  if (rule.levels?.length) {
    const levels = [...rule.levels].sort((a, b) => a - b)
    const threshold = levels[(award.level ?? 1) - 1] ?? rule.threshold
    return value >= threshold
  }
  return value >= rule.threshold
}

/** 审计明细的展示上限；账本记录本身不截断，余额计算与展示条数无关 */
export const CALIBRATION_AUDIT_LIMIT = 50

export interface AuditSource {
  kind: 'checkin' | 'ledger'
  /** 被删除的打卡 / 记账记录 id */
  id: string
  /** 原记录发生时间，写入 occurredAt */
  occurredAt?: string
}

/** 校准审计的稳定 id：同一 awardKey 重复启动只会命中同一条，避免重复写账 */
export function calibrationAdjustmentId(award: BadgeAward): string {
  return `cal_${award.childId}_${award.ruleId}_${award.period ?? 'once'}_${award.level ?? 1}`
}

function unsupportedAwards(data: AppData): BadgeAward[] {
  return data.awards.filter((award) => {
    const rule = data.rules.find((item) => item.id === award.ruleId)
    // 已停用、已删除规则的历史勋章保留，与勋章墙展示规则一致
    if (!rule || !rule.enabled) return false
    return !awardStillEarned(data, rule, award)
  })
}

function auditedRuleTombstones(data: AppData, sourceIds: Iterable<string>): Set<string> {
  const ids = new Set(sourceIds)
  return new Set(
    data.medalAdjustments
      .filter(
        (item) =>
          item.kind === 'deduction' && item.sourceId && item.ruleId && ids.has(item.sourceId)
      )
      .map((item) => item.ruleId as string)
  )
}

function calibrationRuleTombstones(data: AppData): Set<string> {
  const present = new Set([
    ...data.checkins.map((item) => item.id),
    ...(data.ledger ?? []).map((item) => item.id)
  ])
  return auditedRuleTombstones(data, present)
}

/**
 * 启动校准只做审计：把不再满足条件的勋章记为“待核对”，不收回、不改余额。
 * 同一 awardKey 重复启动不会重复写；家长可在勋章页看到待核对数量后自行处理。
 */
export function auditUnsupportedAwards(data: AppData): { data: AppData; pending: BadgeAward[] } {
  const pending = unsupportedAwards(data)
  if (pending.length === 0) return { data, pending }

  const at = new Date().toISOString()
  const existing = new Set(data.medalAdjustments.map((item) => item.id))
  let medalAdjustments = data.medalAdjustments
  for (const award of pending) {
    const amount = award.medals ?? 1
    if (amount <= 0) continue
    const id = calibrationAdjustmentId(award)
    if (existing.has(id)) continue
    const ruleName = data.rules.find((item) => item.id === award.ruleId)?.name ?? award.ruleId
    medalAdjustments = [
      ...medalAdjustments,
      {
        id,
        childId: award.childId,
        amount: -amount,
        reason: `勋章校准·待核对「${ruleName}」`,
        at,
        occurredAt: award.at,
        by: 'system',
        kind: 'calibration',
        sourceId: award.id,
        ruleId: award.ruleId,
        date: award.date
      }
    ]
    existing.add(id)
  }
  return { data: { ...data, medalAdjustments }, pending }
}

/**
 * 删除打卡 / 记账后收回不再满足条件的勋章（余额照常扣减），
 * 并为每条收回写一条 deduction 审计（金额、occurredAt、来源记录 id 与规则 id）。
 * 审计行不参与余额计算，避免同一次扣除被记两遍。
 */
export function revokeUnsupportedAwards(
  data: AppData,
  options: { source?: AuditSource } = {}
): { data: AppData; revoked: BadgeAward[] } {
  if (data.awards.length === 0) return { data, revoked: [] }
  const revoked = unsupportedAwards(data)
  if (revoked.length === 0) return { data, revoked }
  const revokedIds = new Set(revoked.map((award) => award.id))
  const awards = data.awards.filter((award) => !revokedIds.has(award.id))
  if (!options.source) return { data: { ...data, awards }, revoked }

  const source = options.source
  const at = new Date().toISOString()
  const existing = new Set(data.medalAdjustments.map((item) => item.id))
  let medalAdjustments = data.medalAdjustments
  for (const award of revoked) {
    const amount = award.medals ?? 1
    if (amount <= 0) continue
    const id = `ded_${source.kind}_${source.id}_${awardKey(award)}`
    if (existing.has(id)) continue
    const ruleName = data.rules.find((item) => item.id === award.ruleId)?.name ?? award.ruleId
    medalAdjustments = [
      ...medalAdjustments,
      {
        id,
        childId: award.childId,
        amount: -amount,
        reason: `删除${source.kind === 'checkin' ? '打卡' : '记账'}·收回「${ruleName}」`,
        at,
        occurredAt: source.occurredAt ?? at,
        by: 'system',
        kind: 'deduction',
        sourceId: source.id,
        ruleId: award.ruleId,
        date: award.date
      }
    ]
    existing.add(id)
  }
  return { data: { ...data, awards, medalAdjustments }, revoked }
}

export interface MedalLogGroup {
  key: string
  ruleId?: string
  count: number
  amount: number
}

/** 勋章小账本超出展示上限后，把更早的记录按规则汇总，不删除账本行 */
export function olderMedalLogGroups(
  adjustments: readonly MedalAdjustment[],
  limit = CALIBRATION_AUDIT_LIMIT
): MedalLogGroup[] {
  const older = [...adjustments].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(limit)
  const groups = new Map<string, MedalLogGroup>()
  for (const item of older) {
    const key = item.ruleId ?? item.kind ?? 'other'
    const group = groups.get(key) ?? { key, ruleId: item.ruleId, count: 0, amount: 0 }
    group.count += 1
    group.amount += item.amount
    groups.set(key, group)
  }
  return [...groups.values()]
}

export function currentStreak(data: AppData, childId: string): number {
  return computeMetrics(data, childId).streak
}

export function balanceOf(
  data: AppData,
  childId: string
): { earned: number; adjusted: number; spent: number; balance: number } {
  const earned = data.awards
    .filter((a) => a.childId === childId)
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const adjusted = data.medalAdjustments
    .filter(
      (item) =>
        item.childId === childId && item.kind !== 'calibration' && item.kind !== 'deduction'
    )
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
