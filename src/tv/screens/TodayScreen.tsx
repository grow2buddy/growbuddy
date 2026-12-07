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

function TrendBars({ trend, compact = false }: { trend: TvTrendDay[]; compact?: boolean }) {
  const max = Math.max(1, ...trend.map((day) => day.count))
  return (
    <div className={`trend-bars${compact ? ' is-compact' : ''}`}>
      {trend.map((day) => (
        <div className={`trend-col${day.isToday ? ' is-today' : ''}`} key={day.date}>
          {compact ? null : <span className="trend-count">{day.count}</span>}
          <div className="trend-track">
            <i style={{ height: `${Math.max(6, (day.count / max) * 100)}%` }} />
          </div>
          <span className="trend-label">{day.label}</span>
        </div>
      ))}
    </div>
  )
}

function FamilyRail({
  family,
  highlights,
  childrenCount
}: {
  family: TvBoardFamily
  highlights: TvBoardHighlight[]
  childrenCount: number
}) {
  const left = Math.max(0, family.total - family.done)
  return (
    <aside className="family-rail">
      <section className="rail-card family-summary">
        <div className="rail-card-head">
          <span>全家今日</span>
          <em>{childrenCount} 位宝贝</em>
        </div>
        <div className="family-score">
          <strong>
            {family.percent}
            <em>%</em>
          </strong>
          <div className="family-score-side">
            <b>
              {family.done}/{family.total}
            </b>
            <span>项已完成</span>
            <em className={left === 0 && family.total > 0 ? 'is-done' : ''}>
              {family.total === 0
                ? '还没有打卡项目'
                : left === 0
                  ? '今天全部完成'
                  : `还剩 ${left} 项`}
            </em>
          </div>
        </div>
        <div className="family-bar">
          <i style={{ width: `${family.percent}%` }} />
        </div>
        <div className="family-kpis">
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
          <div className="family-star">
            <span className="family-star-avatar">{family.topChildAvatar || '🌟'}</span>
            <span className="family-star-copy">
              <em>本周之星</em>
              <b>{family.topChildName}</b>
            </span>
            <span className="family-star-value">
              <b>{family.topChildCount}</b> 次
            </span>
          </div>
        ) : null}
      </section>

      <section className="rail-card family-trend">
        <div className="rail-card-head">
          <span>近 7 天打卡</span>
          <em>
            共 {family.trend.reduce((sum, day) => sum + day.count, 0)} 次 · 今天 {family.todayCheckins} 次
          </em>
        </div>
        <TrendBars trend={family.trend} />
      </section>

      <section className="rail-card family-highlights">
        <div className="rail-card-head">
          <span>今日看点</span>
          <em>{family.allDoneChildren > 0 ? `${family.allDoneChildren} 位全勤` : '家里的小动静'}</em>
        </div>
        {highlights.length === 0 ? (
          <div className="highlight-empty">刚刚的打卡、勋章和作品，会在这里滚动播放。</div>
        ) : (
          <div className="highlight-list">
            {highlights.map((item) => (
              <div className="highlight-row" key={`${item.at}-${item.title}`}>
                <span className="highlight-emoji">{item.emoji}</span>
                <span className="highlight-copy">
                  <b>{item.title}</b>
                  <em>{item.detail}</em>
                </span>
                <span className="highlight-time">{item.timeLabel.replace(/^今天\s*/, '')}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </aside>
  )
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
  const trend = child.trend ?? []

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
          <span>今日 {child.todayCount ?? 0} 次</span>
          {child.firstCheckinLabel ? (
            <>
              <span className="stat-dot" />
              <span>最早 {child.firstCheckinLabel}</span>
            </>
          ) : null}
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
          {child.badgeBalance != null ? (
            <>
              <span className="stat-dot" />
              <span>当前 {child.badgeBalance} 枚勋章</span>
            </>
          ) : null}
        </div>
        {trend.length > 0 ? (
          <div className="card-trend">
            <span className="card-trend-label">近 7 天</span>
            <TrendBars trend={trend} compact />
          </div>
        ) : null}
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
  const extraChildren = Math.max(0, data.totalChildren - data.children.length)
  // 电视大屏的今日一句，与投屏画面同一份顺序（family）
  const quote = surfaceQuote('family', todayKey(), 'tv')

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
        {data.family.total > 0 ? (
          <div className="today-glance">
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
      </div>
      {error ? <div className="screen-sub today-error">{error}</div> : null}
      {data.children.length === 0 ? (
        <div className="empty-state">
          <div className="empty-emoji">🌤️</div>
          <div className="empty-title">还没有孩子档案</div>
          <div className="empty-text">在电脑上添加孩子和打卡任务后，这里会自动出现今日看板。</div>
        </div>
      ) : (
        <div className="today-body" data-count={data.children.length}>
          <FamilyRail
            family={data.family}
            highlights={data.highlights}
            childrenCount={data.children.length}
          />
          <div className="child-grid">
            {data.children.map((child, index) => (
              <ChildCard child={child} key={child.id ?? `${child.name}-${index}`} />
            ))}
          </div>
        </div>
      )}
      <div className="today-quote" aria-label="今日一句">
        <span className="today-quote-mark" aria-hidden="true">
          “
        </span>
        <span className="today-quote-text">{quote.text}</span>
        <span className="today-quote-source">— {quoteSourceLine(quote)}</span>
      </div>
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
