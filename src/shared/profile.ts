import type { AppData, Category, WorkGroup } from './types'
import type { StudyHomework } from './study'
import { addDays, localDayKey, todayKey } from './date'
import {
  isKnowledgeDue,
  knowledgeOf,
  masteryOfCard,
  summarizeStudy
} from './study-logic'
import { civilCount, isClosedHabitStatus } from './habits'

/** 稳定性观察窗口（天） */
export const STABILITY_WINDOW = 14
/** 近期对比窗口（天）：近 7 天 vs 前 7 天 */
export const RECENT_WINDOW = 7
/** 兴趣偏好统计窗口（天） */
export const INTEREST_WINDOW = 30

const CATEGORY_META: Record<Category, { label: string; emoji: string }> = {
  reading: { label: '阅读', emoji: '📖' },
  sport: { label: '运动', emoji: '⚽' },
  habit: { label: '生活习惯', emoji: '🌿' },
  chores: { label: '家务劳动', emoji: '🧹' },
  talent: { label: '兴趣特长', emoji: '🎨' },
  create: { label: '创作表达', emoji: '✏️' }
}

const WORK_GROUP_META: Record<WorkGroup, { label: string; emoji: string }> = {
  code: { label: '编程', emoji: '💻' },
  ai: { label: 'AI 探索', emoji: '🤖' },
  art: { label: '艺术手工', emoji: '🎨' }
}

export type ProfileLevel = 'stable' | 'okay' | 'shaky' | 'insufficient'
export type ProfileTrend = 'up' | 'down' | 'flat'
export type ProfileWeaknessKind = 'knowledge' | 'subject' | 'homework' | 'habit'
export type ProfileSeverity = 'high' | 'medium' | 'low'

export interface ProfileStability {
  /** 0–100；样本不足时为 null */
  score: number | null
  level: ProfileLevel
  /** 窗口内有打卡记录的天数 */
  activeDays: number
  activeDaysWindow: number
  /** 当前连续打卡天数 */
  streak: number
  /** 习惯提醒记录数与已闭环数 */
  habitTotal: number
  habitResolved: number
  /** 作业完成率 0–1；无作业时为 null */
  homeworkCompletion: number | null
}

export interface ProfileWeakness {
  kind: ProfileWeaknessKind
  label: string
  detail: string
  severity: ProfileSeverity
}

export interface ProfileInterest {
  label: string
  emoji: string
  count: number
  source: 'category' | 'work' | 'epic'
}

export interface ProfileDelta {
  current: number
  previous: number
  delta: number
  trend: ProfileTrend
}

export interface ProfileRecentChange {
  checkins: ProfileDelta
  works: ProfileDelta
  homeworkDone: ProfileDelta
  badges: ProfileDelta
  overall: ProfileTrend
  /** 一句话归纳 */
  summary: string
}

export interface ProfileTotals {
  checkins: number
  works: number
  badges: number
  epicStages: number
  goalsActive: number
  civilMoments: number
}

export interface ChildProfile {
  childId: string
  generatedAt: string
  stability: ProfileStability
  weaknesses: ProfileWeakness[]
  interests: ProfileInterest[]
  recent: ProfileRecentChange
  totals: ProfileTotals
}

function inRange(date: string, start: string, end: string): boolean {
  return date >= start && date <= end
}

/** 连续打卡天数：今天未打卡则从昨天起算，与看板口径一致 */
function streakOf(data: AppData, childId: string, today: string): number {
  const dates = new Set(
    data.checkins
      .filter((item) => item.childId === childId && !item.repair)
      .map((item) => item.date)
  )
  let cursor = dates.has(today) ? today : addDays(today, -1)
  let count = 0
  while (dates.has(cursor) && count < 3650) {
    count += 1
    cursor = addDays(cursor, -1)
  }
  return count
}

function levelOfScore(score: number | null): ProfileLevel {
  if (score === null) return 'insufficient'
  if (score >= 75) return 'stable'
  if (score >= 50) return 'okay'
  return 'shaky'
}

function deltaOf(current: number, previous: number): ProfileDelta {
  const delta = current - previous
  const trend: ProfileTrend = Math.abs(delta) <= 1 ? 'flat' : delta > 0 ? 'up' : 'down'
  return { current, previous, delta, trend }
}

