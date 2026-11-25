import type { CSSProperties } from 'react'
import type { TvBoardChild, TvBoardTimer } from '@shared/tv'
import { fetchBoard } from '../api'
import { ProgressRing } from '../components/ProgressRing'
import { usePolling, useTick } from '../usePolling'

function softColor(color: string): string {
  return /^#[0-9a-f]{6}$/i.test(color) ? `${color}22` : '#FFF0E4'
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 13) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

function remainingLabel(timer: TvBoardTimer, now: number): string {
  if (!timer.endsAt) return timer.endsAtLabel
  const endsAt = Date.parse(timer.endsAt)
  if (!Number.isFinite(endsAt)) return timer.endsAtLabel
  const total = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function ChildCard({ child }: { child: TvBoardChild }) {
  const accent = child.color || '#F97316'
  const style = {
    '--accent': accent,
    '--accent-soft': softColor(accent)
  } as CSSProperties
  const visibleTasks = child.items.slice(0, 6)
  const hiddenCount = Math.max(0, child.items.length - visibleTasks.length)

  return (
    <article className="child-card" style={style}>
      <div className="card-top">
        <div className="avatar-bubble">{child.avatar || '🙂'}</div>
        <div className="child-info">
          <div className="child-name">{child.name}</div>
          <div className="child-meta">
            <span className="stage-pill">{child.stageLabel}</span>
            {child.streak > 0 ? (
              <span className="streak-chip">🔥 连续 {child.streak} 天</span>
            ) : null}
          </div>
        </div>
      </div>
      <div className="card-body">
        <ProgressRing percent={child.percent} done={child.done} total={child.total} />
        <div className="task-list">
          {visibleTasks.length === 0 ? (
            <div className="task-item">还没有打卡任务</div>
          ) : (
            visibleTasks.map((item) => (
              <div
                key={`${item.name}-${item.emoji}`}
                className={`task-item${item.done ? ' is-done' : ''}`}
              >
                <span className="task-emoji">{item.emoji}</span>
                <span className="task-name">{item.name}</span>
                <span className="task-check">{item.done ? '✓' : '·'}</span>
              </div>
            ))
          )}
          {hiddenCount > 0 ? (
            <div className="extra-note">还有 {hiddenCount} 项任务</div>
          ) : null}
        </div>
      </div>
      <div className="card-foot">
        <div className="stat-line">
          <span>本周 {child.weekCount} 次</span>
          {child.lastCheckinLabel ? (
            <>
              <span className="stat-dot" />
              <span>最近 {child.lastCheckinLabel}</span>
            </>
          ) : (
            <>
              <span className="stat-dot" />
              <span>今天还没有打卡</span>
            </>
          )}
        </div>
        {child.awards.length > 0 ? (
          <div className="award-row">
            {child.awards.slice(0, 4).map((award, index) => (
              <span className="award-chip" key={`${award.name}-${index}`}>
                <span className="award-chip-emoji">{award.emoji}</span>
                {award.name}
              </span>
            ))}
            {child.awards.length > 4 ? (
              <span className="award-chip">+{child.awards.length - 4}</span>
            ) : null}
          </div>
        ) : null}
        {child.goals.map((goal) => {
          const percent = goal.target > 0 ? Math.min(100, (goal.progress / goal.target) * 100) : 0
          return (
            <div className="goal-row" key={goal.name}>
              <div className="goal-head">
                <span>{goal.name}</span>
                <span>
                  {goal.progress}/{goal.target}
                  {goal.unit}
                </span>
              </div>
              <div className="goal-bar">
                <div className="goal-fill" style={{ width: `${percent}%` }} />
              </div>
            </div>
          )
        })}
      </div>
    </article>
  )
}

export function TodayScreen() {
  const { data, error } = usePolling(fetchBoard, 10_000)
  const tick = useTick(Boolean(data && data.timers.length > 0))

  if (!data) {
    return (
      <div className="screen">
        <div className={error ? 'error-hint' : 'loading-hint'}>
          {error || '正在打开今天的打卡看板…'}
        </div>
      </div>
    )
  }

  const timers = data.timers.filter((timer) => {
    if (!timer.endsAt) return true
    const endsAt = Date.parse(timer.endsAt)
    return !Number.isFinite(endsAt) || endsAt > tick
  })

  return (
    <div className="screen">
      <div className="screen-head">
        <div>
          <div className="screen-title">{greeting()}，今天也在长大</div>
          <div className="screen-sub">
            {data.dateLabel} · {data.weekdayLabel}
            {data.totalChildren > data.children.length
              ? ` · 还有 ${data.totalChildren - data.children.length} 位孩子`
              : ''}
          </div>
        </div>
        {error ? <div className="screen-sub">{error}</div> : null}
      </div>
      {data.children.length === 0 ? (
        <div className="empty-state">
          <div className="empty-emoji">🌤️</div>
          <div className="empty-title">还没有孩子档案</div>
          <div className="empty-text">在电脑上添加孩子和打卡任务后，这里会自动出现今日看板。</div>
        </div>
      ) : (
        <div className="child-grid">
          {data.children.map((child, index) => (
            <ChildCard child={child} key={child.id ?? `${child.name}-${index}`} />
          ))}
        </div>
      )}
      {timers.length > 0 ? (
        <div className="timer-bar">
          {timers.map((timer) => {
            const imminent =
              timer.endsAt && Date.parse(timer.endsAt) - tick < 60_000
            return (
              <div className={`timer-chip${imminent ? ' is-imminent' : ''}`} key={timer.title + timer.childName}>
                <span className="timer-emoji">{timer.emoji}</span>
                <span className="timer-body">
                  <span className="timer-title">{timer.title}</span>
                  <span className="timer-meta">
                    {timer.childName ? `${timer.childName} · ` : ''}
                    {timer.minutes} 分钟
                  </span>
                </span>
                <span className="timer-time">{remainingLabel(timer, tick)}</span>
              </div>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
