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
  const allDone = child.total > 0 && child.done >= child.total

  return (
    <article className={`child-card${allDone ? ' is-all-done' : ''}`} style={style}>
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
        <div className="card-top-state">
          <span>{allDone ? '今日全勤' : '今日完成'}</span>
          <strong>{child.done}/{child.total}</strong>
        </div>
      </div>
      <div className="card-body">
        <div className="ring-column">
          <ProgressRing percent={child.percent} done={child.done} total={child.total} />
          <div className="ring-stats">
            <div>
              <b>{child.weekCount}</b>
              <span>本周打卡</span>
            </div>
            <div>
              <b>{child.streak}</b>
              <span>连续天数</span>
            </div>
            <div>
              <b>{child.awards.length}</b>
              <span>今日勋章</span>
            </div>
          </div>
        </div>
        <div className="task-column">
          <div className="task-head">
            <span>今天的成长清单</span>
            <em>
              {child.done} 项完成 · {Math.max(0, child.total - child.done)} 项待完成
            </em>
          </div>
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
      </div>
      <div className="card-foot">
        <div className="stat-line">
          <span>本周 {child.weekCount} 次</span>
          {child.lastCheckinLabel ? (
            <>
              <span className="stat-dot" />
              <span>最近打卡 {child.lastCheckinLabel}</span>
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
  const familyDone = data.children.reduce((sum, child) => sum + child.done, 0)
  const familyTotal = data.children.reduce((sum, child) => sum + child.total, 0)
  const familyPercent = familyTotal > 0 ? Math.round((familyDone / familyTotal) * 100) : 0
  const familyAllDone = familyTotal > 0 && familyDone >= familyTotal
  const extraChildren = Math.max(0, data.totalChildren - data.children.length)

  return (
    <div className="screen today-screen">
      <div className="screen-head today-head">
        <div className="today-hero">
          <span className="screen-kicker">家庭频道 · 今日现场</span>
          <div className="screen-title">{greeting()}，今天也在长大</div>
          <div className="screen-sub">
            {data.dateLabel} · {data.weekdayLabel}
            {extraChildren > 0 ? ` · 另有 ${extraChildren} 位宝贝` : ''}
          </div>
        </div>
        {data.children.length > 0 ? (
          <div className="today-overview">
            <div className="today-overview-head">
              <span>全家完成度</span>
              <strong>
                {familyDone}
                <em>/{familyTotal}</em>
              </strong>
            </div>
            <div className="today-overview-bar">
              <i style={{ width: `${familyPercent}%` }} />
            </div>
            <div className="today-overview-foot">
              <span>{data.children.length} 位宝贝</span>
              <span>{timers.length > 0 ? `${timers.length} 个计时进行中` : '没有进行中的计时'}</span>
              <em className={familyAllDone ? 'is-done' : ''}>
                {familyAllDone ? '今天全部完成' : `还剩 ${familyTotal - familyDone} 项`}
              </em>
            </div>
          </div>
        ) : null}
      </div>
      {error ? <div className="screen-sub today-error">{error}</div> : null}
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
          <div className="timer-bar-head">
            <span className="timer-bar-pulse" />
            <div>
              <strong>正在计时</strong>
              <em>到点会提醒全家</em>
            </div>
          </div>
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