function severityOf(mastery: number, lapses: number): ProfileSeverity {
  if (mastery < 0.35 || lapses >= 3) return 'high'
  if (mastery < 0.55 || lapses >= 1) return 'medium'
  return 'low'
}

/** 汇总一个孩子跨打卡、习惯、学习、史诗、作品的四维度画像，全部本地计算、不落库。 */
export function buildChildProfile(
  data: AppData | null,
  childId: string,
  today: string = todayKey()
): ChildProfile {
  const empty: ChildProfile = {
    childId,
    generatedAt: new Date().toISOString(),
    stability: {
      score: null,
      level: 'insufficient',
      activeDays: 0,
      activeDaysWindow: STABILITY_WINDOW,
      streak: 0,
      habitTotal: 0,
      habitResolved: 0,
      homeworkCompletion: null
    },
    weaknesses: [],
    interests: [],
    recent: {
      checkins: deltaOf(0, 0),
      works: deltaOf(0, 0),
      homeworkDone: deltaOf(0, 0),
      badges: deltaOf(0, 0),
      overall: 'flat',
      summary: '还在积累数据，坚持记录后这里会慢慢呈现变化。'
    },
    totals: { checkins: 0, works: 0, badges: 0, epicStages: 0, goalsActive: 0, civilMoments: 0 }
  }

  if (!data) return empty

  const checkins = data.checkins.filter((item) => item.childId === childId)
  const activeCheckins = checkins.filter((item) => !item.repair)
  const activities = data.activities
  const activityById = new Map(activities.map((item) => [item.id, item]))

  // ---------- 稳定性 ----------
  const stabilityStart = addDays(today, -(STABILITY_WINDOW - 1))
  const windowCheckins = activeCheckins.filter((c) => inRange(c.date, stabilityStart, today))
  const activeDays = new Set(windowCheckins.map((c) => c.date)).size
  const streak = streakOf(data, childId, today)

  const observations = (data.habitObservations ?? []).filter((o) => o.childId === childId)
  const reminderRecent = observations.filter(
    (o) => o.kind === 'reminder' && inRange(o.date, stabilityStart, today)
  )
  const habitResolved = reminderRecent.filter((o) => isClosedHabitStatus(o.status)).length
  const habitTotal = reminderRecent.length
  const habitRate = habitTotal > 0 ? habitResolved / habitTotal : null

  const homework = (data.studyHomework ?? []).filter((h) => h.childId === childId)
  const homeworkRecent = homework.filter((h) => inRange(h.date, stabilityStart, today))
  const homeworkDoneRecent = homeworkRecent.filter((h) => h.status !== 'assigned')
  const homeworkCompletion =
    homeworkRecent.length > 0 ? homeworkDoneRecent.length / homeworkRecent.length : null

  const parts: { value: number; weight: number }[] = [
    { value: activeDays / STABILITY_WINDOW, weight: 0.4 },
    { value: Math.min(1, streak / STABILITY_WINDOW), weight: 0.2 }
  ]
  if (habitRate !== null) parts.push({ value: habitRate, weight: 0.2 })
  if (homeworkCompletion !== null) parts.push({ value: homeworkCompletion, weight: 0.2 })
  const totalWeight = parts.reduce((sum, p) => sum + p.weight, 0)
  const stabilityScore =
    totalWeight === 0
      ? null
      : Math.round((100 * parts.reduce((sum, p) => sum + p.value * p.weight, 0)) / totalWeight)

  const stability: ProfileStability = {
    score: stabilityScore,
    level: levelOfScore(stabilityScore),
    activeDays,
    activeDaysWindow: STABILITY_WINDOW,
    streak,
    habitTotal,
    habitResolved,
    homeworkCompletion
  }

  // ---------- 薄弱项 ----------
  const weaknesses: ProfileWeakness[] = []
  const study = summarizeStudy(
    {
      homework: data.studyHomework,
      scores: data.studyScores,
      knowledge: data.studyKnowledge
    },
    childId,
    today
  )

  const cards = knowledgeOf(data.studyKnowledge, childId)
  for (const card of cards) {
    const mastery = masteryOfCard(card)
    const dueToday = isKnowledgeDue(card, today)
    const weak = mastery < 0.55 || card.lapses >= 2 || dueToday
    if (!weak) continue
    const pieces = [`掌握度 ${Math.round(mastery * 100)}%`]
    if (card.lapses > 0) pieces.push(`遗忘 ${card.lapses} 次`)
    if (dueToday) pieces.push('今天待复习')
    weaknesses.push({
      kind: 'knowledge',
      label: `${card.subject} · ${card.name}`,
      detail: pieces.join('，'),
      severity: severityOf(mastery, card.lapses)
    })
  }

  for (const subject of study.subjects) {
    const avg = subject.avgScoreRate
    const lowScore = avg !== null && avg < 0.6
    const down = subject.trend === 'down'
    const lowCompletion = subject.assigned > 0 && subject.completionRate < 0.6
    if (!lowScore && !down && !lowCompletion) continue
    const detail: string[] = []
    if (avg !== null) detail.push(`平均得分 ${Math.round(avg * 100)}%`)
    if (lowCompletion) detail.push(`作业完成 ${subject.done}/${subject.assigned}`)
    if (down) detail.push('成绩有所下滑')
    const severity: ProfileSeverity = avg !== null && avg < 0.45 ? 'high' : 'medium'
    weaknesses.push({
      kind: 'subject',
      label: subject.subject,
      detail: detail.join('，') || '需要继续关注',
      severity
    })
  }

  const overdueHomework = homework.filter(
    (h) => h.status === 'assigned' && h.dueDate && h.dueDate < today
  )
  for (const item of overdueHomework.slice(0, 4)) {
    weaknesses.push({
      kind: 'homework',
      label: `${item.subject} · ${item.title}`,
      detail: `已超过截止日期 ${item.dueDate} 尚未完成`,
      severity: 'medium'
    })
  }

  const nowIso = new Date().toISOString()
  const pendingHabits = observations.filter(
    (o) => o.status === 'pending_repair' && Date.parse(o.repairDeadline) > Date.parse(nowIso)
  )
  for (const item of pendingHabits.slice(0, 4)) {
    weaknesses.push({
      kind: 'habit',
      label: item.title,
      detail: item.expectedAction || '待完成自证修复',
      severity: 'low'
    })
  }

  const severityRank: Record<ProfileSeverity, number> = { high: 0, medium: 1, low: 2 }
  weaknesses.sort((a, b) => severityRank[a.severity] - severityRank[b.severity])

  // ---------- 兴趣偏好 ----------
  const interestMap = new Map<string, ProfileInterest>()
  const addInterest = (label: string, emoji: string, count: number, source: ProfileInterest['source']) => {
    if (count <= 0) return
    const key = `${source}:${label}`
    const existing = interestMap.get(key)
    if (existing) existing.count += count
    else interestMap.set(key, { label, emoji, count, source })
  }

  const interestStart = addDays(today, -(INTEREST_WINDOW - 1))
  const recentCheckins = activeCheckins.filter((c) => inRange(c.date, interestStart, today))
  const categoryCount = new Map<Category, number>()
  const groupCount = new Map<WorkGroup, number>()
  for (const checkin of recentCheckins) {
    const activity = activityById.get(checkin.activityId)
    if (!activity) continue
    categoryCount.set(activity.category, (categoryCount.get(activity.category) ?? 0) + 1)
    if ((activity.type === 'work' || checkin.images?.length) && activity.group) {
      groupCount.set(activity.group, (groupCount.get(activity.group) ?? 0) + 1)
    }
  }
  for (const [category, count] of categoryCount) {
    const meta = CATEGORY_META[category]
    addInterest(meta.label, meta.emoji, count, 'category')
  }
  for (const [group, count] of groupCount) {
    const meta = WORK_GROUP_META[group]
    addInterest(meta.label, meta.emoji, count, 'work')
  }

  const epicRecords = (data.epicStageRecords ?? []).filter((r) => r.childId === childId)
  const epicCount = new Map<string, ProfileInterest>()
  for (const record of epicRecords) {
    const existing = epicCount.get(record.stageTitle)
    if (existing) existing.count += 1
    else epicCount.set(record.stageTitle, {
      label: record.stageTitle,
      emoji: record.stageEmoji || '🏅',
      count: 1,
      source: 'epic' as const
    })
  }
  for (const item of epicCount.values()) interestMap.set(`epic:${item.label}`, item)

  const interests = [...interestMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 6)

  // ---------- 近期变化：近 7 天 vs 前 7 天 ----------
  const curStart = addDays(today, -(RECENT_WINDOW - 1))
  const prevStart = addDays(today, -(RECENT_WINDOW * 2 - 1))
  const prevEnd = addDays(today, -RECENT_WINDOW)

  const checkinsIn = (start: string, end: string) =>
    activeCheckins.filter((c) => inRange(c.date, start, end))
  const recordings = (data.recordings ?? []).filter((r) => r.childId === childId)
  const worksIn = (start: string, end: string) => {
    const checked = checkinsIn(start, end).filter((c) => (c.images?.length ?? 0) > 0).length
    const recorded = recordings.filter((r) => inRange(r.date, start, end)).length
    return checked + recorded
  }
  const homeworkDoneIn = (start: string, end: string) =>
    homework.filter((h) => h.status !== 'assigned' && inRange(h.date, start, end)).length
  const awards = (data.awards ?? []).filter((a) => a.childId === childId)
  const badgesIn = (start: string, end: string) => awards.filter((a) => inRange(a.date, start, end)).length

  const recent: ProfileRecentChange = {
    checkins: deltaOf(checkinsIn(curStart, today).length, checkinsIn(prevStart, prevEnd).length),
    works: deltaOf(worksIn(curStart, today), worksIn(prevStart, prevEnd)),
    homeworkDone: deltaOf(homeworkDoneIn(curStart, today), homeworkDoneIn(prevStart, prevEnd)),
    badges: deltaOf(badgesIn(curStart, today), badgesIn(prevStart, prevEnd)),
    overall: 'flat',
    summary: ''
  }

  const up = [recent.checkins, recent.works, recent.homeworkDone, recent.badges].filter(
    (d) => d.trend === 'up'
  ).length
  const down = [recent.checkins, recent.works, recent.homeworkDone, recent.badges].filter(
    (d) => d.trend === 'down'
  ).length
  recent.overall = up > down ? 'up' : down > up ? 'down' : 'flat'
  recent.summary = recentSummary(recent)

  // ---------- 累计 ----------
  const totals: ProfileTotals = {
    checkins: activeCheckins.length,
    works: activeCheckins.filter((c) => (c.images?.length ?? 0) > 0).length + recordings.length,
    badges: awards.length,
    epicStages: epicRecords.length,
    goalsActive: (data.goals ?? []).filter((g) => g.childId === childId && g.status === 'active').length,
    civilMoments: civilCount(data, childId)
  }

  return {
    childId,
    generatedAt: new Date().toISOString(),
    stability,
    weaknesses,
    interests,
    recent,
    totals
  }
}

