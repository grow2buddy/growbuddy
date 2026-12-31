import type { Activity, AppData, Checkin, HabitObservation } from '../../types'
import { activityAppliesToChild } from '../../activityScope'
import { addDays, startOfWeekKey } from '../time'
import type { CoachAction, CoachCandidate, CoachFacts, CoachTrigger } from './types'

/** 规则需要的有效打卡（补签不算真实打卡） */
function validCheckins(data: AppData, childId: string): Checkin[] {
  return data.checkins.filter(
    (checkin) => checkin.childId === childId && checkin.repair !== true
  )
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86400000)
}

function countInRange(checkins: Checkin[], start: string, end: string): number {
  return checkins.filter((checkin) => checkin.date >= start && checkin.date < end).length
}

/** 连续打卡天数：今天有打卡从今天算，否则从昨天算 */
function childStreak(checkins: Checkin[], today: string): number {
  const dates = new Set(checkins.map((checkin) => checkin.date))
  let cursor = dates.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (dates.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

function activeActivities(data: AppData, childId?: string): Activity[] {
  return data.activities.filter(
    (activity) => !activity.archived && activityAppliesToChild(activity, childId)
  )
}

function clip(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) : text
}

function action(
  type: CoachAction['type'],
  title: string,
  steps: string[],
  childId: string,
  time = '19:30'
): CoachAction {
  return { type, title, steps: steps.map((step) => clip(step, 20)).slice(0, 3), time, childId }
}

function candidate(
  trigger: CoachTrigger,
  priority: CoachCandidate['priority'],
  refId: string,
  title: string,
  facts: CoachFacts,
  defaultAction: CoachAction,
  allowedActions: CoachAction['type'][]
): CoachCandidate {
  return { trigger, priority, refId, title, facts, defaultAction, allowedActions }
}

/** inactive_3d：连续 ≥3 天无有效打卡；没有任何历史打卡不触发，避免新家庭误报 */
function inactiveRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string,
  checkins: Checkin[]
): CoachCandidate | null {
  if (checkins.length === 0) return null
  const last = [...checkins].sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  if (!last) return null
  const daysInactive = dayDiff(last.date, today)
  if (daysInactive < 3) return null
  const lastActivityName =
    data.activities.find((activity) => activity.id === last.activityId)?.name ?? '打卡'
  return candidate(
    'inactive_3d',
    1,
    last.activityId,
    `已经 ${daysInactive} 天没有打卡`,
    {
      childId,
      childName,
      trigger: 'inactive_3d',
      lastDate: last.date,
      daysInactive,
      lastActivityName,
      dataDate: today
    },
    action('task', '今晚从最容易的一项开始', [`先做「${lastActivityName}」`], childId),
    ['task']
  )
}

/** weekly_goal_at_risk：本周剩余 ≤2 天，某项目完成数低于周目标 */
function weeklyGoalRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string,
  checkins: Checkin[]
): CoachCandidate | null {
  const weekStart = startOfWeekKey(today)
  const nextWeekStart = addDays(weekStart, 7)
  const remainingDays = Math.max(0, dayDiff(today, nextWeekStart))
  if (remainingDays > 2) return null
  // 本周完全没有打卡说明还没启动，交给 inactive_3d，不在这里猜
  if (countInRange(checkins, weekStart, nextWeekStart) === 0) return null

  const gaps = activeActivities(data, childId)
    .map((activity) => {
      const goal = Math.max(1, activity.weeklyGoal)
      const done = checkins.filter(
        (checkin) =>
          checkin.activityId === activity.id &&
          checkin.date >= weekStart &&
          checkin.date < nextWeekStart
      ).length
      return { activity, goal, done, missing: goal - done }
    })
    .filter((row) => row.missing > 0)
    .sort((a, b) => b.missing - a.missing)
  const top = gaps[0]
  if (!top) return null
  return candidate(
    'weekly_goal_at_risk',
    2,
    top.activity.id,
    `「${top.activity.name}」本周还差 ${top.missing} 次`,
    {
      childId,
      childName,
      trigger: 'weekly_goal_at_risk',
      activityName: top.activity.name,
      done: top.done,
      goal: top.goal,
      missing: top.missing,
      remainingDays,
      dataDate: today
    },
    action('task', '安排一次补足', [`今天做「${top.activity.name}」`], childId),
    ['task', 'reminder']
  )
}

