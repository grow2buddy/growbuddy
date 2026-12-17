import { describe, expect, it } from 'vitest'
import type { SproutSettings } from '../types'
import { createInitialState, reduce } from './machine'
import { DEFAULT_SPROUT_SETTINGS, resolveSproutSettings } from './defaults'
import type { ReduceContext } from './types'

const T = new Date('2026-12-17T10:00:00+08:00').getTime()

function settings(patch: Partial<SproutSettings> = {}): SproutSettings {
  return { ...DEFAULT_SPROUT_SETTINGS, ...patch }
}

function ctx(patch: Partial<ReduceContext> = {}): ReduceContext {
  return { now: T, settings: settings(), childName: '东东', ...patch }
}

describe('say：界面事件让芽说一句', () => {
  it('默认算主动气泡，计入配额', () => {
    const state = createInitialState(T, 'home', settings())
    const result = reduce(state, { type: 'say', text: '计时到啦。' }, ctx())
    expect(result.state.bubble?.text).toBe('计时到啦。')
    expect(result.state.budget.bubbles).toBe(1)
  })

  it('免打扰里不出声也不弹', () => {
    const state = createInitialState(T, 'home', settings())
    const quiet = ctx({ now: new Date('2026-12-17T22:30:00+08:00').getTime() })
    const result = reduce(state, { type: 'say', text: '该睡了。' }, quiet)
    expect(result.state.bubble).toBeNull()
  })

  it('引导关掉后不主动开口', () => {
    const off = settings({ guideEnabled: false })
    const state = createInitialState(T, 'home', off)
    const result = reduce(state, { type: 'say', text: '还有 2 项。' }, ctx({ settings: off }))
    expect(result.state.bubble).toBeNull()
  })

  it('可以指定表情，被动语句不计配额', () => {
    const state = createInitialState(T, 'home', settings())
    const result = reduce(
      state,
      { type: 'say', text: '我听见啦。', face: 'listen', proactive: false },
      ctx()
    )
    expect(result.state.face).toBe('listen')
    expect(result.state.budget.bubbles).toBe(0)
  })
})

describe('设置归一化：老数据与越界值', () => {
  it('没有 sprout 时给默认', () => {
    const value = resolveSproutSettings(undefined)
    expect(value).toEqual(DEFAULT_SPROUT_SETTINGS)
  })

  it('越界的位置、音量、次数都被夹回区间', () => {
    const value = resolveSproutSettings({
      offsetY: 4,
      voiceVolume: -1,
      dailyBubbles: 999,
      size: 'xl' as SproutSettings['size']
    })
    expect(value.offsetY).toBeLessThanOrEqual(0.92)
    expect(value.voiceVolume).toBe(0)
    expect(value.dailyBubbles).toBe(20)
    expect(value.size).toBe(DEFAULT_SPROUT_SETTINGS.size)
  })

  it('时间格式不对时保留默认免打扰时段', () => {
    const value = resolveSproutSettings({ sleepFrom: '25点', sleepTo: '8:00' })
    expect(value.sleepFrom).toBe(DEFAULT_SPROUT_SETTINGS.sleepFrom)
    expect(value.sleepTo).toBe(DEFAULT_SPROUT_SETTINGS.sleepTo)
  })
})
