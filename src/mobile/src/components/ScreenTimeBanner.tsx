import { useEffect, useState } from 'react'
import {
  formatScreenTimeRemaining,
  screenTimeRemainingMs
} from '../lib/screenTime'
import { useScreenTimeTarget } from '../lib/useScreenTime'

/** 首页横幅：悬浮窗未授权或用户停留在小花园时也能看到剩余时间 */
export default function ScreenTimeBanner() {
  const { enabled, device, timer, childName } = useScreenTimeTarget()
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setDismissed(false)
    setNow(Date.now())
    if (!timer) return
    const tick = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(tick)
  }, [timer?.id])

  if (!enabled || !timer || dismissed) return null

  const remaining = screenTimeRemainingMs(timer, now)
  const ended = remaining <= 0
  const total = Math.max(1, timer.minutes * 60_000)
  const progress = Math.min(100, Math.max(0, ((total - remaining) / total) * 100))

  return (
    <section className={`screen-time-banner${ended ? ' is-ended' : ''}`}>
      <span className="screen-time-icon" aria-hidden="true">
        {ended ? '⏰' : '⏳'}
      </span>
      <div className="screen-time-copy">
        <strong>{ended ? '时间到啦' : `${childName} 的${device}时间`}</strong>
        <p>
          {ended
            ? '先休息一下眼睛吧，下次攒够勋章再玩。'
            : `剩余 ${formatScreenTimeRemaining(remaining)} · 共 ${timer.minutes} 分钟`}
        </p>
        {!ended && (
          <div className="screen-time-track" aria-hidden="true">
            <i style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      {ended && (
        <button
          type="button"
          className="screen-time-dismiss"
          onClick={() => setDismissed(true)}
        >
          知道啦
        </button>
      )}
    </section>
  )
}
