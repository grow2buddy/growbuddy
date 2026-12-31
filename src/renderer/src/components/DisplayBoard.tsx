import { useEffect, useMemo, useRef, useState } from 'react'
import { useApp } from '../store'
import { currentStreak, getBadgeProgress } from '../lib/badges'
import { activityAppliesToChild } from '@shared/activityScope'
import { civilCount, habitObservationDay, habitSettings } from '@shared/habits'
import { clockText } from '../lib/display'
import { formatFullCN, dateKey, startOfWeek, todayKey, weekDates, weekdayCN } from '../lib/date'
import { activeGoals, goalPercent } from '../lib/goals'
import { surfaceQuote, quoteSourceLine } from '@shared/quotes'
import { buildChildProfile } from '@shared/profile'
import ChildAvatar from './ChildAvatar'

export default function DisplayBoard({ onExit }: { onExit: () => void }) {
  const { data, activeChild } = useApp()
  const [now, setNow] = useState(new Date())
  const [holding, setHolding] = useState(false)
  const [hint, setHint] = useState(false)
  const holdTimer = useRef<number | null>(null)
  const hintTimer = useRef<number | null>(null)
  const [boardChildId, setBoardChildId] = useState<string | null>(null)
  const [fadeOut, setFadeOut] = useState(false)
  const [pausedHint, setPausedHint] = useState(false)
  const switchTimer = useRef<number | null>(null)
  const pausedHintTimer = useRef<number | null>(null)
  /** 手动切换后暂停轮播的时间点 */
  const pausedUntil = useRef(0)

  const kids = data?.children ?? []
  const currentId = boardChildId ?? activeChild?.id ?? kids[0]?.id ?? null
  const currentIndex = Math.max(0, kids.findIndex((child) => child.id === currentId))

  const goTo = (targetIndex: number, manual: boolean) => {
    if (kids.length < 2) return
    const nextIndex = (targetIndex + kids.length) % kids.length
    const nextId = kids[nextIndex]?.id
    if (!nextId || nextId === currentId) return
    if (manual) {
      // 手动切换后暂停自动轮播 60 秒，并给一句轻提示
      pausedUntil.current = Date.now() + 60_000
      setPausedHint(true)
      if (pausedHintTimer.current) window.clearTimeout(pausedHintTimer.current)
      pausedHintTimer.current = window.setTimeout(() => setPausedHint(false), 2600)
    }
    setFadeOut(true)
    if (switchTimer.current) window.clearTimeout(switchTimer.current)
    switchTimer.current = window.setTimeout(() => {
      setBoardChildId(nextId)
      setFadeOut(false)
    }, 200)
  }

  const goToRef = useRef(goTo)
  goToRef.current = goTo
  const indexRef = useRef(currentIndex)
  indexRef.current = currentIndex

  // 自动轮播：按孩子列表顺序循环，0 表示关闭
  useEffect(() => {
    const seconds = data?.settings.display.carouselSeconds ?? 20
    const count = data?.children.length ?? 0
    if (count < 2 || seconds <= 0) return
    const timer = window.setInterval(() => {
      if (Date.now() < pausedUntil.current) return
      goToRef.current(indexRef.current + 1, false)
    }, seconds * 1000)
    return () => window.clearInterval(timer)
  }, [data?.settings.display.carouselSeconds, data?.children.length])

  // 键盘左右方向键切换孩子，不影响长按退出逻辑
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return
      event.preventDefault()
      goToRef.current(indexRef.current + (event.key === 'ArrowRight' ? 1 : -1), true)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(
    () => () => {
      if (switchTimer.current) window.clearTimeout(switchTimer.current)
      if (pausedHintTimer.current) window.clearTimeout(pausedHintTimer.current)
    },
    []
  )

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const stars = useMemo(
    () =>
      Array.from({ length: 46 }, (_, index) => ({
        id: index,
        left: Math.random() * 100,
        top: Math.random() * 62,
        size: 2 + Math.random() * 4,
        delay: Math.random() * 4
      })),
    []
  )

  if (!data || !activeChild) return null

  const boardChild = data.children.find((child) => child.id === currentId) ?? activeChild
  const today = todayKey()
  const activities = data.activities.filter(
    (a) => !a.archived && activityAppliesToChild(a, boardChild.id)
  )
  const todays = data.checkins.filter((c) => c.childId === boardChild.id && c.date === today)
  const doneIds = new Set(todays.map((c) => c.activityId))
  const done = activities.filter((a) => doneIds.has(a.id)).length
  const total = activities.length
  const percent = total === 0 ? 0 : Math.round((done / total) * 100)
  const streak = currentStreak(data, boardChild.id)
  const states = getBadgeProgress(data, boardChild.id)
  const earnedBadges = states.filter((s) => s.earned)
  const nextBadge = states.filter((s) => !s.earned).sort((a, b) => b.percent - a.percent)[0]

  const days = weekDates(startOfWeek(today))
  const weekLabel = ['一', '二', '三', '四', '五', '六', '日']
  const awardToday = data.awards.filter((a) => a.childId === boardChild.id && a.date === today)
  const boardGoals = activeGoals(data, boardChild.id).slice(0, 2)
  const goalDoneToday = (data.goals ?? []).filter(
    (goal) =>
      goal.childId === boardChild.id &&
      goal.status === 'done' &&
      goal.completedAt &&
      dateKey(new Date(goal.completedAt)) === today
  )
  const multiChild = data.children.length > 1
  const boardQuote = surfaceQuote(boardChild.id, today, 'board')
  const fadeStyle = { opacity: fadeOut ? 0 : 1, transition: 'opacity 200ms ease' }
  // 大屏也提醒：还有几件要收拾、今天看见了几次好行为（不给分数，只给方向）
  const habitOn = habitSettings(data).enabled
  const habitPending = habitOn
    ? (data.habitObservations ?? [])
        .filter(
          (item) =>
            item.childId === boardChild.id &&
            item.status === 'pending_repair' &&
            item.repairDeadline > new Date().toISOString()
        )
        .sort((a, b) => a.repairDeadline.localeCompare(b.repairDeadline))
    : []
  const habitCivilToday = habitOn
    ? (data.habitObservations ?? []).filter(
        (item) =>
          item.childId === boardChild.id &&
          item.kind === 'civil' &&
          habitObservationDay(item) === today
      ).length
    : 0
  const habitCivilTotal = habitOn ? civilCount(data, boardChild.id) : 0

  const boardProfile = buildChildProfile(data, boardChild.id, today)
  const profileLevel =
    boardProfile.stability.level === 'stable'
      ? { label: '状态稳定', tone: 'good' }
      : boardProfile.stability.level === 'okay'
        ? { label: '节奏尚可', tone: 'ok' }
        : boardProfile.stability.level === 'shaky'
          ? { label: '需要坚持', tone: 'warn' }
          : { label: '积累中', tone: 'muted' }

  const cheer =
    total === 0
      ? '先请爸爸妈妈添加几个打卡项目吧。'
      : done === 0
        ? '新的一天，从一件小事开始。'
        : done >= total
          ? '今天的成长清单全部完成，太厉害啦！'
          : `已经完成 ${done} 项，还有 ${total - done} 项，慢慢来。`

  const finish = () => {
    if (hintTimer.current) window.clearTimeout(hintTimer.current)
    setHint(false)
    onExit()
  }

  const startHold = () => {
    setHolding(true)
    if (holdTimer.current) window.clearTimeout(holdTimer.current)
    holdTimer.current = window.setTimeout(() => {
      setHolding(false)
      finish()
    }, data.settings.display.exitHoldSeconds * 1000)
  }

  const cancelHold = () => {
    setHolding(false)
    if (holdTimer.current) {
      window.clearTimeout(holdTimer.current)
      holdTimer.current = null
    }
  }

  const showHint = () => {
    setHint(true)
    if (hintTimer.current) window.clearTimeout(hintTimer.current)
    hintTimer.current = window.setTimeout(() => setHint(false), 4000)
  }

  return (
    <div className="board" onPointerDown={showHint} onKeyDown={showHint}>
      <div className="board-stars" aria-hidden="true">
        {stars.map((star) => (
          <span
            key={star.id}
            style={{
              left: `${star.left}%`,
              top: `${star.top}%`,
              width: `${star.size}px`,
              height: `${star.size}px`,
              animationDelay: `${star.delay}s`
            }}
          />
        ))}
      </div>

      <header className="board-top">
        <div className="board-top-left">
          <div className="board-brand">🌱 宝贝快长大</div>
          <div className="board-current" key={boardChild.id}>
            <ChildAvatar child={boardChild} className="board-current-avatar" />
            <span>{boardChild.name}</span>
            {multiChild && <em>{currentIndex + 1}/{data.children.length}</em>}
          </div>
        </div>
        <div className="board-clock">
          <strong>{clockText(now)}</strong>
          <span>
            {formatFullCN(today)} · {weekdayCN(today)}
          </span>
        </div>
      </header>

      <main className="board-main" style={fadeStyle}>
        <section className="board-greet">
          <ChildAvatar child={boardChild} className="board-avatar" />
          <h1>
            {boardChild.name}，今天也在一点点长大
          </h1>
          <p className="board-cheer">{cheer}</p>

          <blockquote className="board-quote">
            <p className="board-quote-text">{boardQuote.text}</p>
            <cite className="board-quote-source">— {quoteSourceLine(boardQuote)}</cite>
          </blockquote>

          <div className="board-stats">
            <div className="board-stat">
              <strong>{streak}</strong>
              <span>连续打卡天数</span>
            </div>
            <div className="board-stat highlight">
              <strong>{percent}%</strong>
              <span>今日完成度</span>
            </div>
            <div className="board-stat">
              <strong>{earnedBadges.length}</strong>
              <span>收集的勋章</span>
            </div>
          </div>

          <div className="board-profile">
            <div className="board-profile-line">
              <span className={`board-profile-level tone-${profileLevel.tone}`}>
                {profileLevel.label}
              </span>
              <span className="board-profile-summary">{boardProfile.recent.summary}</span>
            </div>
            {(boardProfile.weaknesses.length > 0 || boardProfile.interests.length > 0) && (
              <div className="board-profile-tags">
                {boardProfile.weaknesses.slice(0, 2).map((w) => (
                  <span className="board-profile-tag weak" key={w.label}>
                    {w.label}
                  </span>
                ))}
                {boardProfile.interests.slice(0, 3).map((i) => (
                  <span className="board-profile-tag" key={`${i.source}-${i.label}`}>
                    {i.emoji} {i.label}
                  </span>
                ))}
              </div>
            )}
          </div>

          {(habitPending.length > 0 || habitOn) && (
            <div className="board-habits">
              {habitPending.length > 0 ? (
                <>
                  <span>🧺 还有 {habitPending.length} 件要收拾</span>
                  <div>
                    {habitPending.slice(0, 3).map((item) => (
                      <b key={item.id}>
                        {item.title}
                        {item.location ? ` · ${item.location}` : ''}
                      </b>
                    ))}
                  </div>
                </>
              ) : (
                <span>🧺 没有待收拾的，家里很整齐</span>
              )}
              {habitCivilTotal > 0 && (
                <em>
                  ✨ 今天看见 {habitCivilToday} 次好行为 · 累计 {habitCivilTotal} 次
                </em>
              )}
            </div>
          )}

          {boardGoals.length > 0 && (
            <div className="board-goals">
              {boardGoals.map((goal) => (
                <div key={goal.id} className="board-goal">
                  <span className="board-goal-name">🎯 {goal.name}</span>
                  <div className="board-goal-bar">
                    <i style={{ width: `${goalPercent(goal)}%` }} />
                  </div>
                  <em>
                    {goal.progress}/{goal.target} {goal.unit}
                  </em>
                </div>
              ))}
            </div>
          )}

          {goalDoneToday.length > 0 && (
            <div className="board-goal-done">
              <span>🎯 今天达成</span>
              <div>
                {goalDoneToday.map((goal) => (
                  <b key={goal.id}>{goal.name}</b>
                ))}
              </div>
            </div>
          )}

          {awardToday.length > 0 && (
            <div className="board-new">
              <span>🎉 今天新获得的勋章</span>
              <div>
                {awardToday.map((award) => {
                  const rule = data.rules.find((r) => r.id === award.ruleId)
                  return (
                    <b
                      key={award.id}
                      className={rule ? `board-new-badge tier-${rule.tier}` : 'board-new-badge'}
                    >
                      {rule ? `${rule.emoji} ${rule.name}` : `📜 史诗关卡 +${award.medals ?? 1}`}
                    </b>
                  )
                })}
              </div>
            </div>
          )}
        </section>

        <section className="board-plan">
          <div className="board-plan-head">
            <h2>今天的成长清单</h2>
            <span>
              {done}/{total}
            </span>
          </div>
          <div className="board-plan-bar">
            <i style={{ width: `${percent}%` }} />
          </div>

          {activities.length === 0 ? (
            <p className="board-empty">还没有打卡项目，请爸爸妈妈在家长中心添加。</p>
          ) : (
            <ul className="board-plan-list">
              {activities.map((activity) => {
                const isDone = doneIds.has(activity.id)
                return (
                  <li key={activity.id} className={isDone ? 'done' : ''}>
                    <span className="board-plan-emoji">{activity.emoji}</span>
                    <span className="board-plan-name">{activity.name}</span>
                    <span className="board-plan-status">{isDone ? '✓ 完成' : '等待中'}</span>
                  </li>
                )
              })}
            </ul>
          )}

          <div className="board-week">
            <span className="board-week-label">本周</span>
            <div className="board-week-days">
              {days.map((day, index) => {
                const touched = data.checkins.some(
                  (c) => c.childId === boardChild.id && c.date === day && !c.repair
                )
                return (
                  <span key={day} className={touched ? 'touched' : ''}>
                    <em>{weekLabel[index]}</em>
                    <i>{touched ? '✓' : ''}</i>
                  </span>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="board-foot" style={fadeStyle}>
        <div className="board-next">
          {nextBadge ? (
            <>
              <span className={`board-next-medal tier-${nextBadge.rule.tier}`}>{nextBadge.rule.emoji}</span>
              <div>
                <span className="board-next-label">下一枚勋章 · {nextBadge.rule.name}</span>
                <div className="board-next-bar">
                  <i style={{ width: `${nextBadge.percent}%` }} />
                </div>
                <span className="board-next-hint">{nextBadge.hint}</span>
              </div>
            </>
          ) : (
            <span className="board-next-label">🏆 所有勋章都已经收集齐啦！</span>
          )}
        </div>
        <div className="board-foot-side">
          {multiChild && (
            <div
              className="board-switch"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => event.stopPropagation()}
            >
              <button
                type="button"
                className="board-arrow"
                onClick={() => goTo(currentIndex - 1, true)}
                aria-label="上一个孩子"
              >
                ‹
              </button>
              <div className="board-dots">
                {data.children.map((child, index) => (
                  <button
                    key={child.id}
                    type="button"
                    className={`board-dot ${index === currentIndex ? 'active' : ''}`}
                    onClick={() => goTo(index, true)}
                    aria-label={`查看${child.name}`}
                    title={child.name}
                  />
                ))}
              </div>
              <button
                type="button"
                className="board-arrow"
                onClick={() => goTo(currentIndex + 1, true)}
                aria-label="下一个孩子"
              >
                ›
              </button>
              <span className={`board-switch-hint ${pausedHint ? 'visible' : ''}`}>已切换，稍后继续轮播</span>
            </div>
          )}
          <p className="board-foot-note">每一份坚持，都值得被看见。</p>
        </div>
      </footer>

      <div className={`board-hint ${hint ? 'visible' : ''}`}>这是成长看板 · 长按右下角按钮可退出</div>

      <button
        type="button"
        className={`board-exit ${holding ? 'holding' : ''}`}
        onPointerDown={(event) => {
          event.stopPropagation()
          startHold()
        }}
        onPointerUp={cancelHold}
        onPointerLeave={cancelHold}
        onPointerCancel={cancelHold}
        onContextMenu={(event) => event.preventDefault()}
        onClick={(event) => event.preventDefault()}
        aria-label="长按退出成长看板"
        style={{ ['--hold' as string]: `${data.settings.display.exitHoldSeconds}s` }}
      >
        <span className="board-exit-lock">🔒</span>
        <span className="board-exit-text">
          {holding ? '继续按住…' : `长按 ${data.settings.display.exitHoldSeconds} 秒退出`}
        </span>
        <span className="board-exit-progress" />
      </button>
    </div>
  )
}
