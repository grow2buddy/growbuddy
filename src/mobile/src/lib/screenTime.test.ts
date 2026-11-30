import { describe, expect, it } from 'vitest'
import { emptyParts } from '@shared/sync/merge'
import type { Timer } from '@shared/types'
import {
  formatScreenTimeRemaining,
  pickActiveScreenTimer,
  pickRunningScreenTimer,
  screenDeviceOptions,
  screenTimeRemainingMs
} from './screenTime'

function timer(id: string, patch: Partial<Timer> = {}): Timer {
  return {
    id,
    childId: 'c1',
    title: '玩平板',
    emoji: '📱',
    minutes: 15,
    startedAt: '2026-11-28T10:00:00.000Z',
    endsAt: '2026-11-28T10:15:00.000Z',
    status: 'running',
    source: 'reward',
    createdBy: 'parent',
    action: 'none',
    device: '平板',
    ...patch
  }
}

const NOW = Date.parse('2026-11-28T10:05:00.000Z')

describe('pickActiveScreenTimer', () => {
  it('只返回本机设备正在进行的兑换计时', () => {
    const timers = [
      timer('match'),
      timer('other-device', { device: '电视' }),
      timer('manual', { source: 'manual' }),
      timer('stopped', { status: 'stopped' }),
      timer('ended', { endsAt: '2026-11-28T10:01:00.000Z' })
    ]
    expect(pickActiveScreenTimer(timers, '平板', NOW)?.id).toBe('match')
    expect(pickActiveScreenTimer(timers, '电脑', NOW)).toBeNull()
  })

  it('多条命中时取开始时间最晚的一条', () => {
    const timers = [
      timer('old', { startedAt: '2026-11-28T10:01:00.000Z' }),
      timer('new', { startedAt: '2026-11-28T10:03:00.000Z' })
    ]
    expect(pickActiveScreenTimer(timers, '平板', NOW)?.id).toBe('new')
  })

  it('到点后 active 为空，但 running 仍保留给原生到点卡片', () => {
    const timers = [timer('ended', { endsAt: '2026-11-28T10:01:00.000Z' })]
    expect(pickActiveScreenTimer(timers, '平板', NOW)).toBeNull()
    expect(pickRunningScreenTimer(timers, '平板')?.id).toBe('ended')
  })
})

describe('screenDeviceOptions', () => {
  it('从奖励库与兑换记录收集屏幕设备并去重', () => {
    const parts = emptyParts()
    parts.meta.rewards = [
      {
        id: 'r1',
        name: '玩平板',
        emoji: '📱',
        type: 'screen',
        cost: 2,
        device: '平板',
        minutes: 15
      },
      {
        id: 'r2',
        name: '看电视',
        emoji: '📺',
        type: 'screen',
        cost: 3,
        device: '电视',
        minutes: 20
      },
      {
        id: 'r3',
        name: '小贴纸',
        emoji: '⭐',
        type: 'item',
        cost: 1
      }
    ]
    parts.redemptions = [
      {
        id: 'd1',
        childId: 'c1',
        reward: '玩平板',
        cost: 2,
        date: '2026-11-28',
        at: '2026-11-28T10:00:00.000Z',
        type: 'screen',
        device: '平板'
      }
    ]
    expect(screenDeviceOptions(parts)).toEqual(['平板', '电视'])
  })
})

describe('倒计时格式化', () => {
  it('按剩余时间输出 mm:ss 或 h:mm:ss', () => {
    const timerEndsAt = timer('t')
    expect(screenTimeRemainingMs(timerEndsAt, NOW)).toBe(10 * 60 * 1000)
    expect(formatScreenTimeRemaining(10 * 60 * 1000)).toBe('10:00')
    expect(formatScreenTimeRemaining(65 * 60 * 1000)).toBe('1:05:00')
    expect(formatScreenTimeRemaining(-1)).toBe('00:00')
  })
})
