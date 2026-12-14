import { quoteSourceLine, surfaceQuote } from '../../shared/quotes'
import type { AppData, ChildChannel } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import type {
  TvBoardFamily,
  TvBoardHighlight,
  TvBoardModule,
  TvBoardPayload,
  TvEpicCard
} from '../../shared/tv'
import { buildFrameChildren, buildFrameTimers, buildTrend, dateKeyOf, streakOf } from '../tvcast/board'
import { pendingTellRecords } from './epic'

const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function shiftDate(date: string, days: number): string {
  const parsed = new Date(`${date}T00:00:00`)
  if (Number.isNaN(parsed.getTime())) return date
  parsed.setDate(parsed.getDate() + days)
  return dateKeyOf(parsed)
}

function weekStartOf(today: string): string {
  const date = new Date(`${today}T00:00:00`)
  if (Number.isNaN(date.getTime())) return today
  const offset = date.getDay() === 0 ? 6 : date.getDay() - 1
  return shiftDate(today, -offset)
}

function clockOf(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

function dayLabelOf(dateKey: string, today: string): string {
  if (dateKey === today) return '今天'
  if (dateKey === shiftDate(today, -1)) return '昨天'
  const date = new Date(`${dateKey}T00:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function timeLabelOf(iso: string, today: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${dayLabelOf(dateKeyOf(date), today)} ${clockOf(iso)}`
}

function recentIso(iso: string, today: string, days: number): boolean {
  const stamp = Date.parse(iso)
  if (!Number.isFinite(stamp)) return false
  const limit = Date.parse(`${shiftDate(today, -days)}T00:00:00`)
  return stamp >= limit
}

function durationOf(seconds: number): string {
  const total = Math.max(0, Math.round(seconds))
  if (total < 60) return `${total} 秒`
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return rest > 0 ? `${minutes} 分 ${rest} 秒` : `${minutes} 分钟`
}

/** 投屏左栏的家庭概览：把各页分散的指标聚到一块 */
function buildFamily(
  data: AppData | null,
  children: TvBoardPayload['children'],
  today: string,
  channel: ChildChannel = 'tv'
): TvBoardFamily {
  const emptyTrend = buildTrend(new Map(), today)
  if (!data) {
    return {
      done: 0,
      total: 0,
      percent: 0,
      weekCheckins: 0,
      todayCheckins: 0,
      badgesToday: 0,
      longestStreak: 0,
      longestStreakName: '',
      topChildName: '',
      topChildAvatar: '',
      topChildCount: 0,
      workCount: 0,
      recordingCount: 0,
      allDoneChildren: 0,
      trend: emptyTrend
    }
  }
  const weekStart = weekStartOf(today)
  const done = children.reduce((sum, child) => sum + child.done, 0)
  const total = children.reduce((sum, child) => sum + child.total, 0)
  const weekCheckins = data.checkins.filter((item) => item.date >= weekStart && item.date <= today).length
  const todayCheckins = data.checkins.filter((item) => item.date === today).length
  const badgesToday = data.awards.filter((award) => award.date === today).length
  const workCount = data.checkins.filter((item) => (item.images?.length ?? 0) > 0).length
  const recordingCount = (data.recordings ?? []).length
  const allDoneChildren = children.filter((child) => child.total > 0 && child.done >= child.total).length

  const trendCounts = new Map<string, number>()
  for (const item of data.checkins) {
    trendCounts.set(item.date, (trendCounts.get(item.date) ?? 0) + 1)
  }

  let longestStreak = 0
  let longestStreakName = ''
  let topChildName = ''
  let topChildAvatar = ''
  let topChildCount = 0
  const weekByChild = new Map<string, number>()
  for (const item of data.checkins) {
    if (item.date >= weekStart && item.date <= today) {
      weekByChild.set(item.childId, (weekByChild.get(item.childId) ?? 0) + 1)
    }
  }
  for (const child of childrenForChannel(data.children, channel)) {
    const streak = streakOf(data, child.id, today)
    if (streak > longestStreak) {
      longestStreak = streak
      longestStreakName = child.name
    }
    const weekCount = weekByChild.get(child.id) ?? 0
    if (weekCount > topChildCount) {
      topChildCount = weekCount
      topChildName = child.name
      topChildAvatar = child.avatar
    }
  }

  return {
    done,
    total,
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    weekCheckins,
    todayCheckins,
    badgesToday,
    longestStreak,
    longestStreakName,
    topChildName,
    topChildAvatar,
    topChildCount,
    workCount,
    recordingCount,
    allDoneChildren,
    trend: buildTrend(trendCounts, today)
  }
}

/** 最近 7 天值得在电视上念一句的事：打卡、勋章、成长瞬间、录屏 */
function buildHighlights(data: AppData | null, today: string): TvBoardHighlight[] {
  if (!data) return []
  const items: TvBoardHighlight[] = []
  const nameOf = (childId: string): string =>
    data.children.find((child) => child.id === childId)?.name ?? '宝贝'

  const latestCheckin = [...data.checkins]
    .filter((item) => recentIso(item.at, today, 7))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (latestCheckin) {
    const activity = data.activities.find((item) => item.id === latestCheckin.activityId)
    items.push({
      emoji: activity?.emoji || '✅',
      title: activity ? `完成「${activity.name}」` : '完成一次打卡',
      detail: `${nameOf(latestCheckin.childId)} · ${latestCheckin.images?.length ? '还上传了照片' : '打卡成功'}`,
      timeLabel: timeLabelOf(latestCheckin.at, today),
      at: latestCheckin.at
    })
  }

  const latestAward = [...data.awards]
    .filter((award) => recentIso(award.at, today, 7))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (latestAward) {
    const rule = data.rules.find((item) => item.id === latestAward.ruleId)
    items.push({
      emoji: rule?.emoji || '🏅',
      title: `收获${rule ? `「${rule.name}」` : '一枚勋章'}`,
      detail: `${nameOf(latestAward.childId)} · 每一次坚持都算数`,
      timeLabel: timeLabelOf(latestAward.at, today),
      at: latestAward.at
    })
  }

  const latestMoment = [...(data.growthMoments ?? [])]
    .filter((moment) => recentIso(moment.at, today, 7))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (latestMoment) {
    items.push({
      emoji: latestMoment.emoji || '🌱',
      title: latestMoment.title,
      detail: `${nameOf(latestMoment.childId)} · 成长瞬间`,
      timeLabel: timeLabelOf(latestMoment.at, today),
      at: latestMoment.at
    })
  }

  const latestRecording = [...(data.recordings ?? [])]
    .filter((recording) => recentIso(recording.at, today, 7))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0]
  if (latestRecording) {
    items.push({
      emoji: '🎬',
      title: latestRecording.title,
      detail: `${nameOf(latestRecording.childId)} · ${durationOf(latestRecording.durationSec)}`,
      timeLabel: timeLabelOf(latestRecording.at, today),
      at: latestRecording.at
    })
  }

  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).slice(0, 4)
}

