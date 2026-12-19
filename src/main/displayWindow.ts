import type { DisplayEntrySource } from '../shared/types'

/**
 * 成长看板进入/退出时的窗口操作层。
 *
 * 这里只依赖一个可注入的最小窗口接口：单测可以拿假窗口断言「谁被调用、调用顺序」，
 * 不必启动 Electron。真正的 BrowserWindow 在主进程里直接传进来即可。
 */
export interface DisplayWindowHandle {
  isDestroyed(): boolean
  isMinimized(): boolean
  isVisible(): boolean
  isFocused(): boolean
  restore(): void
  show(): void
  focus(): void
  setAlwaysOnTop(flag: boolean, level?: 'screen-saver'): void
  setFullScreen(flag: boolean): void
  setSimpleFullScreen?(flag: boolean): void
}

export interface DisplayWindowOptions {
  /** process.platform：macOS 用 simpleFullScreen 才能和置顶配合 */
  platform: string
  /** 演示素材录制时不进全屏，避免截图过慢 */
  demoCapture: boolean
}

export type DisplayEnterDecision =
  | 'entered-user'
  | 'entered-foreground'
  | 'entered-idle'
  | 'skipped-unavailable'
  | 'skipped-hidden'
  | 'skipped-background'

export function normalizeDisplayEntrySource(value: unknown): DisplayEntrySource {
  // 不认识的来源按自动到点处理：宁可少动窗口，也不当成用户主动操作去抢焦点
  return value === 'user' || value === 'idle' ? value : 'schedule'
}

function applyFullScreen(win: DisplayWindowHandle, on: boolean, options: DisplayWindowOptions): void {
  if (options.demoCapture) return
  if (options.platform === 'darwin' && win.setSimpleFullScreen) win.setSimpleFullScreen(on)
  else win.setFullScreen(on)
}

/**
 * 进入展示模式。
 *
 * 只有 source==='user' 才会 show / restore / focus；自动到点与应用内空闲都只对
 * 「本来就在前台、已经显示」的窗口做全屏和置顶，绝不把后台窗口放出来、也不抢前台焦点。
 */
export function enterDisplayWindow(
  win: DisplayWindowHandle | null,
  source: DisplayEntrySource,
  options: DisplayWindowOptions
): DisplayEnterDecision {
  if (!win || win.isDestroyed()) return 'skipped-unavailable'

  if (source === 'user') {
    if (win.isMinimized()) win.restore()
    win.show()
    applyFullScreen(win, true, options)
    if (!options.demoCapture) win.setAlwaysOnTop(true, 'screen-saver')
    win.focus()
    return 'entered-user'
  }

  if (source === 'idle') {
    // 应用内空闲触发：同样要求窗口已在前台，避免「判定时在前台、IPC 到达时用户已切走」
    if (!win.isVisible() || win.isMinimized()) return 'skipped-hidden'
    if (!win.isFocused()) return 'skipped-background'
    applyFullScreen(win, true, options)
    if (!options.demoCapture) win.setAlwaysOnTop(true, 'screen-saver')
    return 'entered-idle'
  }

  // schedule：到点自动展示只在应用已经处于前台时生效
  if (!win.isVisible() || win.isMinimized()) return 'skipped-hidden'
  if (!win.isFocused()) return 'skipped-background'
  applyFullScreen(win, true, options)
  if (!options.demoCapture) win.setAlwaysOnTop(true, 'screen-saver')
  win.focus()
  return 'entered-foreground'
}

/** 退出展示模式：只还原层级与全屏，从不改变窗口可见性 */
export function exitDisplayWindow(
  win: DisplayWindowHandle | null,
  options: DisplayWindowOptions
): void {
  if (!win || win.isDestroyed()) return
  win.setAlwaysOnTop(false)
  applyFullScreen(win, false, options)
}
