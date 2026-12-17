import { nowMinutes, timeToMinutes } from '../time'

/** 安静时段 21:30–07:00：不发通知、不发声，卡片仍可查看 */
export const QUIET_START = '21:30'
export const QUIET_END = '07:00'

export function isCoachQuietHours(now: Date): boolean {
  const minutes = nowMinutes(now)
  return minutes >= timeToMinutes(QUIET_START) || minutes < timeToMinutes(QUIET_END)
}

export type CoachNotifySuppressReason =
  | 'assistant_off'
  | 'coach_off'
  | 'notify_off'
  | 'degrade'
  | 'priority'
  | 'quiet'
  | 'daily_limit'

export interface CoachNotifyGateInput {
  now: Date
  /** 卡片优先级 1–7，只有 1–2 发通知 */
  priority: number
  assistantEnabled: boolean
  coachEnabled: boolean
  notifyEnabled: boolean
  /** 家庭近 14 天关闭率 >50%，停发通知 */
  degrade?: boolean
  /** 最近一次成功发送的日期 YYYY-MM-DD */
  lastNotifyDate: string
  today: string
  /** 主进程内存里今天是否已发送 */
  sentToday: boolean
}

export interface CoachNotifyDecision {
  sent: boolean
  reason?: CoachNotifySuppressReason
}

/** 通知闸门：开关 → 优先级 → 安静时段 → 每户每日 1 条 */
export function coachNotifyDecision(input: CoachNotifyGateInput): CoachNotifyDecision {
  if (!input.assistantEnabled) return { sent: false, reason: 'assistant_off' }
  if (!input.coachEnabled) return { sent: false, reason: 'coach_off' }
  if (!input.notifyEnabled) return { sent: false, reason: 'notify_off' }
  if (input.degrade) return { sent: false, reason: 'degrade' }
  if (input.priority > 2) return { sent: false, reason: 'priority' }
  if (isCoachQuietHours(input.now)) return { sent: false, reason: 'quiet' }
  if (input.sentToday || input.lastNotifyDate === input.today) {
    return { sent: false, reason: 'daily_limit' }
  }
  return { sent: true }
}
