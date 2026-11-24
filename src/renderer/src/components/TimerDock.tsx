import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { formatRemaining, isTimerEnded, timerProgress, timerRemainingMs, visibleTimers } from '../lib/timer'

/** 全局倒计时浮条：进行中的计时与刚结束的提醒，任何页面都能看到 */
export default function TimerDock() {
  const { data, actions, gameOpen } = useApp()
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(handle)
  }, [])

  const timers = visibleTimers(data, now)
  // 内置游戏全屏层打开时，游戏内已有自己的倒计时与操作入口，隐藏全局浮条避免遮挡
  if (gameOpen || timers.length === 0) return null

  return (
    <div className="timer-dock" role="status" aria-live="polite">
      {timers.map((timer) => {
        const running = timer.status === 'running' && !isTimerEnded(timer, now)
        const remaining = timerRemainingMs(timer, now)
        const childName = data?.children.find((child) => child.id === timer.childId)?.name ?? ''
        const endedText =
          timer.actionResult === 'ok'
            ? '时间到，电视已经自动关闭'
            : timer.actionResult === 'failed'
              ? `时间到，自动关电视失败${timer.actionError ? `：${timer.actionError}` : ''}`
              : timer.device
                ? `时间到，请关掉${timer.device}让眼睛休息一下`
                : '时间到，请休息一下'
        return (
          <div key={timer.id} className={`timer-card ${running ? '' : 'ended'}`}>
            <span className="timer-emoji">{timer.emoji}</span>
            <div className="timer-body">
              <div className="timer-title">
                <strong>
                  {childName ? `${childName} · ` : ''}
                  {timer.title}
                </strong>
                <span className="timer-time">
                  {running ? formatRemaining(remaining) : '时间到'}
                </span>
              </div>
              <div className="timer-track">
                <i style={{ width: `${running ? timerProgress(timer, now) : 100}%` }} />
              </div>
              <p className="timer-hint">
                {running ? `共 ${timer.minutes} 分钟，到点会提醒` : endedText}
              </p>
            </div>
            {running ? (
              <button
                type="button"
                className="btn-ghost timer-btn"
                onClick={() => actions.stopTimer(timer.id)}
              >
                结束
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary timer-btn"
                onClick={() => actions.ackTimer(timer.id)}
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
