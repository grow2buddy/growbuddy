import { describe, expect, it } from 'vitest'
import type { SproutSettings } from '../types'
import { createInitialState, reduce } from './machine'
import {
  emptyBudget,
  isQuietWindow,
  markVoiceTurn,
  rollBudget,
  voiceCooldownLeft,
  voiceEntryState
} from './policy'
import type { ReduceContext, SproutState } from './types'

const T = new Date('2026-12-17T10:00:00+08:00').getTime()

function settings(patch: Partial<SproutSettings> = {}): SproutSettings {
  return {
    enabled: true,
    size: 'm',
    edge: 'right',
    offsetY: 0.62,
    muted: false,
    voiceEnabled: true,
    voiceVolume: 0.9,
    voiceRoles: { sprout: true, pet: true, plant: true },
    dailyBubbles: 6,
    guideEnabled: true,
    sleepFrom: '21:30',
    sleepTo: '07:00',
    skin: 'default',
    reduceMotion: false,
    ...patch
  }
}

function ctx(patch: Partial<ReduceContext> = {}): ReduceContext {
  return { now: T, settings: settings(), childName: '东东', ...patch }
}

function base(patch: Partial<SproutState> = {}): SproutState {
  return { ...createInitialState(T, 'home', settings()), ...patch }
}

describe('状态机：基本在场', () => {
  it('初始是 idle，不隐藏', () => {
    const state = createInitialState(T, 'home', settings())
    expect(state.phase).toBe('idle')
    expect(state.hiddenReason).toBeNull()
  })

  it('关掉总开关直接 hidden', () => {
    const state = createInitialState(T, 'home', settings({ enabled: false }))
    expect(state.phase).toBe('hidden')
    expect(state.hiddenReason).toBe('disabled')
  })

  it('外部条件（游戏/看板/家长端）优先隐藏，且点击没有反应', () => {
    const result = reduce(base(), { type: 'tap' }, ctx({ hiddenReason: 'game' }))
    expect(result.state.phase).toBe('hidden')
    expect(result.effects.some((effect) => effect.kind === 'bubble')).toBe(false)
  })

  it('隐藏后收到 show 会挥手出来', () => {
    const hidden = base({ phase: 'hidden', hiddenReason: 'parent' })
    const result = reduce(hidden, { type: 'show' }, ctx())
    expect(result.state.phase).toBe('idle')
    expect(result.state.pose).toBe('wave')
  })
})

describe('状态机：点击与连点', () => {
  it('第一次点击跳一下并说一句', () => {
    const result = reduce(base(), { type: 'tap' }, ctx())
    expect(result.state.phase).toBe('interact')
    expect(result.state.pose).toBe('hop')
    expect(result.state.bubble?.text).toBeTruthy()
  })

  it('冷却内的第二次点击只跳不动嘴', () => {
    const first = reduce(base(), { type: 'tap' }, ctx())
    const second = reduce(first.state, { type: 'tap' }, ctx({ now: T + 300 }))
    expect(second.state.pose).toBe('hop')
    // 沿用上一条气泡，不新说一句
    expect(second.state.bubble?.text).toBe(first.state.bubble?.text)
  })

  it('连点三次会惊讶并换一句', () => {
    const first = reduce(base(), { type: 'tap' }, ctx())
    let state = reduce(first.state, { type: 'tap' }, ctx({ now: T + 200 })).state
    const third = reduce(state, { type: 'tap' }, ctx({ now: T + 400 }))
    expect(third.state.face).toBe('surprised')
    expect(third.state.pose).toBe('surprised')
    expect(third.state.bubble?.text).toBeTruthy()
    expect(third.state.bubble?.text).not.toBe(first.state.bubble?.text)
  })

  it('睡着时点一下会醒，并说「我醒啦」这类话', () => {
    const sleeping = base({ phase: 'sleeping', pose: 'sleep', face: 'sleepy', resume: 'sleeping' })
    const result = reduce(sleeping, { type: 'tap' }, ctx())
    expect(result.state.face).toBe('happy')
    expect(result.effects.some((effect) => effect.kind === 'sound' && effect.name === 'wake')).toBe(true)
  })
})

describe('状态机：情境', () => {
  it('打卡成功会跳并撒星星', () => {
    const result = reduce(base(), { type: 'celebrate', reason: 'checkin' }, ctx())
    expect(result.state.pose).toBe('cheer')
    expect(result.effects.some((effect) => effect.kind === 'particle')).toBe(true)
  })

  it('兑换被拒会耷拉叶子', () => {
    const result = reduce(base(), { type: 'deny', reason: 'medals' }, ctx())
    expect(result.state.face).toBe('sad')
    expect(result.state.bubble?.tone).toBe('sad')
  })

  it('静置超过 3 分钟会睡', () => {
    const result = reduce(base(), { type: 'idle', ms: 4 * 60 * 1000 }, ctx())
    expect(result.state.phase).toBe('sleeping')
  })

  it('正在听的时候不会入睡', () => {
    const listening = base({ phase: 'listening' })
    expect(reduce(listening, { type: 'idle', ms: 10 * 60 * 1000 }, ctx()).state.phase).toBe('listening')
  })
})

