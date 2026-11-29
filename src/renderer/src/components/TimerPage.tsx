import { useEffect, useState } from 'react'
import type { TimerPreset } from '@shared/types'
import { useApp } from '../store'
import { TIMER_EMOJIS } from '../lib/constants'
import { formatRemaining, isTimerEnded, timerProgress, timerRemainingMs } from '../lib/timer'

export default function TimerPage() {
  const { data, activeChild, actions } = useApp()
  const [now, setNow] = useState(Date.now())
  const [title, setTitle] = useState('')
  const [emoji, setEmoji] = useState(TIMER_EMOJIS[0])
  const [minutes, setMinutes] = useState('')

  useEffect(() => {
    const handle = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(handle)
  }, [])

  if (!activeChild) return null

  const presets = data?.timerPresets ?? []

  const running = (data?.timers ?? [])
    .filter((timer) => timer.childId === activeChild.id && timer.status === 'running')
    .sort((a, b) => Date.parse(a.endsAt) - Date.parse(b.endsAt))

  const startPreset = (preset: TimerPreset) => {
    actions.addTimer({
      title: preset.title,
      emoji: preset.emoji,
      minutes: preset.minutes,
      action: preset.action,
      createdBy: 'child',
      source: 'manual'
    })
  }

  const start = () => {
    const normalized = Math.round(Number(minutes) || 0)
    if (!title.trim()) {
      actions.showToast('请填写计时器名称')
      return
    }
    if (normalized <= 0) {
      actions.showToast('计时时长需要大于 0 分钟')
      return
    }
    const ok = actions.addTimer({
      title,
      emoji,
      minutes: normalized,
      createdBy: 'child',
      source: 'manual'
    })
    if (ok) {
      setTitle('')
      setMinutes('')
      setEmoji(TIMER_EMOJIS[0])
    }
  }

  return (
    <div className="timer-page">
      {presets.length > 0 && (
        <section className="section timer-presets">
          <div className="section-head">
            <div>
              <h3>常用场景</h3>
              <p>点一下就开始，不用填信息</p>
            </div>
          </div>

          <div className="timer-preset-grid">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="timer-preset-card"
                onClick={() => startPreset(preset)}
              >
                <span className="timer-preset-emoji">{preset.emoji}</span>
                <span className="timer-preset-name">{preset.title}</span>
                <span className="timer-preset-minutes">
                  {preset.minutes} 分钟
                  {preset.action === 'turnOffTv' ? ' · 到点关电视' : ''}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="section timer-create">
        <div className="section-head">
          <div>
            <h3>自己设一个</h3>
            <p>时间到会响铃提醒，也会让音箱告诉你</p>
          </div>
        </div>

        <div className="card timer-create-card">
          <div className="timer-emoji-row" aria-label="选择图标">
            {TIMER_EMOJIS.map((item) => (
              <button
                key={item}
                type="button"
                className={`timer-emoji-chip ${emoji === item ? 'active' : ''}`}
                onClick={() => setEmoji(item)}
                aria-pressed={emoji === item}
              >
                {item}
              </button>
            ))}
          </div>

          <div className="timer-input-row">
            <label>
              计时名称
              <input
                type="text"
                maxLength={20}
                value={title}
                placeholder="例如：阅读时间 / 刷牙 / 练琴"
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <label>
              时长（分钟）
              <input
                type="number"
                min={1}
                max={240}
                value={minutes}
                placeholder="1–240"
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
          </div>

          <button type="button" className="btn-primary timer-create-btn" onClick={start}>
            开始计时
          </button>
        </div>
      </section>

      <section className="section timer-active">
        <div className="section-head">
          <div>
            <h3>正在计时</h3>
            <p>同一时间可以开多个计时，互不影响</p>
          </div>
        </div>

        {running.length === 0 ? (
          <div className="empty-card timer-empty">
            <strong>现在没有正在计时</strong>
            <p>点上面的常用场景，或用下面的小表单开一个计时器吧。</p>
          </div>
        ) : (
          <div className="active-timer-row">
            {running.map((timer) => {
              const remaining = timerRemainingMs(timer, now)
              const over = isTimerEnded(timer, now)
              return (
                <div key={timer.id} className="active-timer-card">
                  <span className="active-timer-emoji">{timer.emoji}</span>
                  <div className="active-timer-main">
                    <div className="active-timer-head">
                      <strong>{timer.title}</strong>
                      <span className="active-timer-count">
                        {over ? '时间到' : formatRemaining(remaining)}
                      </span>
                    </div>
                    <div className="timer-track">
                      <i style={{ width: `${timerProgress(timer, now)}%` }} />
                    </div>
                    <p>共 {timer.minutes} 分钟，到点会提醒</p>
                  </div>
                  <button
                    type="button"
                    className="btn-ghost timer-btn"
                    onClick={() => actions.stopTimer(timer.id)}
                  >
                    结束
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