interface FullWeeks {
  prevWeekStart: string
  lastWeekStart: string
  weekStart: string
}

function fullWeeks(today: string): FullWeeks {
  const weekStart = startOfWeekKey(today)
  const lastWeekStart = addDays(weekStart, -7)
  const prevWeekStart = addDays(weekStart, -14)
  return { prevWeekStart, lastWeekStart, weekStart }
}

/** 两个完整周的历史是否足够（至少 14 天前就有打卡） */
function hasTwoWeekHistory(checkins: Checkin[], today: string): boolean {
  if (checkins.length === 0) return false
  const earliest = [...checkins].sort((a, b) => a.date.localeCompare(b.date))[0].date
  return dayDiff(earliest, today) >= 14
}

/** goal_too_high：连续两周完成 < 目标 50% */
function goalTooHighRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string,
  checkins: Checkin[]
): CoachCandidate | null {
  if (!hasTwoWeekHistory(checkins, today)) return null
  const { prevWeekStart, lastWeekStart, weekStart } = fullWeeks(today)
  for (const activity of activeActivities(data, childId)) {
    const goal = Math.max(1, activity.weeklyGoal)
    const donePrev2 = countInRange(
      checkins.filter((checkin) => checkin.activityId === activity.id),
      prevWeekStart,
      lastWeekStart
    )
    const donePrev1 = countInRange(
      checkins.filter((checkin) => checkin.activityId === activity.id),
      lastWeekStart,
      weekStart
    )
    if (donePrev2 >= goal * 0.5 || donePrev1 >= goal * 0.5) continue
    return candidate(
      'goal_too_high',
      3,
      activity.id,
      `「${activity.name}」连续两周不到目标一半`,
      {
        childId,
        childName,
        trigger: 'goal_too_high',
        activityName: activity.name,
        donePrev2,
        donePrev1,
        goal,
        dataDate: today
      },
      action('none', '建议下调周目标', [], childId),
      ['none']
    )
  }
  return null
}

/** goal_too_low_or_streak：连续两周 ≥90% 目标且连续 ≥14 天 */
function goalTooLowRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string,
  checkins: Checkin[]
): CoachCandidate | null {
  if (!hasTwoWeekHistory(checkins, today)) return null
  const streakDays = childStreak(checkins, today)
  if (streakDays < 14) return null
  const { prevWeekStart, lastWeekStart, weekStart } = fullWeeks(today)
  for (const activity of activeActivities(data, childId)) {
    const goal = Math.max(1, activity.weeklyGoal)
    const donePrev2 = countInRange(
      checkins.filter((checkin) => checkin.activityId === activity.id),
      prevWeekStart,
      lastWeekStart
    )
    const donePrev1 = countInRange(
      checkins.filter((checkin) => checkin.activityId === activity.id),
      lastWeekStart,
      weekStart
    )
    if (donePrev2 < goal * 0.9 || donePrev1 < goal * 0.9) continue
    return candidate(
      'goal_too_low_or_streak',
      4,
      activity.id,
      `连续 ${streakDays} 天打卡，「${activity.name}」一直达标`,
      {
        childId,
        childName,
        trigger: 'goal_too_low_or_streak',
        activityName: activity.name,
        donePrev2,
        donePrev1,
        goal,
        streakDays,
        dataDate: today
      },
      action('none', '今晚具体表扬一次', [], childId),
      ['none']
    )
  }
  return null
}

function repairCountOf(observation: HabitObservation): boolean {
  if (observation.kind !== 'reminder') return false
  return observation.status === 'repaired' || Boolean(observation.repairedAt)
}