describe('状态机：语音', () => {
  it('长按进入聆听并请求打开麦克风', () => {
    const result = reduce(base(), { type: 'longPress' }, ctx())
    expect(result.state.phase).toBe('listening')
    expect(result.state.face).toBe('listen')
    expect(result.effects.some((effect) => effect.kind === 'openVoice')).toBe(true)
  })

  it('回应会同时出气泡与播报', () => {
    const thinking = base({ phase: 'thinking' })
    const result = reduce(thinking, { type: 'voiceReply', text: '今天还有两项。', emotion: 'calm' }, ctx())
    expect(result.state.phase).toBe('speaking')
    expect(result.state.pose).toBe('speak')
    expect(result.state.bubble?.text).toBe('今天还有两项。')
    expect(result.effects.some((effect) => effect.kind === 'speak')).toBe(true)
  })

  it('没听清会说自己没听清，而不是装作听懂', () => {
    const result = reduce(base(), { type: 'voiceError', code: 'NoSpeech' }, ctx())
    expect(result.state.face).toBe('sad')
    expect(result.state.bubble?.text).toContain('没听清')
  })

  it('云端未配置时给出「耳朵还没接好」', () => {
    const result = reduce(base(), { type: 'voiceError', code: 'NotConfigured' }, ctx())
    expect(result.state.bubble?.text).toContain('耳朵')
  })
})

describe('配额与免打扰', () => {
  it('主动气泡用完后不再主动说话', () => {
    const state = base({
      budget: { ...emptyBudget(T), bubbles: 6 }
    })
    const result = reduce(state, { type: 'celebrate', reason: 'checkin' }, ctx())
    expect(result.state.bubble).toBeNull()
  })

  it('被动回应不受每日配额限制', () => {
    const state = base({ budget: { ...emptyBudget(T), bubbles: 99 }, phase: 'thinking' })
    const result = reduce(state, { type: 'voiceReply', text: '我在。', emotion: 'calm' }, ctx())
    expect(result.state.bubble?.text).toBe('我在。')
  })

  it('免打扰时段不弹主动气泡，但仍会跳', () => {
    const quiet = settings({ sleepFrom: '00:00', sleepTo: '23:59' })
    const result = reduce(base(), { type: 'tap' }, ctx({ settings: quiet }))
    expect(result.state.pose).toBe('hop')
    expect(result.state.bubble).toBeNull()
  })

  it('免打扰判断支持跨午夜', () => {
    const at2230 = new Date('2026-12-17T22:30:00+08:00').getTime()
    const at0300 = new Date('2026-12-17T03:00:00+08:00').getTime()
    expect(isQuietWindow(at2230, '21:30', '07:00')).toBe(true)
    expect(isQuietWindow(at0300, '21:30', '07:00')).toBe(true)
    expect(isQuietWindow(T, '21:30', '07:00')).toBe(false)
  })

  it('跨天后配额自动清零', () => {
    const yesterday = { ...emptyBudget(T), day: '2026-12-16', bubbles: 5, voiceTurns: 8 }
    const rolled = rollBudget(yesterday, T)
    expect(rolled.bubbles).toBe(0)
    expect(rolled.voiceTurns).toBe(0)
    expect(rolled.day).not.toBe('2026-12-16')
  })

  it('十轮语音窗口内超过三轮需要等', () => {
    let budget = emptyBudget(T)
    budget = markVoiceTurn(budget, T)
    budget = markVoiceTurn(budget, T + 1000)
    budget = markVoiceTurn(budget, T + 2000)
    expect(voiceCooldownLeft(budget, T + 3000)).toBeGreaterThan(0)
  })

  it('没配云端时语音入口不可用', () => {
    expect(voiceEntryState(settings(), emptyBudget(T), T, { cloudReady: false })).toBe('unavailable')
    expect(voiceEntryState(settings(), emptyBudget(T), T, { cloudReady: true })).toBe('ready')
  })
})

describe('页面切换', () => {
  it('换页会挥手，并记下这一页已经介绍过', () => {
    const first = reduce(base({ page: 'home' }), { type: 'enter', page: 'pets' }, ctx())
    expect(first.state.pose).toBe('wave')
    expect(first.state.budget.introduced).toContain('pets')
  })

  it('同一页重复进入不会再介绍一遍', () => {
    const first = reduce(base({ page: 'pets' }), { type: 'enter', page: 'pets' }, ctx())
    expect(first.state.bubble).toBeNull()
  })

  it('回首页且还有未完成项时提醒一次', () => {
    const state = base({ page: 'pets', budget: { ...emptyBudget(T), introduced: ['home'] } })
    const result = reduce(state, { type: 'enter', page: 'home' }, ctx({ remaining: 2 }))
    expect(result.state.bubble?.text).toContain('2')
  })
})
