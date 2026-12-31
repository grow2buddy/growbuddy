import type { Activity, ActivityType, Checkin } from '../types'
import { activityAppliesToChild } from '../activityScope'
import { isRestDayKey } from '../calendar'
import { parseKey, startOfWeek } from '../date'

/** 安排卡上的一个打卡项（派生虚拟卡，不落库） */
export interface ScheduleItem {
  id: string
  name: string
  emoji: string
  type: ActivityType
  done: boolean
  /** 是否属于今天真正生效的必打卡，而非仅开启了必打卡开关 */
  requiredToday: boolean
  /** 本周真实打卡进度；补签不计入周目标 */
  weekCount: number
  weeklyGoal: number
}

/** 今日安排三步分组：已完成 / 进行中（首个未完成）/ 待完成（其余未完成） */
export interface TodaySchedule {
  done: ScheduleItem[]
  active: ScheduleItem | null
  pending: ScheduleItem[]
  allDone: boolean
  total: number
}

/**
 * 由当天打卡项目与当天打卡记录派生今日安排卡。
 * 只读派生，不取自 assistantTasks，也不写入聊天历史或模型上下文。
 *
 * 口径与现有打卡页一致：归档项目不计入；当天 `checkins` 按孩子与日期命中即视为已完成。
 */
export function buildTodaySchedule(
  activities: readonly Activity[],
  checkins: readonly Checkin[],
  childId: string,
  today: string,
  holidays: readonly string[] = []
): TodaySchedule {
  const doneIds = new Set(
    checkins
      .filter((item) => item.childId === childId && item.date === today)
      .map((item) => item.activityId)
  )

  const weekStart = startOfWeek(today)
  const weekCount = new Map<string, number>()
  for (const item of checkins) {
    if (
      item.childId !== childId ||
      item.repair ||
      item.date < weekStart ||
      item.date > today
    ) {
      continue
    }
    weekCount.set(item.activityId, (weekCount.get(item.activityId) ?? 0) + 1)
  }

  const items: ScheduleItem[] = activities
    .filter((activity) => !activity.archived && activityAppliesToChild(activity, childId))
    .map((activity) => ({
      id: activity.id,
      name: activity.name,
      emoji: activity.emoji,
      type: activity.type,
      done: doneIds.has(activity.id),
      requiredToday: activityRequiredToday(activity, holidays, today),
      weekCount: weekCount.get(activity.id) ?? 0,
      weeklyGoal: Math.max(1, activity.weeklyGoal || 1)
    }))

  const done = items.filter((item) => item.done)
  const remaining = items.filter((item) => !item.done)
  const daysLeft = 7 - ((parseKey(today).getDay() + 6) % 7)
  const ranked = remaining
    .map((item, index) => ({
      item,
      index,
      // 剩余目标越集中到今天及本周余下几天，越应该先完成。
      urgency: Math.max(0, item.weeklyGoal - item.weekCount) / daysLeft
    }))
    .sort(
      (left, right) =>
        Number(right.item.requiredToday) - Number(left.item.requiredToday) ||
        right.urgency - left.urgency ||
        left.index - right.index
    )
    .map((entry) => entry.item)
  const [active, ...pending] = ranked

  return {
    done,
    active: active ?? null,
    pending,
    allDone: remaining.length === 0,
    total: items.length
  }
}

/** 与打卡首页一致：生效日、工作日 / 节假日共同决定今天是否必打。 */
function activityRequiredToday(
  activity: Activity,
  holidays: readonly string[],
  today: string
): boolean {
  if (!activity.required) return false
  if (activity.requiredSince && activity.requiredSince > today) return false

  const mode = activity.requiredDays ?? 'everyday'
  if (mode === 'everyday') return true

  const rest = isRestDayKey(holidays, today)
  return mode === 'holiday' ? rest : !rest
}
