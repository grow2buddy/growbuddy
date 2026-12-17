import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SPROUT_SETTINGS } from './defaults'
import { createInitialState } from './machine'
import {
  diffSproutState,
  emitSproutTelemetry,
  reportSproutVoiceError,
  reportSproutVoiceTurn,
  setSproutTelemetrySink,
  type SproutTelemetryEvent
} from './telemetry'
import type { SproutState } from './types'

const T = new Date('2026-12-17T10:00:00+08:00').getTime()

function base(patch: Partial<SproutState> = {}): SproutState {
  return { ...createInitialState(T, 'home', DEFAULT_SPROUT_SETTINGS), ...patch }
}

let captured: SproutTelemetryEvent[] = []

beforeEach(() => {
  captured = []
  setSproutTelemetrySink((event) => captured.push(event))
})

afterEach(() => {
  setSproutTelemetrySink(null)
})

describe('出现与隐藏', () => {
  it('从可见变隐藏，带上原因和页面', () => {
    const events = diffSproutState(base(), base({ phase: 'hidden', hiddenReason: 'parent' }))
    expect(events).toEqual([{ name: 'sprout_hidden', ext1: 'parent', ext2: 'home' }])
  })

  it('从隐藏变可见，报一次出现', () => {
    const events = diffSproutState(
      base({ phase: 'hidden', hiddenReason: 'game' }),
      base({ phase: 'idle', hiddenReason: null })
    )
    expect(events).toEqual([{ name: 'sprout_shown', ext1: 'home' }])
  })

  it('一直可见或一直隐藏都不重复报', () => {
    expect(diffSproutState(base(), base())).toEqual([])
    const hidden = base({ phase: 'hidden', hiddenReason: 'pin' })
    expect(diffSproutState(hidden, hidden)).toEqual([])
  })

  it('隐藏原因缺失时用 unknown，不留空字段', () => {
    const events = diffSproutState(base(), base({ phase: 'hidden', hiddenReason: null }))
    expect(events[0]?.ext1).toBe('unknown')
  })
})

describe('气泡', () => {
  it('新气泡报场景、是否主动、还剩几条', () => {
    const events = diffSproutState(base(), base({ bubble: { text: '我在呢。', proactive: true } }), {
      remainingBubbles: 4
    })
    expect(events).toEqual([
      { name: 'sprout_bubble', ext1: 'home', ext2: '1', ext3: '4' }
    ])
  })

  it('被动回应的气泡标 0', () => {
    const events = diffSproutState(base(), base({ bubble: { text: '怎么啦？' } }))
    expect(events[0]?.ext2).toBe('0')
  })

  it('同一句话不会每帧都报', () => {
    const bubble = { text: '我在呢。' }
    expect(diffSproutState(base({ bubble }), base({ bubble }))).toEqual([])
  })

  it('气泡文本本身不上报（可能有孩子名字）', () => {
    const events = diffSproutState(base(), base({ bubble: { text: '东东，加油！' } }))
    expect(JSON.stringify(events)).not.toContain('东东')
  })
})

describe('语音一轮', () => {
  it('成功的一轮：类型、动作、分段耗时才上报', () => {
    reportSproutVoiceTurn({
      ok: true,
      kind: 'action',
      action: 'checkin',
      ms: 1830,
      transcriptLength: 9,
      asrMs: 640,
      modelMs: 980,
      ttsMs: 210
    })
    expect(captured).toHaveLength(1)
    const event = captured[0]
    expect(event?.name).toBe('sprout_voice_turn')
    expect(event?.ext1).toBe('action:checkin')
    expect(event?.ext2).toBe('1')
    expect(event?.ext3).toContain('ms=1830')
    expect(event?.ext3).toContain('len=9')
    expect(event?.ext3).toContain('asr=640')
    expect(event?.ext3).toContain('model=980')
    expect(event?.ext3).toContain('tts=210')
  })

  it('失败的一轮把状态码塞进 ext2', () => {
    reportSproutVoiceTurn({
      ok: false,
      kind: 'error',
      code: 'TooShort',
      ms: 300,
      transcriptLength: 0
    })
    expect(captured[0]?.ext2).toBe('0:TooShort')
    // 没测到的分段不写，避免出现 nan=
    expect(captured[0]?.ext3).not.toContain('asr=')
    expect(captured[0]?.ext3).not.toContain('tts=')
  })

  it('错误码单独一条，带阶段', () => {
    reportSproutVoiceError('TerminalBusy', 'listen')
    expect(captured[0]).toEqual({
      name: 'sprout_voice_error',
      ext1: 'TerminalBusy',
      ext2: 'listen'
    })
  })

  it('识别文本不上报，只报长度', () => {
    reportSproutVoiceTurn({
      ok: true,
      kind: 'answer',
      ms: 1200,
      transcriptLength: 14
    })
    const dump = JSON.stringify(captured)
    expect(dump).not.toMatch(/[\u4e00-\u9fa5]/)
    expect(dump).toContain('len=14')
  })
})

describe('管道本身', () => {
  it('没有 sink 时静默丢弃，不抛错', () => {
    setSproutTelemetrySink(null)
    expect(() => emitSproutTelemetry({ name: 'sprout_shown', ext1: 'home' })).not.toThrow()
    expect(captured).toHaveLength(0)
  })

  it('sink 自己抛错也不能影响角色', () => {
    setSproutTelemetrySink(() => {
      throw new Error('上报炸了')
    })
    expect(() => emitSproutTelemetry({ name: 'sprout_shown', ext1: 'home' })).not.toThrow()
  })

  it('换 sink 后事件走新的那条', () => {
    const second: SproutTelemetryEvent[] = []
    setSproutTelemetrySink((event) => second.push(event))
    emitSproutTelemetry({ name: 'sprout_shown', ext1: 'study' })
    expect(captured).toHaveLength(0)
    expect(second).toHaveLength(1)
  })
})