/**
 * 首页顶部的「全家快照」：把学习、亲子点亮、成长看板、作品展厅各自最关键的一两个数字
 * 提到今日打卡页上，家长不用切频道就知道今天四块都进行到哪了。
 */
function buildModules(
  data: AppData | null,
  weekStart: string,
  today: string,
  channel: ChildChannel = 'tv'
): TvBoardModule[] {
  if (!data) return []
  const visible = childrenForChannel(data.children, channel)
  const ids = new Set(visible.map((child) => child.id))
  const dayKey = (value: string | undefined): string => (value ?? '').slice(0, 10)
  const doneOf = (status: string): boolean => status === 'done' || status === 'reviewed'
  const modules: TvBoardModule[] = []

  // ---- 学习 ----
  const homework = (data.studyHomework ?? []).filter((item) => ids.has(item.childId))
  const dueOf = (item: { date: string; dueDate?: string }): string => dayKey(item.dueDate ?? item.date)
  const todayHw = homework.filter((item) => dueOf(item) === today)
  const todayDone = todayHw.filter((item) => doneOf(item.status)).length
  const weekHw = homework.filter((item) => dayKey(item.date) >= weekStart)
  const weekDone = weekHw.filter((item) => doneOf(item.status)).length
  const overdue = homework.filter(
    (item) => item.status === 'assigned' && Boolean(item.dueDate) && dayKey(item.dueDate) < today
  ).length
  const reviewDue = (data.studyKnowledge ?? []).filter(
    (card) => ids.has(card.childId) && dayKey(card.due) <= today
  ).length
  const studyProgress = todayHw.length
    ? Math.round((todayDone / todayHw.length) * 100)
    : weekHw.length
      ? Math.round((weekDone / weekHw.length) * 100)
      : undefined
  const studyNotes: string[] = []
  if (weekHw.length) studyNotes.push(`本周 ${weekDone}/${weekHw.length}`)
  if (overdue > 0) studyNotes.push(`逾期 ${overdue}`)
  if (reviewDue > 0) studyNotes.push(`待复习 ${reviewDue} 个知识点`)
  let studyHeadline: string
  let studyCaption: string
  if (todayHw.length) {
    studyHeadline = `${todayDone}/${todayHw.length} 项`
    studyCaption = studyNotes.length ? studyNotes.join(' · ') : '今天的作业都完成了'
  } else if (reviewDue > 0) {
    studyHeadline = `${reviewDue} 个待复习`
    studyCaption = weekHw.length
      ? `今天没有布置作业 · 本周 ${weekDone}/${weekHw.length}`
      : '今天没有布置作业'
  } else {
    studyHeadline = '暂无作业'
    studyCaption = studyNotes.length ? studyNotes.join(' · ') : '布置作业后这里会自动出现'
  }
  modules.push({
    key: 'study',
    emoji: '📚',
    title: '学习',
    headline: studyHeadline,
    caption: studyCaption,
    ...(studyProgress === undefined ? {} : { progress: studyProgress })
  })

  // ---- 亲子点亮 ----
  const epicRecords = (data.epicStageRecords ?? []).filter((record) => ids.has(record.childId))
  const litRecords = epicRecords.filter((record) => Boolean(record.tell?.confirmedAt))
  const pendingTells = pendingTellRecords(data).filter((record) => ids.has(record.childId)).length
  const litThisWeek = litRecords.filter((record) => dayKey(record.tell?.confirmedAt) >= weekStart).length
  modules.push({
    key: 'epic',
    emoji: '✨',
    title: '亲子点亮',
    headline: pendingTells ? `${pendingTells} 个待点亮` : '全部点亮',
    caption: `本周点亮 ${litThisWeek} 次 · 累计 ${litRecords.length} 关`,
    ...(epicRecords.length
      ? { progress: Math.round((litRecords.length / epicRecords.length) * 100) }
      : {})
  })

  // ---- 成长看板 ----
  const awards = data.awards.filter((award) => ids.has(award.childId))
  const moments = (data.growthMoments ?? []).filter((moment) => ids.has(moment.childId))
  const momentsThisWeek = moments.filter((moment) => dayKey(moment.date) >= weekStart).length
  modules.push({
    key: 'growth',
    emoji: '🌱',
    title: '成长看板',
    headline: `${awards.length} 枚勋章`,
    caption: `成长瞬间 ${moments.length} 条 · 本周 +${momentsThisWeek}`
  })

  // ---- 作品展厅 ----
  const works = data.checkins.filter(
    (checkin) => ids.has(checkin.childId) && (checkin.images?.length ?? 0) > 0
  )
  const recordings = (data.recordings ?? []).filter((recording) => ids.has(recording.childId))
  const worksThisWeek = works.filter((work) => work.date >= weekStart).length
  modules.push({
    key: 'gallery',
    emoji: '🖼',
    title: '作品展厅',
    headline: `${works.length} 件作品`,
    caption: `${recordings.length} 段录屏 · 本周 +${worksThisWeek}`
  })

  return modules
}

