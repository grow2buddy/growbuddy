import { dialog, Notification } from 'electron'
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { AppData, CoachNotifyRequest, CoachNotifyResult } from '../../shared/types'
import { coachNotifyDecision } from '../../shared/ai/coach/notify'
import { coachFamilyCloseRate } from '../../shared/ai/coach/stats'
import { dateKey, nowMinutes, timeToMinutes } from '../../shared/ai/time'
import log, { getLogsDir } from '../logger'

const logger = log.scope('coach')

/** 每天两个评估时点；启动后若当日未评估，补一次但不补发过期通知 */
export const COACH_SLOTS = ['07:30', '17:30']

interface InitCoachOptions {
  getData: () => AppData | null
  send: (channel: string, payload: unknown) => void
  showWindow: () => void
  icon?: string
}

let options: InitCoachOptions | null = null
let tickTimer: NodeJS.Timeout | null = null
/** 主进程内存兜底：同一时点只发一次评估，同一天只发一条通知 */
let lastSentSlot = ''
let notifiedDate = ''

function slotKey(date: string, slot: string): string {
  return `${date}|${slot}`
}

/** 当前时间已经过的最新时点；没有则返回 null */
export function latestDueSlot(now: Date): string | null {
  const minutes = nowMinutes(now)
  let latest: string | null = null
  for (const slot of COACH_SLOTS) {
    if (minutes >= timeToMinutes(slot)) latest = slot
  }
  return latest
}

export function requestCoachNotification(input: CoachNotifyRequest): CoachNotifyResult {
  const data = options?.getData()
  const assistant = data?.settings.assistant
  const coach = assistant?.coach
  if (!data || !assistant || !coach) return { sent: false, reason: 'coach_off' }
  const now = new Date()
  const today = dateKey(now)
  const decision = coachNotifyDecision({
    now,
    priority: Number(input.priority) || 7,
    assistantEnabled: assistant.enabled,
    coachEnabled: coach.enabled,
    notifyEnabled: coach.notify,
    degrade: coachFamilyCloseRate(coach, today).degrade,
    lastNotifyDate: coach.lastNotifyDate,
    today,
    sentToday: notifiedDate === today
  })
  if (!decision.sent) {
    logger.info('coach.notify.suppressed', {
      reason: decision.reason,
      trigger: input.trigger,
      priority: input.priority
    })
    return { sent: false, reason: decision.reason }
  }

  const title = (input.title || '小芽教练').slice(0, 40)
  const body = (input.body || '').slice(0, 120)
  if (!Notification.isSupported()) {
    // 系统通知不可用（权限被拒或平台不支持）不算发送成功，也不强行弹窗
    logger.info('coach.notify.suppressed', {
      reason: 'unsupported',
      trigger: input.trigger,
      priority: input.priority
    })
    return { sent: false, reason: 'unsupported' }
  }
  try {
    const notification = new Notification({ title, body, icon: options?.icon })
    notification.on('click', () => {
      options?.showWindow()
      options?.send('coach:open', { insightId: input.insightId })
    })
    notification.show()
  } catch (error) {
    logger.warn('coach.notify.failed', { error: String(error) })
    return { sent: false, reason: 'send_failed' }
  }

  notifiedDate = today
  logger.info('coach.notify.sent', {
    trigger: input.trigger,
    priority: input.priority,
    childId: input.childId,
    insightId: input.insightId
  })
  return { sent: true }
}

/** 只接受白名单事件与基础字段，避免把姓名、对话或 Key 写进日志 */
const COACH_LOG_EVENTS = new Set([
  'coach.gen.call',
  'coach.gen.parse_fail',
  'coach.gen.fallback',
  'coach.gen.skip',
  'coach.card.created',
  'coach.card.exposed',
  'coach.card.opened',
  'coach.card.adopted_task',
  'coach.card.adopted_reminder',
  'coach.card.snoozed',
  'coach.card.dismissed',
  'coach.notify.sent',
  'coach.notify.suppressed',
  'coach.notify.disabled',
  'coach.weekly.summary'
])

