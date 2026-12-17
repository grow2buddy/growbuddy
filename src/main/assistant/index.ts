import { Notification } from 'electron'
import type { AppData, AssistantDigestScope, AssistantReminderEvent } from '../../shared/types'
import {
  dateKey,
  isDigestDue,
  isReminderDue,
  weekKey
} from '../../shared/ai/time'
import { isTaskDue, taskDueKey } from '../../shared/ai/task'
import { initCoach, shutdownCoach } from './coach'

interface InitAssistantOptions {
  getData: () => AppData | null
  send: (channel: string, payload: unknown) => void
  showWindow: () => void
  speak?: (text: string) => void
  balloon?: (title: string, body: string) => void
  icon?: string
}

let getData: (() => AppData | null) | null = null
let options: InitAssistantOptions | null = null
let reminderTimer: NodeJS.Timeout | null = null
let digestTimer: NodeJS.Timeout | null = null
const fired = new Set<string>()

function childName(data: AppData, childId: string | null | undefined): string {
  if (!childId) return '孩子'
  return data.children.find((child) => child.id === childId)?.name ?? '孩子'
}

function systemNotify(title: string, body: string): void {
  if (!options) return
  if (Notification.isSupported()) {
    const notification = new Notification({ title, body, icon: options.icon })
    notification.on('click', () => {
      options?.showWindow()
      options?.send('assistant:open', { section: 'assistant' })
    })
    notification.show()
    return
  }
  options.balloon?.(title, body)
}

function fire(
  key: string,
  title: string,
  body: string,
  event: AssistantReminderEvent,
  channel: 'system' | 'mi' | 'both' = 'system'
): void {
  fired.add(key)
  if (channel !== 'mi') systemNotify(title, body)
  if (channel !== 'system') options?.speak?.(`${title}。${body}`)
  options?.send('assistant:reminder', event)
}

function tickReminders(): void {
  const data = getData?.()
  if (!options || !data) return
  const assistant = data.settings?.assistant
  if (!assistant?.enabled) return
  const now = new Date()
  const today = dateKey(now)
  const stored = assistant.reminderFires ?? {}

  for (const reminder of assistant.reminders ?? []) {
    const key = isReminderDue(reminder, now)
    if (!key || fired.has(key) || stored[key]) continue
    const name = childName(data, reminder.childId)
    const body = `「${reminder.title}」时间到啦，${name}记得完成哦。`
    fire(
      key,
      `${reminder.emoji || '⏰'} ${reminder.title}`,
      body,
      {
        kind: 'reminder',
        id: reminder.id,
        title: reminder.title,
        message: body,
        at: now.toISOString(),
        key
      },
      reminder.channel
    )
  }

  for (const task of data.assistantTasks ?? []) {
    if (!isTaskDue(task, now)) continue
    const key = taskDueKey(task, now)
    if (fired.has(key) || stored[key]) continue
    const name = childName(data, task.childId)
    const body = `今天的小任务：「${task.title}」，${name}完成后记得打勾哦。`
    fire(key, '今天的小任务', body, {
      kind: 'task',
      id: task.id,
      title: task.title,
      message: body,
      at: now.toISOString(),
      key
    })
  }

  if (fired.size > 200) {
    const cutoff = today
    for (const key of fired) {
      if (key.includes(`|${cutoff}|`) || key.endsWith(`|${cutoff}`)) continue
      fired.delete(key)
    }
  }
}

function sendDigest(scope: AssistantDigestScope, date: string): void {
  options?.send('assistant:digest', { scope, date })
}

function tickDigest(): void {
  const data = getData?.()
  if (!options || !data) return
  const assistant = data.settings?.assistant
  if (!assistant?.enabled) return
  const now = new Date()
  const today = dateKey(now)
  const week = weekKey(today)

  if (isDigestDue(now, assistant.digestTime || '20:30') && assistant.lastDigestDate !== today) {
    const key = `digest|daily|${today}`
    if (!fired.has(key)) {
      fired.add(key)
      sendDigest('daily', today)
    }
  }

  if (
    now.getDay() === (assistant.weeklyDigestDay ?? 0) &&
    assistant.lastWeeklyDigest !== week
  ) {
    const key = `digest|weekly|${week}`
    if (!fired.has(key)) {
      fired.add(key)
      sendDigest('weekly', today)
    }
  }
}

function tickSchool(): void {
  const data = getData?.()
  if (!options || !data) return
  const assistant = data.settings?.assistant
  const school = assistant?.schoolReminder
  if (!assistant?.enabled || !school?.enabled) return
  const now = new Date()
  const today = dateKey(now)
  if (assistant.lastSchoolReminderDate === today) return
  if (school.weekdays.length > 0 && !school.weekdays.includes(now.getDay())) return

  const [hour, minute] = (school.time || '07:20').split(':').map(Number)
  const target = new Date(now)
  target.setHours(Number.isFinite(hour) ? hour : 7, Number.isFinite(minute) ? minute : 20, 0, 0)
  if (now < target) return

  const key = `school|${today}`
  if (fired.has(key)) return
  fired.add(key)
  options.send('assistant:school', { date: today })
}

export function initAssistant(initOptions: InitAssistantOptions): void {
  options = initOptions
  getData = initOptions.getData
  if (reminderTimer) clearInterval(reminderTimer)
  if (digestTimer) clearInterval(digestTimer)
  reminderTimer = setInterval(tickReminders, 20_000)
  digestTimer = setInterval(tickDigest, 60_000)
  setTimeout(tickReminders, 3_000)
  setTimeout(tickDigest, 4_000)
  setTimeout(tickSchool, 5_000)
  setInterval(tickSchool, 60_000)
  initCoach({
    getData: initOptions.getData,
    send: initOptions.send,
    showWindow: initOptions.showWindow,
    icon: initOptions.icon
  })
}

export function shutdownAssistant(): void {
  if (reminderTimer) clearInterval(reminderTimer)
  if (digestTimer) clearInterval(digestTimer)
  reminderTimer = null
  digestTimer = null
  shutdownCoach()
  fired.clear()
  options = null
  getData = null
}
