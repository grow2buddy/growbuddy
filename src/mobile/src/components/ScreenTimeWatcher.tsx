import { useEffect, useRef, useState } from 'react'
import {
  getOverlayStatus,
  isOverlaySupported,
  startScreenTimeOverlay,
  stopScreenTimeOverlay
} from '../lib/overlay'
import { onAppResume } from '../lib/native'
import { useScreenTimeTarget } from '../lib/useScreenTime'

/** 根据同步到的计时器启停 Android 悬浮窗；自然到点后交给原生服务展示「时间到啦」 */
export default function ScreenTimeWatcher() {
  const { enabled, device, timer, childName, timers } = useScreenTimeTarget()
  const [canDraw, setCanDraw] = useState(false)
  const [permissionChecked, setPermissionChecked] = useState(false)
  const startedId = useRef<string | null>(null)
  const startedDevice = useRef<string | null>(null)
  const timersRef = useRef(timers)
  timersRef.current = timers

  useEffect(() => {
    if (!isOverlaySupported()) return
    let alive = true
    const check = async () => {
      const status = await getOverlayStatus()
      if (alive) {
        setCanDraw(status.supported && status.canDrawOverlays)
        setPermissionChecked(true)
      }
    }
    void check()
    const off = onAppResume(() => void check())
    return () => {
      alive = false
      off()
    }
  }, [])

  useEffect(() => {
    if (!isOverlaySupported()) return
    if (!enabled) {
      void stopScreenTimeOverlay()
      startedId.current = null
      startedDevice.current = null
      return
    }
    // 等授权状态查询完成，避免启动瞬间误停已在运行的悬浮窗
    if (!permissionChecked) return
    if (!canDraw) {
      void stopScreenTimeOverlay()
      startedId.current = null
      startedDevice.current = null
      return
    }

    if (startedDevice.current && startedDevice.current !== device) {
      void stopScreenTimeOverlay()
      startedId.current = null
      startedDevice.current = null
    }

    if (!timer) {
      const started = startedId.current
      if (!started) return
      const record = timersRef.current.find((item) => item.id === started)
      // 提前结束或记录被删除时关闭；自然结束保留原生「时间到啦」卡片
      if (!record || record.status === 'stopped') {
        void stopScreenTimeOverlay()
        startedId.current = null
        startedDevice.current = null
      }
      return
    }

    const endsAt = Date.parse(timer.endsAt)
    if (!Number.isFinite(endsAt) || endsAt <= Date.now()) return
    if (startedId.current === timer.id && startedDevice.current === device) return

    startedId.current = timer.id
    startedDevice.current = device
    void startScreenTimeOverlay({
      title: timer.title,
      device,
      childName,
      endsAt,
      minutes: timer.minutes
    }).catch(() => {
      startedId.current = null
      startedDevice.current = null
    })
  }, [enabled, permissionChecked, canDraw, device, timer, childName, timers])

  return null
}
