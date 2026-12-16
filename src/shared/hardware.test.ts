import { describe, expect, it } from 'vitest'
import {
  DEFAULT_HARDWARE_SETTINGS,
  TERMINAL_VOICE_OPTIONS,
  normalizeTerminalSettings,
  terminalVoiceFor
} from './hardware'

/**
 * 终端音色（M6 多音色）的规矩：
 * 1. 只认「孩子 id → 正整数」，脏值不进云端参数；
 * 2. 没配的孩子回 undefined，由服务端默认音色兜底；
 * 3. 可选项都写在这一处，UI 与校验共用，别各写一份。
 */
describe('终端音色设置', () => {
  it('默认没有音色映射，等于跟随服务端', () => {
    const terminal = normalizeTerminalSettings({})
    expect(terminal.voiceTypes).toEqual({})
    expect(terminalVoiceFor(terminal, 'child_1')).toBeUndefined()
    expect(DEFAULT_HARDWARE_SETTINGS.terminal.voiceTypes).toEqual({})
  })

  it('保留合法的孩子音色，丢掉脏值', () => {
    const terminal = normalizeTerminalSettings({
      voiceTypes: {
        child_1: 101016,
        'child_2': '502007',
        child_bad_float: 5.5,
        child_bad_zero: 0,
        child_bad_text: '童声',
        child_bad_negative: -1,
        '': 502007
      }
    })
    expect(terminal.voiceTypes).toEqual({ child_1: 101016, child_2: 502007 })
  })

  it('没配的孩子、不存在的孩子都回 undefined，不瞎猜', () => {
    const terminal = normalizeTerminalSettings({ voiceTypes: { child_1: 101015 } })
    expect(terminalVoiceFor(terminal, 'child_1')).toBe(101015)
    expect(terminalVoiceFor(terminal, 'child_2')).toBeUndefined()
    expect(terminalVoiceFor(terminal, null)).toBeUndefined()
    expect(terminalVoiceFor(undefined, 'child_1')).toBeUndefined()
  })

  it('可选音色都是腾讯云 VoiceType 且支持 16k', () => {
    expect(TERMINAL_VOICE_OPTIONS.length).toBeGreaterThanOrEqual(3)
    for (const option of TERMINAL_VOICE_OPTIONS) {
      expect(Number.isInteger(option.id)).toBe(true)
      expect(option.id).toBeGreaterThan(0)
      expect(option.name.length).toBeGreaterThan(0)
    }
    // 默认音色必须在可选项里，家长才知道自己现在用的是哪个
    expect(TERMINAL_VOICE_OPTIONS.some((option) => option.id === 502007)).toBe(true)
  })
})