/** repair_repeat：14 天内同一公约修复 ≥3 次 */
function repairRepeatRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string
): CoachCandidate | null {
  const since = addDays(today, -13)
  const groups = new Map<string, HabitObservation[]>()
  for (const observation of data.habitObservations ?? []) {
    if (observation.childId !== childId) continue
    if (observation.date < since || observation.date > today) continue
    if (!repairCountOf(observation)) continue
    const key = observation.ruleId || observation.title
    const list = groups.get(key) ?? []
    list.push(observation)
    groups.set(key, list)
  }
  let best: { key: string; list: HabitObservation[] } | null = null
  for (const [key, list] of groups) {
    if (list.length < 3) continue
    if (!best || list.length > best.list.length) best = { key, list }
  }
  if (!best) return null
  const lastRepairDate = best.list
    .map((item) => item.date)
    .sort((a, b) => a.localeCompare(b))
    .at(-1) as string
  const habitTitle = best.list[0]?.title ?? '家庭公约'
  return candidate(
    'repair_repeat',
    5,
    best.key,
    `「${habitTitle}」两周内修复了 ${best.list.length} 次`,
    {
      childId,
      childName,
      trigger: 'repair_repeat',
      habitTitle,
      repairCount: best.list.length,
      lastRepairDate,
      dataDate: today
    },
    action('reminder', '调整环境或流程', ['把容易忘的东西放到门口'], childId),
    ['reminder']
  )
}

interface SubjectWeekValue {
  subject: string
  value: number
  samples: number
}

/** 学科一周表现：优先作业完成率，没有作业时用平均得分率 */
function subjectWeek(
  data: AppData,
  childId: string,
  start: string,
  end: string
): Map<string, SubjectWeekValue> {
  const result = new Map<string, SubjectWeekValue>()
  const homework = (data.studyHomework ?? []).filter(
    (item) => item.childId === childId && item.date >= start && item.date < end
  )
  const bySubject = new Map<string, { total: number; done: number }>()
  for (const item of homework) {
    const row = bySubject.get(item.subject) ?? { total: 0, done: 0 }
    row.total += 1
    if (item.status === 'done' || item.status === 'reviewed') row.done += 1
    bySubject.set(item.subject, row)
  }
  for (const [subject, row] of bySubject) {
    result.set(subject, {
      subject,
      value: row.total === 0 ? 0 : Math.round((row.done / row.total) * 100),
      samples: row.total
    })
  }
  const scores = (data.studyScores ?? []).filter(
    (item) =>
      item.childId === childId &&
      item.date >= start &&
      item.date < end &&
      item.fullScore > 0
  )
  const scoreBySubject = new Map<string, { sum: number; count: number }>()
  for (const item of scores) {
    const row = scoreBySubject.get(item.subject) ?? { sum: 0, count: 0 }
    row.sum += (item.score / item.fullScore) * 100
    row.count += 1
    scoreBySubject.set(item.subject, row)
  }
  for (const [subject, row] of scoreBySubject) {
    if (result.has(subject)) continue
    result.set(subject, {
      subject,
      value: Math.round(row.sum / row.count),
      samples: row.count
    })
  }
  return result
}

