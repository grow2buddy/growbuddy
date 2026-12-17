import { describe, expect, it } from 'vitest'
import { coachNotifyDecision, isCoachQuietHours } from './notify'

function at(hour: number, minute = 0): Date {
  return new Date(2026, 11, 17, hour, minute, 0, 0)
}

const base = {
  priority: 1,
  assistantEnabled: true,
  coachEnabled: true,
  notifyEnabled: true,
  lastNotifyDate: '',
  today: '2026-12-17',
  sentToday: false
}

describe('教练通知闸门', () => {
  it('安静时段 21:30–07:00 不发通知', () => {
    expect(isCoachQuietHours(at(21, 29))).toBe(false)
    expect(isCoachQuietHours(at(21, 30))).toBe(true)
    expect(isCoachQuietHours(at(6, 59))).toBe(true)
    expect(isCoachQuietHours(at(7, 0))).toBe(false)
    expect(coachNotifyDecision({ ...base, now: at(22, 0) }).reason).toBe('quiet')
    expect(coachNotifyDecision({ ...base, now: at(17, 30) }).sent).toBe(true)
  })

  it('只有优先级 1–2 允许通知', () => {
    expect(coachNotifyDecision({ ...base, now: at(17, 30), priority: 2 }).sent).toBe(true)
    expect(coachNotifyDecision({ ...base, now: at(17, 30), priority: 3 })).toEqual({
      sent: false,
      reason: 'priority'
    })
  })

  it('每户每天最多 1 条：内存已发与已记录日期都拦住', () => {
    expect(coachNotifyDecision({ ...base, now: at(17, 30), sentToday: true }).reason).toBe(
      'daily_limit'
    )
    expect(
      coachNotifyDecision({ ...base, now: at(17, 30), lastNotifyDate: '2026-12-17' }).reason
    ).toBe('daily_limit')
  })

  it('家庭关闭率过高时停发通知', () => {
    expect(coachNotifyDecision({ ...base, now: at(17, 30), degrade: true }).reason).toBe('degrade')
  })

  it('助手开关、教练开关与通知开关分别抑制且原因可区分', () => {
    expect(
      coachNotifyDecision({ ...base, now: at(17, 30), assistantEnabled: false }).reason
    ).toBe('assistant_off')
    expect(coachNotifyDecision({ ...base, now: at(17, 30), coachEnabled: false }).reason).toBe(
      'coach_off'
    )
    expect(coachNotifyDecision({ ...base, now: at(17, 30), notifyEnabled: false }).reason).toBe(
      'notify_off'
    )
  })
})
