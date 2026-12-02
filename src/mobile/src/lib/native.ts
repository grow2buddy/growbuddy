import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { StatusBar } from '@capacitor/status-bar'

export function isNative(): boolean {
  return Capacitor.isNativePlatform()
}

export function isAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

/** 管理后台展示用的平台标识：android / ios / web */
export function platformLabel(): string {
  try {
    return Capacitor.getPlatform()
  } catch {
    return 'web'
  }
}

export async function setupNative(): Promise<void> {
  if (!isNative()) return
  try {
    // 状态栏图标深浅由 Android 主题（values / values-night）控制，避免插件覆盖后变白
    await StatusBar.setOverlaysWebView({ overlay: false })
  } catch {
    // 状态栏不可用时忽略
  }
}

/** Android 返回键：返回 true 表示已消费，否则最小化应用 */
export function onSystemBack(handler: () => boolean): () => void {
  if (!isNative()) return () => undefined
  const listener = CapApp.addListener('backButton', () => {
    if (!handler()) void CapApp.minimizeApp()
  })
  return () => {
    void listener.then((handle) => handle.remove())
  }
}

/** 轻触反馈：打卡等操作使用，失败时忽略 */
export function tapFeedback(): void {
  try {
    navigator.vibrate?.(12)
  } catch {
    // 设备不支持震动时忽略
  }
}

/** 全部完成时的庆祝震动 */
export function celebrateFeedback(): void {
  try {
    navigator.vibrate?.([0, 40, 60, 40, 90])
  } catch {
    // 设备不支持震动时忽略
  }
}

/** 应用回到前台 */
export function onAppResume(handler: () => void): () => void {
  if (!isNative()) {
    const listener = () => {
      if (document.visibilityState === 'visible') handler()
    }
    document.addEventListener('visibilitychange', listener)
    return () => document.removeEventListener('visibilitychange', listener)
  }
  const listener = CapApp.addListener('appStateChange', ({ isActive }) => {
    if (isActive) handler()
  })
  return () => {
    void listener.then((handle) => handle.remove())
  }
}
