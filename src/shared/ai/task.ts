import type { AssistantTask, TaskSchedule, TaskStep } from '../types'
import { dateKey, isTimeDue, timeToMinutes } from './time'

function scheduleMatchesDay(schedule: TaskSchedule, now: Date): boolean {
  const today = dateKey(now)
  if (schedule.type === 'once') return schedule.date === today
  if (schedule.type === 'weekly') {
    return Array.isArray(schedule.weekdays) && schedule.weekdays.includes(now.getDay())
  }
  return true
}

/** 任务今天是否应该出现（不判断具体时间是否已到） */
export function isTaskScheduledToday(task: AssistantTask, now: Date): boolean {
  if (task.status !== 'active') return false
  return scheduleMatchesDay(task.schedule, now)
}

/** 周期任务只展示当天的步骤完成状态，单次任务保留原状态 */
export function taskStepsForDate(task: AssistantTask, now: Date): TaskStep[] {
  if (task.schedule.type === 'once') return task.steps
  const today = dateKey(now)
  return task.steps.map((step) => {
    const doneAt = step.doneAt ? new Date(step.doneAt) : null
    const doneToday = Boolean(
      step.done && doneAt && !Number.isNaN(doneAt.getTime()) && dateKey(doneAt) === today
    )
    return doneToday ? step : { ...step, done: false, doneAt: undefined }
  })
}

/** 任务是否已到提醒时间 */
export function isTaskDue(task: AssistantTask, now: Date, graceMinutes = 10): boolean {
  if (!isTaskScheduledToday(task, now)) return false
  if (!task.schedule.time) return true
  return isTimeDue(now, task.schedule.time, graceMinutes)
}

export function taskDueKey(task: AssistantTask, now: Date): string {
  return `task|${task.id}|${dateKey(now)}`
}

export function taskScheduleLabel(schedule: TaskSchedule): string {
  const time = schedule.time ? ` ${schedule.time}` : ''
  if (schedule.type === 'once') return schedule.date ? `${schedule.date}${time}` : `单次${time}`
  if (schedule.type === 'weekly') {
    const days = (schedule.weekdays ?? [])
      .map((day) => ['日', '一', '二', '三', '四', '五', '六'][day])
      .join('、')
    return `每周${days || '一次'}${time}`
  }
  return `每天${time || ''}`
}

/** 用于主进程计算下一次摘要时间是否已过（由调用方处理 lastDigestDate） */
export function isAfterTime(now: Date, time: string): boolean {
  return now.getHours() * 60 + now.getMinutes() >= timeToMinutes(time)
}
