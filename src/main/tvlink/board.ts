import { quoteSourceLine, surfaceQuote } from '../../shared/quotes'
import type { AppData, ChildChannel } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import type { TvBoardFamily, TvBoardHighlight, TvBoardPayload } from '../../shared/tv'
import { buildFrameChildren, buildFrameTimers, buildTrend, dateKeyOf, streakOf } from '../tvcast/board'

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

/** 电视「今日打卡」数据，与投屏截图共用同一份看板构造 */
export function buildBoardPayload(
  data: AppData | null,
  now = new Date(),
  channel: ChildChannel = 'tv'
): TvBoardPayload {
  const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
  const today = dateKeyOf(now)
  const visible = data ? childrenForChannel(data.children, channel) : []
  const children = buildFrameChildren(data, 3, undefined, channel)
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
    quote: { text: quote.text, source: quoteSourceLine(quote), theme: quote.theme }
  }
}
