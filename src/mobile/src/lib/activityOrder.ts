import type { Activity } from '@shared/types'
import { isRestDayKey } from '@shared/calendar'

/**
 * 今天是否属于该项目的必打卡日。
 * 统一复用共享日历，保证手机端和电脑端的「工作日 / 节假日」判断一致。
 */
export function activityRequiredToday(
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

/**
 * 首页打卡项目排序：未打卡的保持原顺序排在前面，已打卡的沉到后面。
 * 显式带原索引做次级排序，避免依赖运行时 sort 的稳定性。
 */
export function orderActivities(
  activities: readonly Activity[],
  doneToday: ReadonlySet<string>
): Activity[] {
  return activities
    .map((activity, index) => ({ activity, index, done: doneToday.has(activity.id) }))
    .sort((left, right) => Number(left.done) - Number(right.done) || left.index - right.index)
    .map((entry) => entry.activity)
}
