import { describe, expect, it } from 'vitest'
import {
  autoRetryDelayMs,
  AUTO_RETRY_BASE_MS,
  AUTO_RETRY_MAX_MS,
  canAttachSessionTimers,
  clampDurationMinutes,
  clampRefreshSeconds,
  dueCastSlot,
  duePushSlot,
  isWeekend,
  localDateKey,
  MAX_CAST_FAILURE_STREAK,
  minutesOfTime,
  presenceGate,
  pushSegmentOf,
  sessionEndsAt,
  shouldStartEpicCast,
  shouldStartTimerCast,
  shouldStopCastAfterFailures,
  shouldStopEpicCast,
  shouldStopTimerCast,
  videoRefreshSeconds,
  videoSegmentSeconds,
  VIDEO_EXTRA_SECONDS,
  VIDEO_MIN_REFRESH_SECONDS
} from './schedule'
import type { TvPushSlot } from '../../shared/types'

function at(hour: number, minute: number, date = '2026-11-20'): Date {
  return new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`)
}

describe('minutesOfTime', () => {
  it('解析合法时间并拒绝非法值', () => {
    expect(minutesOfTime('19:00')).toBe(19 * 60)
    expect(minutesOfTime('9:05')).toBe(9 * 60 + 5)
    expect(minutesOfTime('24:00')).toBeNull()
    expect(minutesOfTime('19:60')).toBeNull()
    expect(minutesOfTime('abc')).toBeNull()
  })
})

describe('dueCastSlot', () => {
  it('到点触发，并允许 10 分钟内补投', () => {
    expect(dueCastSlot(at(19, 0), ['19:00'], new Set())?.time).toBe('19:00')
    expect(dueCastSlot(at(19, 9), ['19:00'], new Set())?.time).toBe('19:00')
  })

  it('时间未到或超过宽限期不触发', () => {
    expect(dueCastSlot(at(18, 59), ['19:00'], new Set())).toBeNull()
    expect(dueCastSlot(at(19, 11), ['19:00'], new Set())).toBeNull()
  })

  it('同一天同一时间只触发一次', () => {
    const now = at(19, 2)
    const key = `${localDateKey(now)} 19:00`
    expect(dueCastSlot(now, ['19:00'], new Set([key]))).toBeNull()
  })

  it('多个时间点按顺序命中', () => {
    const fired = new Set([`${localDateKey(at(19, 1))} 19:00`])
    expect(dueCastSlot(at(19, 1), ['19:00', '19:05'], fired)).toBeNull()
    expect(dueCastSlot(at(19, 6), ['19:00', '19:05'], fired)?.time).toBe('19:05')
  })
})

describe('数值约束', () => {
  it('刷新间隔限制在 10-300 秒', () => {
    expect(clampRefreshSeconds(1)).toBe(10)
    expect(clampRefreshSeconds(1000)).toBe(300)
    expect(clampRefreshSeconds('bad')).toBe(30)
  })

  it('投屏时长限制在 0-240 分钟', () => {
    expect(clampDurationMinutes(-5)).toBe(0)
    expect(clampDurationMinutes(999)).toBe(240)
  })

  it('时长为 0 时不自动结束', () => {
    expect(sessionEndsAt(1000, 0)).toBeNull()
    expect(sessionEndsAt(1000, 30)).toBe(1000 + 30 * 60_000)
  })
})

describe('计时自动投屏', () => {
  it('开启自动投屏且存在未关闭的计时时才启动', () => {
    expect(
      shouldStartTimerCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        runningTimerIds: ['t1'],
        dismissed: new Set()
      })
    ).toBe(true)
    expect(
      shouldStartTimerCast({
        autoCast: false,
        hasRenderer: true,
        casting: false,
        runningTimerIds: ['t1'],
        dismissed: new Set()
      })
    ).toBe(false)
    expect(
      shouldStartTimerCast({
        autoCast: true,
        hasRenderer: true,
        casting: true,
        runningTimerIds: ['t1'],
        dismissed: new Set()
      })
    ).toBe(false)
    expect(
      shouldStartTimerCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        runningTimerIds: [],
        dismissed: new Set()
      })
    ).toBe(false)
  })

  it('家长手动关闭过的计时不再自动重开', () => {
    expect(
      shouldStartTimerCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        runningTimerIds: ['t1'],
        dismissed: new Set(['t1'])
      })
    ).toBe(false)
  })

  it('计时触发的投屏在最后一笔计时结束后自动停止', () => {
    expect(shouldStopTimerCast({ timerTriggered: true, runningTimerIds: [] })).toBe(true)
    expect(shouldStopTimerCast({ timerTriggered: true, runningTimerIds: ['t1'] })).toBe(false)
    expect(shouldStopTimerCast({ timerTriggered: false, runningTimerIds: [] })).toBe(false)
  })
})

describe('闯关自动投屏', () => {
  it('开启自动投屏且有进行中的关卡时才启动', () => {
    expect(
      shouldStartEpicCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        activeEpic: true,
        dismissed: false
      })
    ).toBe(true)
    expect(
      shouldStartEpicCast({
        autoCast: false,
        hasRenderer: true,
        casting: false,
        activeEpic: true,
        dismissed: false
      })
    ).toBe(false)
    expect(
      shouldStartEpicCast({
        autoCast: true,
        hasRenderer: false,
        casting: false,
        activeEpic: true,
        dismissed: false
      })
    ).toBe(false)
    expect(
      shouldStartEpicCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        activeEpic: false,
        dismissed: false
      })
    ).toBe(false)
  })

  it('家长手动关闭后本轮关卡不再自动重开', () => {
    expect(
      shouldStartEpicCast({
        autoCast: true,
        hasRenderer: true,
        casting: false,
        activeEpic: true,
        dismissed: true
      })
    ).toBe(false)
  })

  it('闯关触发的投屏在关卡关闭后自动停止', () => {
    expect(shouldStopEpicCast({ epicTriggered: true, activeEpic: false })).toBe(true)
    expect(shouldStopEpicCast({ epicTriggered: true, activeEpic: true })).toBe(false)
    expect(shouldStopEpicCast({ epicTriggered: false, activeEpic: false })).toBe(false)
  })
})

describe('视频通道周期', () => {
  it('视频刷新间隔不低于 30 秒', () => {
    expect(videoRefreshSeconds(15)).toBe(VIDEO_MIN_REFRESH_SECONDS)
    expect(videoRefreshSeconds(30)).toBe(30)
    expect(videoRefreshSeconds(120)).toBe(120)
  })

  it('视频时长比刷新周期多出缓冲时间', () => {
    expect(videoSegmentSeconds(30)).toBe(30 + VIDEO_EXTRA_SECONDS)
    expect(videoSegmentSeconds(60)).toBe(60 + VIDEO_EXTRA_SECONDS)
  })

  it('连续失败达到阈值后停止投屏', () => {
    expect(shouldStopCastAfterFailures(MAX_CAST_FAILURE_STREAK - 1)).toBe(false)
    expect(shouldStopCastAfterFailures(MAX_CAST_FAILURE_STREAK)).toBe(true)
  })
})

describe('分时段引导推送', () => {
  const weekendSlots: TvPushSlot[] = [
    { kind: 'morning', time: '09:00', enabled: true },
    { kind: 'afternoon', time: '15:00', enabled: true },
    { kind: 'evening', time: '18:30', enabled: false }
  ]

  it('周六周日判定为周末，工作日不是', () => {
    expect(isWeekend(at(9, 0, '2026-11-21'))).toBe(true)
    expect(isWeekend(at(9, 0, '2026-11-22'))).toBe(true)
    expect(isWeekend(at(9, 0, '2026-11-20'))).toBe(false)
    expect(isWeekend(at(9, 0, '2026-11-23'))).toBe(false)
  })

  it('命中启用时段，允许 10 分钟内补投', () => {
    expect(duePushSlot(at(9, 0, '2026-11-21'), weekendSlots, new Set())?.slot.kind).toBe('morning')
    expect(duePushSlot(at(9, 9, '2026-11-21'), weekendSlots, new Set())?.slot.time).toBe('09:00')
  })

  it('时间未到或超过宽限期不触发', () => {
    expect(duePushSlot(at(8, 59, '2026-11-21'), weekendSlots, new Set())).toBeNull()
    expect(duePushSlot(at(9, 11, '2026-11-21'), weekendSlots, new Set())).toBeNull()
  })

  it('禁用的时段不参与触发', () => {
    expect(duePushSlot(at(18, 30, '2026-11-21'), weekendSlots, new Set())).toBeNull()
  })

  it('同一天同一段只触发一次', () => {
    const now = at(9, 2, '2026-11-21')
    const key = `push:${localDateKey(now)} morning`
    expect(duePushSlot(now, weekendSlots, new Set([key]))).toBeNull()
  })

  it('按当前时刻兜底判断所属时段', () => {
    expect(pushSegmentOf(at(8, 30))).toBe('morning')
    expect(pushSegmentOf(at(13, 0))).toBe('afternoon')
    expect(pushSegmentOf(at(19, 0))).toBe('evening')
    expect(pushSegmentOf(at(23, 0))).toBeNull()
  })

  it('在场闸门：未开启校验、信号缺失或有人在家都放行，无人时拦截', () => {
    expect(presenceGate(false, null)).toBe(true)
    expect(presenceGate(true, null)).toBe(true)
    expect(presenceGate(true, true)).toBe(true)
    expect(presenceGate(true, false)).toBe(false)
  })
})

describe('autoRetryDelayMs', () => {
  it('没有失败时按基础间隔重试', () => {
    expect(autoRetryDelayMs(0)).toBe(AUTO_RETRY_BASE_MS)
    expect(autoRetryDelayMs(Number.NaN)).toBe(AUTO_RETRY_BASE_MS)
  })

  it('连续失败逐次翻倍，并封顶 5 分钟', () => {
    expect(autoRetryDelayMs(1)).toBe(30_000)
    expect(autoRetryDelayMs(2)).toBe(60_000)
    expect(autoRetryDelayMs(3)).toBe(120_000)
    expect(autoRetryDelayMs(9)).toBe(AUTO_RETRY_MAX_MS)
    expect(autoRetryDelayMs(999)).toBe(AUTO_RETRY_MAX_MS)
  })
})

describe('canAttachSessionTimers', () => {
  it('会话对象仍指向当前会话时才允许挂定时器', () => {
    const created = { token: 'a' }
    expect(canAttachSessionTimers(created, created)).toBe(true)
    // 首次推流期间被 stopSession 中止，session 已置空
    expect(canAttachSessionTimers(created, null)).toBe(false)
    // 中途换了一次投屏，旧会话不能继续写定时器
    expect(canAttachSessionTimers(created, { token: 'b' })).toBe(false)
  })
})
