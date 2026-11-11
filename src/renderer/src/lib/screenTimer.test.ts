import { describe, expect, it } from 'vitest'
import type { ScreenSession } from '@shared/types'
import {
  formatRemaining,
  isSessionEnded,
  sessionProgress,
  sessionRemainingMs
} from './screenTimer'

function makeSession(startedAt: string, endsAt: string): ScreenSession {
  return {
    id: 'timer_1',
    childId: 'child_1',
    redemptionId: 'redeem_1',
    reward: '看电视',
    device: '电视',
    minutes: 20,
    startedAt,
    endsAt,
    status: 'running'
  }
}

describe('屏幕时间倒计时', () => {
  const session = makeSession('2026-11-11T10:00:00.000Z', '2026-11-11T10:20:00.000Z')

  it('按结束时间计算剩余毫秒，到点后为 0', () => {
    expect(sessionRemainingMs(session, Date.parse('2026-11-11T10:05:00.000Z'))).toBe(15 * 60 * 1000)
    expect(sessionRemainingMs(session, Date.parse('2026-11-11T10:20:00.000Z'))).toBe(0)
    expect(sessionRemainingMs(session, Date.parse('2026-11-11T10:30:00.000Z'))).toBe(0)
  })

  it('进度随时间增长，到点为 100%', () => {
    expect(sessionProgress(session, Date.parse('2026-11-11T10:00:00.000Z'))).toBe(0)
    expect(sessionProgress(session, Date.parse('2026-11-11T10:10:00.000Z'))).toBe(50)
    expect(sessionProgress(session, Date.parse('2026-11-11T10:25:00.000Z'))).toBe(100)
  })

  it('正确判定是否到点', () => {
    expect(isSessionEnded(session, Date.parse('2026-11-11T10:19:59.000Z'))).toBe(false)
    expect(isSessionEnded(session, Date.parse('2026-11-11T10:20:00.000Z'))).toBe(true)
  })

  it('倒计时格式为 mm:ss，超过一小时显示 h:mm:ss', () => {
    expect(formatRemaining(65_000)).toBe('01:05')
    expect(formatRemaining(0)).toBe('00:00')
    expect(formatRemaining(3_725_000)).toBe('1:02:05')
  })
})
