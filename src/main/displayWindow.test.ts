import { describe, expect, it } from 'vitest'
import {
  enterDisplayWindow,
  exitDisplayWindow,
  normalizeDisplayEntrySource,
  type DisplayWindowHandle
} from './displayWindow'

interface FakeState {
  destroyed?: boolean
  minimized?: boolean
  visible?: boolean
  focused?: boolean
}

/** 记录调用序列的假窗口：断言的是「窗口有没有被动过、按什么顺序动」 */
function fakeWindow(state: FakeState = {}) {
  const calls: string[] = []
  let minimized = state.minimized ?? false
  let visible = state.visible ?? true
  let focused = state.focused ?? true
  const win: DisplayWindowHandle = {
    isDestroyed: () => state.destroyed ?? false,
    isMinimized: () => minimized,
    isVisible: () => visible,
    isFocused: () => focused,
    restore: () => {
      calls.push('restore')
      minimized = false
    },
    show: () => {
      calls.push('show')
      visible = true
    },
    focus: () => {
      calls.push('focus')
      focused = true
    },
    setAlwaysOnTop: (flag) => calls.push(`setAlwaysOnTop:${flag}`),
    setFullScreen: (flag) => calls.push(`setFullScreen:${flag}`)
  }
  return { win, calls }
}

const options = { platform: 'win32', demoCapture: false }

describe('进入成长看板：窗口层守卫', () => {
  it('其他应用在前台时（窗口可见但失焦），到点展示不 show / 不 focus / 不改层级', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: false })
    const decision = enterDisplayWindow(win, 'schedule', options)
    expect(decision).toBe('skipped-background')
    expect(calls).toEqual([])
  })

  it('窗口已收起到托盘时，到点展示不会把窗口放出来', () => {
    const { win, calls } = fakeWindow({ visible: false, focused: false })
    const decision = enterDisplayWindow(win, 'schedule', options)
    expect(decision).toBe('skipped-hidden')
    expect(calls).toEqual([])
  })

  it('窗口在前台时，到点展示只做全屏 + 置顶，不重复 show，也不改可见性', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: true })
    const decision = enterDisplayWindow(win, 'schedule', options)
    expect(decision).toBe('entered-foreground')
    expect(calls).toEqual(['setFullScreen:true', 'setAlwaysOnTop:true', 'focus'])
    expect(calls).not.toContain('show')
  })

  it('应用内空闲触发时，窗口已不在前台则不改变层级（不抢别的软件）', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: false })
    const decision = enterDisplayWindow(win, 'idle', options)
    expect(decision).toBe('skipped-background')
    expect(calls).toEqual([])
  })

  it('应用内空闲触发且窗口在前台时，只做全屏 + 置顶，不 show / 不 focus', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: true })
    const decision = enterDisplayWindow(win, 'idle', options)
    expect(decision).toBe('entered-idle')
    expect(calls).toEqual(['setFullScreen:true', 'setAlwaysOnTop:true'])
    expect(calls).not.toContain('show')
    expect(calls).not.toContain('focus')
  })

  it('应用内空闲触发但窗口已收起时，保持后台，不改变可见性', () => {
    const { win, calls } = fakeWindow({ visible: false, focused: false })
    expect(enterDisplayWindow(win, 'idle', options)).toBe('skipped-hidden')
    expect(calls).toEqual([])
  })

  it('用户主动打开时允许恢复正常展示流程', () => {
    const { win, calls } = fakeWindow({ visible: false, minimized: true, focused: false })
    const decision = enterDisplayWindow(win, 'user', options)
    expect(decision).toBe('entered-user')
    expect(calls).toEqual([
      'restore',
      'show',
      'setFullScreen:true',
      'setAlwaysOnTop:true',
      'focus'
    ])
  })

  it('窗口已销毁时不做任何操作', () => {
    const { win, calls } = fakeWindow({ destroyed: true })
    expect(enterDisplayWindow(win, 'user', options)).toBe('skipped-unavailable')
    expect(calls).toEqual([])
  })

  it('重复的自动进入请求不会累积 show / focus 调用（投屏反复刷新的场景）', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: false })
    for (let index = 0; index < 5; index += 1) enterDisplayWindow(win, 'schedule', options)
    expect(calls).toEqual([])
  })
})

describe('退出成长看板：只还原层级与全屏', () => {
  it('退出时清掉置顶与全屏，不改变可见性', () => {
    const { win, calls } = fakeWindow({ visible: true, focused: false })
    exitDisplayWindow(win, options)
    expect(calls).toEqual(['setAlwaysOnTop:false', 'setFullScreen:false'])
  })

  it('窗口已销毁时安全跳过', () => {
    const { win, calls } = fakeWindow({ destroyed: true })
    exitDisplayWindow(win, options)
    expect(calls).toEqual([])
  })
})

describe('进入来源解析', () => {
  it('只认可 user / idle，其余（含缺失、伪造值）按自动到点处理', () => {
    expect(normalizeDisplayEntrySource('user')).toBe('user')
    expect(normalizeDisplayEntrySource('idle')).toBe('idle')
    expect(normalizeDisplayEntrySource('schedule')).toBe('schedule')
    expect(normalizeDisplayEntrySource(undefined)).toBe('schedule')
    expect(normalizeDisplayEntrySource('whatever')).toBe('schedule')
  })
})