function recentSummary(recent: ProfileRecentChange): string {
  const parts: string[] = []
  if (recent.checkins.trend !== 'flat') {
    parts.push(recent.checkins.trend === 'up' ? '打卡更主动了' : '打卡有所减少')
  }
  if (recent.works.trend !== 'flat') {
    parts.push(recent.works.trend === 'up' ? '作品产出增多' : '作品产出减少')
  }
  if (recent.homeworkDone.trend !== 'flat') {
    parts.push(recent.homeworkDone.trend === 'up' ? '作业完成更及时' : '作业推进变慢')
  }
  if (recent.badges.trend !== 'flat') {
    parts.push(recent.badges.trend === 'up' ? '收获勋章更多' : '勋章增长放缓')
  }
  if (parts.length === 0) return '近一周和上一周基本持平，保持稳定节奏。'
  return parts.join('，') + '。'
}

/** 供电视端 / 看板使用的精简画像：只保留展示必需的字段，避免 payload 膨胀。 */
export function slimProfile(profile: ChildProfile) {
  return {
    stability: {
      score: profile.stability.score,
      level: profile.stability.level,
      streak: profile.stability.streak,
      activeDays: profile.stability.activeDays
    },
    weaknesses: profile.weaknesses.slice(0, 3).map((w) => ({
      label: w.label,
      detail: w.detail,
      severity: w.severity
    })),
    interests: profile.interests.slice(0, 4).map((i) => ({
      label: i.label,
      emoji: i.emoji,
      count: i.count
    })),
    recent: { overall: profile.recent.overall, summary: profile.recent.summary }
  }
}

export type SlimProfile = ReturnType<typeof slimProfile>