/** 电视「今日打卡」数据，与投屏截图共用同一份看板构造 */
export function buildBoardPayload(
  data: AppData | null,
  now = new Date(),
  channel: ChildChannel = 'tv',
  epicSummary?: Record<string, TvEpicCard[]>
): TvBoardPayload {
  const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
  const today = dateKeyOf(now)
  const visible = data ? childrenForChannel(data.children, channel) : []
  // 史诗进度由渲染层算好推给主进程（不落库），这里取缓存给每个孩子带上，
  // 电视端孩子卡片要显示「学到第几关」，不能只显示打卡
  const children = buildFrameChildren(
    data,
    3,
    epicSummary ? (childId) => epicSummary[childId] : undefined,
    channel
  )
  // 电视上的「今日一句」：与学习页/首页同一套句库，按 tv 面取当天那句，全家共用一个 key
  const quote = surfaceQuote('family', today, 'tv')
  return {
    now: now.toISOString(),
    dateLabel,
    weekdayLabel: WEEKDAY_LABELS[now.getDay()] ?? '',
    children,
    timers: buildFrameTimers(data, now, channel),
    totalChildren: visible.length,
    family: buildFamily(data, children, today, channel),
    highlights: buildHighlights(data, today),
    modules: buildModules(data, weekStartOf(today), today, channel),
    quote: { text: quote.text, source: quoteSourceLine(quote), theme: quote.theme }
  }
}
