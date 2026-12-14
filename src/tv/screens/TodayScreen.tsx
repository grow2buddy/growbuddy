import type { CSSProperties } from 'react'
import type { TvBoardChild, TvBoardFamily, TvBoardHighlight, TvBoardTimer, TvTrendDay } from '@shared/tv'
import { todayKey } from '@shared/date'
import { quoteSourceLine, surfaceQuote } from '@shared/quotes'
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

function Bars({ trend }: { trend: TvTrendDay[] }) {
  const max = Math.max(1, ...trend.map((day) => day.count))
  return (
    <div className="tb-bars">
      {trend.map((day) => (
        <div className={`tb-bar-col${day.isToday ? ' is-today' : ''}`} key={day.date}>
          <b>{day.count}</b>
          <div className="tb-bar-track">
            <i style={{ height: `${Math.max(8, (day.count / max) * 100)}%` }} />
          </div>
          <span>{day.label}</span>
        </div>
      ))}
    </div>
  )
}

function Rail({
  family,
  highlights,
  childrenCount
}: {
  family: TvBoardFamily
  highlights: TvBoardHighlight[]
  childrenCount: number
}) {
  const left = Math.max(0, family.total - family.done)
  const todayTotal = family.trend.reduce((sum, day) => sum + day.count, 0)

  return (
    <aside className="tb-rail">
      <section className="tb-card tb-family">
        <div className="tb-card-head">
          <span>全家今日</span>
          <em>{childrenCount} 位宝贝</em>
        </div>
        <div className="tb-family-score">
          <strong>
            {family.percent}
            <i>%</i>
          </strong>
          <div className="tb-family-side">
            <span>
              {family.done}/{family.total} 项已完成 ·
            </span>
            <em className={left === 0 && family.total > 0 ? 'is-done' : ''}>
              {family.total === 0
                ? '还没有打卡项目'
                : left === 0
                  ? '今天全部完成'
                  : `还剩 ${left} 项`}
            </em>
          </div>
        </div>
        <div className="tb-bar">
          <i style={{ width: `${family.percent}%` }} />
        </div>
        <div className="tb-kpis">
          <div>
            <b>{family.weekCheckins}</b>
            <span>本周打卡</span>
          </div>
          <div>
            <b>{family.badgesToday}</b>
            <span>今日勋章</span>
          </div>
          <div>
            <b>{family.longestStreak}</b>
            <span>最长连续</span>
          </div>
          <div>
            <b>{family.workCount}</b>
            <span>作品总数</span>
          </div>
        </div>
        {family.topChildName ? (
          <div className="tb-star">
            <span className="tb-star-avatar">{family.topChildAvatar || '🌟'}</span>
            <span className="tb-star-copy">
              <em>本周之星</em>
              <b>{family.topChildName}</b>
            </span>
            <span className="tb-star-value">
              <b>{family.topChildCount}</b> 次
            </span>
          </div>
        ) : null}
      </section>

      <section className="tb-card tb-trend">
        <div className="tb-card-head">
          <span>近 7 天打卡</span>
          <em>
            共 {todayTotal} 次 · 今天 {family.todayCheckins} 次
          </em>
        </div>
        <Bars trend={family.trend} />
      </section>

      <section className="tb-card tb-highlights">
        <div className="tb-card-head">
          <span>今日看点</span>
          <em>{family.allDoneChildren > 0 ? `${family.allDoneChildren} 位全勤` : '家里的小动静'}</em>
        </div>
        {highlights.length === 0 ? (
          <div className="tb-highlight-empty">刚刚的打卡、勋章和作品，会在这里滚动播放。</div>
        ) : (
          <div className="tb-highlight-list">
            {highlights.slice(0, 3).map((item) => (
              <div className="tb-highlight" key={`${item.at}-${item.title}`}>
                <span className="tb-highlight-emoji">{item.emoji}</span>
                <span className="tb-highlight-copy">
                  <b>{item.title}</b>
                  <em>{item.detail}</em>
                </span>
                <span className="tb-highlight-time">{item.timeLabel.replace(/^今天\s*/, '')}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  )
}

function ChildCard({ child, maxTasks }: { child: TvBoardChild; maxTasks: number }) {
  const accent = child.color || '#F97316'
  const style = {
    '--accent': accent,
    '--accent-soft': softColor(accent)
  } as CSSProperties
  const visibleTasks = child.items.slice(0, maxTasks)
  const hiddenCount = Math.max(0, child.items.length - visibleTasks.length)
  const allDone = child.total > 0 && child.done >= child.total
  const remain = Math.max(0, child.total - child.done)

  return (
    <article className={`tb-child${allDone ? ' is-all-done' : ''}`} style={style}>
      <header className="tb-child-head">
        <span className="tb-avatar">{child.avatar || '🙂'}</span>
        <div className="tb-child-id">
          <div className="tb-child-name">{child.name}</div>
          <div className="tb-child-tags">
            <span className="tb-stage">{child.stageLabel}</span>
            {child.streak > 0 ? <span className="tb-streak">🔥 连续 {child.streak} 天</span> : null}
          </div>
        </div>
        <div className="tb-child-state">
          <span>{allDone ? '今日全勤' : '今日完成'}</span>
          <b>
            {child.done}
            <i>/{child.total}</i>
          </b>
        </div>
      </header>

      <div className="tb-child-main">
        <div className="tb-ring">
          <ProgressRing percent={child.percent} done={child.done} total={child.total} />
          <div className="tb-ring-note">{remain === 0 ? '今天全部完成' : `还剩 ${remain} 项`}</div>
        </div>
        <div className="tb-tasks">
          <div className="tb-task-head">
            <span>今天的成长清单</span>
            <em>
              {child.done} 项完成 · {remain} 项待办
            </em>
          </div>
          {visibleTasks.length === 0 ? (
            <div className="tb-task">
              <span className="tb-task-emoji">🌱</span>
              <span className="tb-task-name">还没有打卡任务</span>
            </div>
          ) : (
            visibleTasks.map((item) => (
              <div
                className={`tb-task${item.done ? ' is-done' : ''}`}
                key={`${item.name}-${item.emoji}`}
              >
                <span className="tb-task-emoji">{item.emoji}</span>
                <span className="tb-task-name">{item.name}</span>
                <span className="tb-task-check">{item.done ? '✓' : ''}</span>
              </div>
            ))
          )}
          {hiddenCount > 0 ? <div className="tb-more">还有 {hiddenCount} 项任务</div> : null}
        </div>
      </div>

      {child.tidy?.length ? (
        <div className="tb-tidy">
          <span className="tb-tidy-label">🧺 待收拾 {child.tidy.length} 件</span>
          <div className="tb-tidy-chips">
            {child.tidy.slice(0, 3).map((item) => (
              <span className="tb-tidy-chip" key={item.title}>
                <b>{item.emoji}</b>
                {item.title}
                {item.deadlineLabel ? <em>{item.deadlineLabel}</em> : null}
              </span>
            ))}
            {child.tidy.length > 3 ? (
              <span className="tb-tidy-chip tb-tidy-more">+{child.tidy.length - 3}</span>
            ) : null}
          </div>
        </div>
      ) : null}

      <footer className="tb-child-foot">
        <span className="tb-chip">
          本周 <b>{child.weekCount}</b> 次
        </span>
        <span className="tb-chip">
          连续 <b>{child.streak}</b> 天
        </span>
        <span className="tb-chip">
          勋章 <b>{child.badgeBalance ?? child.awards.length}</b> 枚
        </span>
      </footer>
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
  const extraChildren = Math.max(0, data.totalChildren - data.children.length)
  // 电视大屏的今日一句，与投屏画面同一份顺序（family）
  const quote = surfaceQuote('family', todayKey(), 'tv')
  const childCount = data.children.length
  const maxTasks = childCount >= 3 ? 9 : childCount === 2 ? 10 : 12

  return (
    <div className="screen tb-screen">
      <header className="tb-head">
        <div>
          <span className="tb-kicker">家庭频道 · 今日现场</span>
          <h1 className="tb-title">{greeting()}，今天也在长大</h1>
          <div className="tb-sub">
            {data.dateLabel} · {data.weekdayLabel}
            {extraChildren > 0 ? ` · 另有 ${extraChildren} 位宝贝` : ''}
          </div>
        </div>
        {data.family.total > 0 ? (
          <div className="tb-glance">
            <span>
              <b>{data.family.weekCheckins}</b> 次本周打卡
            </span>
            <span>
              <b>{data.family.workCount}</b> 件作品
            </span>
            <span>
              <b>{data.family.recordingCount}</b> 段录屏
            </span>
          </div>
        ) : null}
      </header>

      {error ? <div className="tb-sub">{error}</div> : null}

      {childCount === 0 ? (
        <div className="empty-state">
          <div className="empty-emoji">🌤️</div>
          <div className="empty-title">还没有孩子档案</div>
          <div className="empty-text">在电脑上添加孩子和打卡任务后，这里会自动出现今日看板。</div>
        </div>
      ) : (
        <div className="tb-body" data-count={childCount}>
          <Rail family={data.family} highlights={data.highlights} childrenCount={childCount} />
          <div className="tb-grid">
            {data.children.map((child, index) => (
              <ChildCard child={child} maxTasks={maxTasks} key={child.id ?? `${child.name}-${index}`} />
            ))}
          </div>
        </div>
      )}

      <footer className="tb-quote" aria-label="今日一句">
        <span className="tb-quote-mark" aria-hidden="true">
          “
        </span>
        <span className="tb-quote-text">{quote.text}</span>
        <span className="tb-quote-source">— {quoteSourceLine(quote)}</span>
      </footer>

      {timers.length > 0 ? (
        <div className="timer-bar">
          {timers.slice(0, 3).map((timer) => {
            const imminent = timer.endsAt && Date.parse(timer.endsAt) - tick < 60_000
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