import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { deviceEmoji } from '../lib/constants'
import {
  formatRemaining,
  isSessionEnded,
  sessionProgress,
  sessionRemainingMs,
  visibleSessions
} from '../lib/screenTimer'

/** 全局倒计时浮条：进行中的屏幕时间与刚结束的提醒，任何页面都能看到 */
export default function ScreenTimerBar() {
  const { data, actions } = useApp()
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const sessions = visibleSessions(data, now)
  if (sessions.length === 0) return null

  return (
    <div className="screen-timer-dock" role="status" aria-live="polite">
      {sessions.map((session) => {
        const running = session.status === 'running' && !isSessionEnded(session, now)
        const remaining = sessionRemainingMs(session, now)
        const childName = data?.children.find((child) => child.id === session.childId)?.name ?? ''
        const endedText =
          session.tvOff === 'ok'
            ? '时间到，电视已经自动关闭'
            : session.tvOff === 'failed'
              ? `时间到，自动关电视失败${session.tvOffError ? `：${session.tvOffError}` : ''}`
              : '时间到，请关掉屏幕让眼睛休息一下'
        return (
          <div key={session.id} className={`screen-timer-card ${running ? '' : 'ended'}`}>
            <span className="screen-timer-emoji">{deviceEmoji(session.device)}</span>
            <div className="screen-timer-body">
              <div className="screen-timer-title">
                <strong>
                  {childName ? `${childName} · ` : ''}
                  {session.device}
                </strong>
                <span className="screen-timer-time">
                  {running ? formatRemaining(remaining) : '时间到'}
                </span>
              </div>
              <div className="screen-timer-track">
                <i style={{ width: `${running ? sessionProgress(session, now) : 100}%` }} />
              </div>
              <p className="screen-timer-hint">
                {running ? `共 ${session.minutes} 分钟，到点会提醒` : endedText}
              </p>
            </div>
            {running ? (
              <button
                type="button"
                className="btn-ghost screen-timer-btn"
                onClick={() => actions.stopScreenTimer(session.id)}
              >
                结束
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary screen-timer-btn"
                onClick={() => actions.ackScreenSession(session.id)}
              >
                知道啦
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
