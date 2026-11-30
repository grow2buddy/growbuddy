import { useMemo } from 'react'
import type { Timer } from '@shared/types'
import { useMobileStore } from './store'
import { pickRunningScreenTimer, screenDeviceOptions } from './screenTime'
import { defaultScreenTimeSettings } from './sync'

const FALLBACK_DEVICES = ['平板', '手机', '电脑', '电视']

export interface ScreenTimeTarget {
  enabled: boolean
  device: string
  devices: string[]
  /** 本机设备上状态为 running 的兑换计时；自然到点后仍会保留，直到电脑端标记结束 */
  timer: Timer | null
  childName: string
  timers: Timer[]
}

/** 手机/平板端共用的屏幕时间选择逻辑 */
export function useScreenTimeTarget(): ScreenTimeTarget {
  const state = useMobileStore()
  const parts = state.parts
  const timers = parts?.timers ?? []
  const configured = state.config?.screenTime?.device?.trim()
  const devices = useMemo(() => {
    const options = screenDeviceOptions(parts)
    const list = options.length ? [...options] : [...FALLBACK_DEVICES]
    // 已选设备即使暂时没出现在奖励库里，也保留在下拉框中，避免选择被清空
    if (configured && !list.includes(configured)) list.unshift(configured)
    return list
  }, [parts, configured])
  const settings = state.config?.screenTime ?? defaultScreenTimeSettings()
  const device = configured || devices[0]
  const timer = useMemo(() => pickRunningScreenTimer(timers, device), [timers, device])
  const childName = timer
    ? (parts?.meta.children.find((child) => child.id === timer.childId)?.name ?? '宝贝')
    : ''
  return { enabled: settings.enabled, device, devices, timer, childName, timers }
}
