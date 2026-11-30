import { Capacitor, registerPlugin } from '@capacitor/core'

export interface OverlayStatus {
  supported: boolean
  canDrawOverlays: boolean
  notificationsGranted: boolean
}

export interface StartScreenTimeOverlayOptions {
  title: string
  device: string
  childName: string
  /** 结束时间，epoch 毫秒 */
  endsAt: number
  minutes: number
}

interface ScreenTimeOverlayPlugin {
  getStatus(): Promise<OverlayStatus>
  requestOverlayPermission(): Promise<{ requested: boolean }>
  requestNotificationPermission(): Promise<void>
  start(options: StartScreenTimeOverlayOptions): Promise<void>
  stop(): Promise<void>
}

const plugin = registerPlugin<ScreenTimeOverlayPlugin>('ScreenTimeOverlay')

function isAndroidNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
}

export function isOverlaySupported(): boolean {
  return isAndroidNative()
}

export async function getOverlayStatus(): Promise<OverlayStatus> {
  if (!isAndroidNative()) {
    return { supported: false, canDrawOverlays: false, notificationsGranted: false }
  }
  try {
    const status = await plugin.getStatus()
    return { ...status, notificationsGranted: status.notificationsGranted ?? false }
  } catch {
    return { supported: false, canDrawOverlays: false, notificationsGranted: false }
  }
}

/** 打开系统悬浮窗授权页；是否授权需在回到前台后重新查询 */
export async function requestOverlayPermission(): Promise<boolean> {
  if (!isAndroidNative()) return false
  try {
    await plugin.requestOverlayPermission()
    return true
  } catch {
    return false
  }
}

export async function requestNotificationPermission(): Promise<void> {
  if (!isAndroidNative()) return
  try {
    await plugin.requestNotificationPermission()
  } catch {
    // 用户拒绝或系统不支持时忽略
  }
}

export async function startScreenTimeOverlay(
  options: StartScreenTimeOverlayOptions
): Promise<void> {
  if (!isAndroidNative() || !Number.isFinite(options.endsAt)) return
  await plugin.start(options)
}

export async function stopScreenTimeOverlay(): Promise<void> {
  if (!isAndroidNative()) return
  try {
    await plugin.stop()
  } catch {
    // 服务未启动或已被系统回收时忽略
  }
}
