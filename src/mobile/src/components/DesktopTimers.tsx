import { useEffect, useMemo, useState } from 'react'
import { useMobileStore } from '../lib/store'
import { useScreenTimeTarget } from '../lib/useScreenTime'
import { formatScreenTimeRemaining, screenTimeRemainingMs } from '../lib/screenTime'

/**
 * 电脑端开启的计时（手动计时器、游戏时间、其他设备的屏幕时间）。
 * 同步到手机 / 平板后在这里一起倒计时，避免只有电脑能看到。
 */
export default function DesktopTimers() {
  const state = useMobileStore()
  const parts = state.parts
  const { enabled, device } = useScreenTimeTarget()
  const [now, setNow] = useState(() => Date.now())

  const visible = useMemo(() => {
    // 本机自己的屏幕时间由 ScreenTimeBanner / 悬浮窗负责，这里只补它没覆盖到的计时
    const ownDevice = enabled ? device.trim() : ''
    return (parts?.timers ?? [])
      .filter((timer) => timer.status === 'running')
      .filter(
        (timer) =>
          !(
            ownDevice &&
            timer.source === 'reward' &&
            (timer.device ?? '').trim() === ownDevice
          )
      )
      .sort((left, right) => Date.parse(left.endsAt) - Date.parse(right.endsAt))
  }, [parts?.timers, enabled, device])

  const signature = visible.map((timer) => timer.id).join('|')

  useEffect(() => {
    if (!visible.length) return
    setNow(Date.now())
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [signature, visible.length])

  if (!visible.length) return null

  return (
    <section className="timer-list" aria-label="电脑端正在计时" aria-live="polite">
      {visible.map((timer) => {
        const remaining = screenTimeRemainingMs(timer, now)
        const ended = remaining <= 0
        const owner = timer.childId
          ? (parts?.meta.children.find((child) => child.id === timer.childId)?.name ?? '宝贝')
          : '家庭计时'
        return (
          <div key={timer.id} className={`timer-row${ended ? ' is-ended' : ''}`}>
            <span className="timer-emoji" aria-hidden="true">
              {ended ? '⏰' : (timer.emoji || '⏱️')}
            </span>
            <div className="timer-copy">
              <strong>{timer.title}</strong>
              <small>
                {owner} · 共 {timer.minutes} 分钟
              </small>
            </div>
            <span className="timer-clock">
              {ended ? '时间到啦' : formatScreenTimeRemaining(remaining)}
            </span>
          </div>
        )
      })}
    </section>
  )
}
