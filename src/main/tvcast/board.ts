import type { AppData, Checkin } from '../../shared/types'
import type { TvFrameChild, TvFrameTimer } from './frame'

const STAGE_LABELS: Record<string, string> = {
  lower: '小学低年级',
  middle: '小学中年级',
  upper: '小学高年级',
  junior: '初中'
}

function pad2(value: number): string {
  return String(value).padStart(2, '0')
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

/** 正在进行的计时，按结束时间排序后显示在电视看板底部 */
export function buildFrameTimers(data: AppData | null, now: Date): TvFrameTimer[] {
  if (!data) return []
  return (data.timers ?? [])
    .filter((timer) => timer.status === 'running')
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
export function buildFrameChildren(data: AppData | null, limit = 2): TvFrameChild[] {
  if (!data) return []
  const today = dateKeyOf(new Date())
  const weekStart = weekStartKey(today)
  const activities = data.activities.filter((activity) => !activity.archived)
  const rows = data.children.map((child) => {
    const todays = data.checkins.filter(
      (item) => item.childId === child.id && item.date === today
    )
    const doneIds = new Set(todays.map((item) => item.activityId))
    const done = activities.filter((activity) => doneIds.has(activity.id)).length
    const total = activities.length
    const weekCount = data.checkins.filter(
      (item) =>
        item.childId === child.id && item.date >= weekStart && item.date <= today
    ).length
    const lastCheckin = todays.reduce<Checkin | null>((latest, item) => {
      if (!latest) return item
      return Date.parse(item.at) > Date.parse(latest.at) ? item : latest
    }, null)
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
        items: activities.map((activity) => ({
          emoji: activity.emoji,
          name: activity.name,
          done: doneIds.has(activity.id)
        })),
        awards,
        goals
      }
    }
  })
  // 当前选中的孩子优先，另一个按今日完成度排序
  rows.sort((a, b) => {
    if (a.id === data.activeChildId) return -1
    if (b.id === data.activeChildId) return 1
    return b.frame.done - a.frame.done
  })
  return rows.slice(0, Math.max(1, limit)).map((row) => row.frame)
}