const COACH_LOG_FIELDS = new Set([
  'trigger',
  'childId',
  'source',
  'latencyMs',
  'provider',
  'model',
  'reason',
  'priority',
  'date',
  'parseFail',
  'insightId',
  'taskId',
  'deviatedMs',
  'openRate',
  'adoptRate',
  'task7dCompletionRate',
  'recoveryRate',
  'notifyCloseRate',
  'fallbackRate',
  'parseFailRate',
  'notifyPerDayMax'
])

export function logCoachEvent(event: unknown, data?: unknown): void {
  if (typeof event !== 'string' || !COACH_LOG_EVENTS.has(event)) return
  const fields: Record<string, string | number | boolean> = {}
  if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (!COACH_LOG_FIELDS.has(key)) continue
      if (typeof value === 'string') fields[key] = value.slice(0, 120)
      else if (typeof value === 'number' || typeof value === 'boolean') fields[key] = value
    }
  }
  logger.info(event, fields)
}

/** 灰度期每周复盘：导出最近 7 天 main-*.log 到用户选择的目录（不写死临时目录） */
export async function exportCoachLogs(): Promise<{ ok: boolean; path?: string; error?: string }> {
  const logsDir = getLogsDir()
  if (!logsDir) return { ok: false, error: '日志目录不可用' }
  const picked = await dialog.showOpenDialog({
    title: '选择日志导出位置',
    buttonLabel: '导出到此处',
    properties: ['openDirectory', 'createDirectory']
  })
  if (picked.canceled || !picked.filePaths[0]) return { ok: false, error: '已取消' }
  const today = dateKey(new Date())
  const target = join(picked.filePaths[0], `GrowBuddy-logs-${today}`)
  try {
    await mkdir(target, { recursive: true })
    const names = await readdir(logsDir)
    const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
    let copied = 0
    for (const name of names) {
      if (!/^main-\d{4}-\d{2}-\d{2}(?:\.old)?\.log$/i.test(name)) continue
      const source = join(logsDir, name)
      try {
        const info = await stat(source)
        if (!info.isFile() || info.mtimeMs < cutoff) continue
        await copyFile(source, join(target, name))
        copied += 1
      } catch {
        // 单文件被占用时跳过，导出其余文件
      }
    }
    logger.info('coach.logs.exported', { files: copied, target })
    return { ok: true, path: target }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '导出失败' }
  }
}

function tickCoach(): void {
  const data = options?.getData()
  if (!options || !data) return
  const assistant = data.settings.assistant
  if (!assistant.enabled || !assistant.coach.enabled) return
  const now = new Date()
  const today = dateKey(now)
  const slot = latestDueSlot(now)
  if (!slot) return
  const key = slotKey(today, slot)
  if (lastSentSlot === key) return
  if (assistant.coach.lastEvaluateSlot === key) return
  lastSentSlot = key
  options.send('coach:evaluate', { date: today, slot, notify: true })
}

/** 启动补评估：只补当日尚未评估的时点，不补发过期通知 */
function catchUp(): void {
  const data = options?.getData()
  if (!options || !data) return
  const assistant = data.settings.assistant
  if (!assistant.enabled || !assistant.coach.enabled) return
  const now = new Date()
  const today = dateKey(now)
  const slot = latestDueSlot(now)
  if (!slot) return
  const key = slotKey(today, slot)
  if (assistant.coach.lastEvaluateSlot === key || lastSentSlot === key) return
  lastSentSlot = key
  options.send('coach:evaluate', { date: today, slot, notify: false })
}

export function initCoach(initOptions: InitCoachOptions): void {
  options = initOptions
  lastSentSlot = ''
  notifiedDate = ''
  if (tickTimer) clearInterval(tickTimer)
  tickTimer = setInterval(tickCoach, 60_000)
  setTimeout(catchUp, 8_000)
}

export function shutdownCoach(): void {
  if (tickTimer) clearInterval(tickTimer)
  tickTimer = null
  options = null
  lastSentSlot = ''
  notifiedDate = ''
}