/** study_decline：某学科作业完成率或平均分近两周下降 ≥10% */
function studyDeclineRule(
  data: AppData,
  childId: string,
  childName: string,
  today: string
): CoachCandidate | null {
  const { prevWeekStart, lastWeekStart, weekStart } = fullWeeks(today)
  const previous = subjectWeek(data, childId, prevWeekStart, lastWeekStart)
  const current = subjectWeek(data, childId, lastWeekStart, weekStart)
  let best: { subject: string; previousValue: number; currentValue: number; samples: number } | null =
    null
  for (const [subject, currentRow] of current) {
    const previousRow = previous.get(subject)
    if (!previousRow || previousRow.value <= 0 || currentRow.samples === 0) continue
    const decline = (previousRow.value - currentRow.value) / previousRow.value
    if (decline < 0.1) continue
    const samples = previousRow.samples + currentRow.samples
    if (!best || decline > (best.previousValue - best.currentValue) / best.previousValue) {
      best = {
        subject,
        previousValue: previousRow.value,
        currentValue: currentRow.value,
        samples
      }
    }
  }
  if (!best) return null
  const declinePct = Math.round(
    ((best.previousValue - best.currentValue) / best.previousValue) * 100
  )
  return candidate(
    'study_decline',
    6,
    best.subject,
    `「${best.subject}」近两周下降 ${declinePct}%`,
    {
      childId,
      childName,
      trigger: 'study_decline',
      subject: best.subject,
      previousValue: best.previousValue,
      currentValue: best.currentValue,
      sampleCount: best.samples,
      declinePct,
      dataDate: today
    },
    action('task', '做一次短练习', ['挑一道错题重做', '不会的圈出来问老师'], childId),
    ['task', 'reminder']
  )
}

/** milestone：连续 ≥14 天或累计打卡跨过整百里程碑 */
function milestoneRule(
  childId: string,
  childName: string,
  today: string,
  checkins: Checkin[]
): CoachCandidate | null {
  const streakDays = childStreak(checkins, today)
  const totalCheckins = checkins.length
  const todayCount = checkins.filter((checkin) => checkin.date === today).length
  const crossed =
    totalCheckins >= 100 &&
    totalCheckins - todayCount < Math.floor(totalCheckins / 100) * 100
  if (streakDays < 14 && !crossed) return null
  const facts: CoachFacts = {
    childId,
    childName,
    trigger: 'milestone',
    streakDays,
    totalCheckins,
    dataDate: today
  }
  const title =
    streakDays >= 14 ? `连续 ${streakDays} 天打卡` : `累计打卡 ${totalCheckins} 次`
  return candidate(
    'milestone',
    7,
    `milestone_${streakDays >= 14 ? 'streak' : 'total'}`,
    title,
    facts,
    action('none', '今晚具体表扬一次', [], childId),
    ['none']
  )
}

const RULE_ORDER: Record<CoachTrigger, number> = {
  inactive_3d: 1,
  weekly_goal_at_risk: 2,
  goal_too_high: 3,
  goal_too_low_or_streak: 4,
  repair_repeat: 5,
  study_decline: 6,
  milestone: 7
}

/** 单个孩子的全部候选（已按优先级排序，未做去重/抑制） */
export function buildCoachCandidates(
  data: AppData,
  childId: string,
  today: string
): CoachCandidate[] {
  const child = data.children.find((item) => item.id === childId)
  if (!child) return []
  const childName = child.name
  const checkins = validCheckins(data, childId)
  const list = [
    inactiveRule(data, childId, childName, today, checkins),
    weeklyGoalRule(data, childId, childName, today, checkins),
    goalTooHighRule(data, childId, childName, today, checkins),
    goalTooLowRule(data, childId, childName, today, checkins),
    repairRepeatRule(data, childId, childName, today),
    studyDeclineRule(data, childId, childName, today),
    milestoneRule(childId, childName, today, checkins)
  ].filter((item): item is CoachCandidate => Boolean(item))
  return list.sort((a, b) => RULE_ORDER[a.trigger] - RULE_ORDER[b.trigger])
}

/**
 * 同户每日挑选：每个孩子最多 1 条（优先级最高），全户最多 limit 条（默认 2），
 * 且必须是不同孩子。
 */
export function pickDailyCards(
  perChild: CoachCandidate[][],
  limit = 2
): CoachCandidate[] {
  const best = perChild
    .map((list) => [...list].sort((a, b) => a.priority - b.priority)[0])
    .filter((item): item is CoachCandidate => Boolean(item))
  const seen = new Set<string>()
  const picked: CoachCandidate[] = []
  for (const item of best.sort((a, b) => a.priority - b.priority)) {
    const childId = item.facts.childId
    if (seen.has(childId)) continue
    seen.add(childId)
    picked.push(item)
    if (picked.length >= limit) break
  }
  return picked
}
