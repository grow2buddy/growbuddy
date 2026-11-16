import { describe, expect, it } from 'vitest'
import type { AppData, Timer } from '@shared/types'
import {
  buildTimer,
  formatRemaining,
  isTimerEnded,
  timerProgress,
  timerRemainingMs,
  visibleTimers
} from './timer'

function makeTimer(startedAt: string, endsAt: string, patch: Partial<Timer> = {}): Timer {
  return {
    id: 'timer_1',
    childId: 'child_1',
    title: '阅读时间',
    emoji: '📖',
    minutes: 20,
    startedAt,
    endsAt,
    status: 'running',
    source: 'manual',
    createdBy: 'child',
    action: 'none',
    ...patch
  }
}

function makeData(timers: Timer[]): AppData {
  return { timers } as AppData
}

describe('通用计时器', () => {
  const timer = makeTimer('2026-11-11T10:00:00.000Z', '2026-11-11T10:20:00.000Z')

  it('构造计时器时补齐默认值并夹取时长', () => {
    const built = buildTimer({
      title: '  看电视  ',
      minutes: 0,
      startedAt: Date.parse('2026-11-11T10:00:00.000Z')
    })
    expect(built.title).toBe('看电视')
    expect(built.emoji).toBe('⏱️')
    expect(built.minutes).toBe(1)
    expect(built.status).toBe('running')
    expect(built.source).toBe('manual')
    expect(built.createdBy).toBe('child')
    expect(built.action).toBe('none')
    expect(built.endsAt).toBe('2026-11-11T10:01:00.000Z')
  })

  it('按结束时间计算剩余毫秒，到点后为 0', () => {
    expect(timerRemainingMs(timer, Date.parse('2026-11-11T10:05:00.000Z'))).toBe(15 * 60 * 1000)
    expect(timerRemainingMs(timer, Date.parse('2026-11-11T10:20:00.000Z'))).toBe(0)
    expect(timerRemainingMs(timer, Date.parse('2026-11-11T10:30:00.000Z'))).toBe(0)
  })

  it('进度随时间增长，到点为 100%', () => {
    expect(timerProgress(timer, Date.parse('2026-11-11T10:00:00.000Z'))).toBe(0)
    expect(timerProgress(timer, Date.parse('2026-11-11T10:10:00.000Z'))).toBe(50)
    expect(timerProgress(timer, Date.parse('2026-11-11T10:25:00.000Z'))).toBe(100)
  })

  it('正确判定是否到点', () => {
    expect(isTimerEnded(timer, Date.parse('2026-11-11T10:19:59.000Z'))).toBe(false)
    expect(isTimerEnded(timer, Date.parse('2026-11-11T10:20:00.000Z'))).toBe(true)
  })

  it('可见计时包含进行中的和结束后 5 分钟内的', () => {
    const running = makeTimer('2026-11-11T10:00:00.000Z', '2026-11-11T10:20:00.000Z')
    const justEnded = makeTimer('2026-11-11T09:00:00.000Z', '2026-11-11T09:20:00.000Z', {
      status: 'finished',
      endedAt: '2026-11-11T10:16:00.000Z'
    })
    const staleEnded = makeTimer('2026-11-11T08:00:00.000Z', '2026-11-11T08:20:00.000Z', {
      status: 'finished',
      endedAt: '2026-11-11T09:00:00.000Z'
    })
    const stopped = makeTimer('2026-11-11T09:00:00.000Z', '2026-11-11T09:20:00.000Z', {
      status: 'stopped',
      endedAt: '2026-11-11T09:10:00.000Z'
    })
    const now = Date.parse('2026-11-11T10:20:00.000Z')
    const visible = visibleTimers(makeData([staleEnded, stopped, justEnded, running]), now)
    expect(visible.map((item) => item.id)).toEqual([justEnded.id, running.id])
  })

  it('倒计时格式为 mm:ss，超过一小时显示 h:mm:ss', () => {
    expect(formatRemaining(65_000)).toBe('01:05')
    expect(formatRemaining(0)).toBe('00:00')
    expect(formatRemaining(3_725_000)).toBe('1:02:05')
  })
})
