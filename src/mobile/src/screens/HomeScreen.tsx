import { useEffect, useMemo, useRef, useState } from 'react'
import ActivityCard from '../components/ActivityCard'
import Celebration from '../components/Celebration'
import ChildSwitch from '../components/ChildSwitch'
import ConnectionBadge from '../components/ConnectionBadge'
import EmptyState from '../components/EmptyState'
import ProgressRing from '../components/ProgressRing'
import ScreenTimeBanner from '../components/ScreenTimeBanner'
import DesktopTimers from '../components/DesktopTimers'
import { useMobileStore, syncEngine } from '../lib/store'
import { celebrateFeedback, tapFeedback } from '../lib/native'
import { dayLabel, formatMoney, formatTime, todayKey } from '../lib/format'
import { activityRequiredToday, orderActivities } from '../lib/activityOrder'
import { inkIconFor } from '../lib/ink-icon'
import { activityAppliesToChild } from '@shared/activityScope'
import { medalBalanceOf } from '@shared/habits'

interface Props {
  onOpenWorks: (activityId: string) => void
  onOpenFeed: () => void
  onOpenPoem: () => void
}

function weekStartKey(): string {
  const date = new Date()
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  return todayKey(date)
}

function greeting(): string {
  const hour = new Date().getHours()
  if (hour < 6) return '夜深了'
  if (hour < 11) return '早上好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

export default function HomeScreen({ onOpenWorks, onOpenFeed, onOpenPoem }: Props) {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [celebrating, setCelebrating] = useState(false)
  const prevDone = useRef<number | null>(null)

  const child = parts?.meta.children.find((item) => item.id === childId) ?? null
  const activities = useMemo(
    () =>
      (parts?.meta.activities ?? []).filter(
        (item) => !item.archived && activityAppliesToChild(item, childId)
      ),
    [parts, childId]
  )

  const today = todayKey()
  const weekStart = weekStartKey()
  const childCheckins = (parts?.checkins ?? []).filter((item) => item.childId === childId)
  // 补签记录只用于连续天数，不算当天真实打卡和周目标
  const realCheckins = childCheckins.filter((item) => !item.repair)

  const doneToday = new Set(
    realCheckins.filter((item) => item.date === today).map((item) => item.activityId)
  )
  const orderedActivities = orderActivities(activities, doneToday)
  const holidays = parts?.meta.settings.display?.holidays ?? []
  const weekCount = new Map<string, number>()
  for (const item of realCheckins) {
    if (item.date < weekStart) continue
    weekCount.set(item.activityId, (weekCount.get(item.activityId) ?? 0) + 1)
  }

  const total = activities.length
  const doneCount = activities.filter((item) => doneToday.has(item.id)).length
  const ratio = total ? doneCount / total : 0
  const weekTotal = realCheckins.filter((item) => item.date >= weekStart).length
  const streakDays = (() => {
    const dates = new Set(childCheckins.map((item) => item.date))
    const cursor = new Date()
    let days = 0
    while (dates.has(todayKey(cursor)) && days < 366) {
      days += 1
      cursor.setDate(cursor.getDate() - 1)
    }
    return days
  })()
  const medalBalance = childId
    ? medalBalanceOf(
        parts?.awards ?? [],
        parts?.medalAdjustments ?? [],
        parts?.redemptions ?? [],
        childId
      )
    : 0

  useEffect(() => {
    const previous = prevDone.current
    prevDone.current = doneCount
    if (previous === null) return
    if (total > 0 && doneCount === total && previous < total) {
      setCelebrating(true)
      celebrateFeedback()
      const timer = window.setTimeout(() => setCelebrating(false), 2600)
      return () => window.clearTimeout(timer)
    }
  }, [doneCount, total])

  const recent = useMemo(() => {
    if (!parts || !childId) return []
    const checkinItems = parts.checkins
      .filter((item) => item.childId === childId)
      .map((item) => {
        const emoji = item.repair
          ? '🩹'
          : parts.meta.activities.find((activity) => activity.id === item.activityId)?.emoji ?? '✅'
        const text = item.repair
          ? `补签 · 连续打卡${item.note ? ` · ${item.note}` : ''}`
          : `${parts.meta.activities.find((activity) => activity.id === item.activityId)?.name ?? '打卡'}${
              item.note ? ` · ${item.note}` : ''
            }`
        return {
          id: item.id,
          at: item.at,
          date: item.date,
          text,
          emoji,
          icon: inkIconFor({ emoji, name: text })
        }
      })
    const ledgerItems = parts.ledger.entries
      .filter((item) => item.childId === childId)
      .map((item) => {
        const emoji = item.direction === 'income' ? '💰' : '🧾'
        const text = `${item.note} ${item.direction === 'income' ? '+' : '-'}${formatMoney(item.amount)}`
        return {
          id: item.id,
          at: item.at,
          date: item.date,
          text,
          emoji,
          icon: inkIconFor({ emoji, name: text })
        }
      })
    return [...checkinItems, ...ledgerItems]
      .sort((left, right) => right.at.localeCompare(left.at))
      .slice(0, 4)
  }, [parts, childId])

  if (!parts || !child) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" hint="等电脑同步完成后就能看到孩子和打卡项目" />
      </div>
    )
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">{greeting()}</p>
          <h1 className="screen-title" data-seal={child.name}>
            {child.name}的小花园
          </h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={parts.meta.children}
        activeId={childId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      <ScreenTimeBanner />
      <DesktopTimers />

      <button type="button" className="poem-entry" onClick={onOpenPoem}>
        <span className="poem-entry-emoji" aria-hidden="true">
          📜
        </span>
        <span className="poem-entry-text">
          <strong>古诗背诵</strong>
          <small>脱稿背一遍，小芽自动打分</small>
        </span>
        <span className="poem-entry-go">去背 ▸</span>
      </button>

      <section className="today-card card">
        <ProgressRing value={ratio} size={116} stroke={11}>
          <strong className="today-ratio">
            {doneCount}
            <span>/{total}</span>
          </strong>
          <small>今日打卡</small>
        </ProgressRing>
        <div className="today-text">
          <span className="today-tag">今日小目标</span>
          <h2>{ratio >= 1 ? '今天全部完成啦！' : ratio > 0 ? '继续保持，快完成啦' : '从第一件小事开始吧'}</h2>
          <p>
            {total === 0
              ? '电脑上还没有打卡项目，请家长在家长中心添加。'
              : doneCount === total
                ? '给自己一个大大的拥抱，明天继续。'
                : `还有 ${total - doneCount} 项没完成，点一下卡片就能打卡。`}
          </p>
          <span className="today-medal-pill" aria-label="当前勋章余额">
            <span className="today-medal-emoji" aria-hidden="true">
              🏅
            </span>
            {medalBalance} 枚勋章
          </span>
        </div>
        <div className="today-side" aria-label="成长概览">
          <p>本周成长</p>
          <div className="today-side-row">
            <strong>{weekTotal}</strong>
            <span>次打卡</span>
          </div>
          <div className="today-side-row">
            <strong>{streakDays}</strong>
            <span>天连续</span>
          </div>
          <div className="today-side-row">
            <strong>{medalBalance}</strong>
            <span>枚勋章</span>
          </div>
          <small>每一次小坚持，都在这里留下痕迹</small>
        </div>
        <span className="today-deco" aria-hidden="true">
          🌿
        </span>
      </section>

      {activities.length > 0 ? (
        <section className="section">
          <div className="section-head">
            <h2>
              <span className="section-emoji" data-ink-icon="leaf" aria-hidden="true">
                🌿
              </span>
              今天要做的
            </h2>
            <span className="section-hint">点一下就算完成</span>
          </div>
          <div className="activity-grid">
            {orderedActivities.map((activity) => (
              <ActivityCard
                key={activity.id}
                activity={activity}
                done={doneToday.has(activity.id)}
                required={activityRequiredToday(activity, holidays, today)}
                weekCount={weekCount.get(activity.id) ?? 0}
                onClick={() => {
                  tapFeedback()
                  if (activity.type === 'work') {
                    onOpenWorks(activity.id)
                    return
                  }
                  void syncEngine.toggleCheckin(activity.id)
                }}
              />
            ))}
          </div>
        </section>
      ) : (
        <EmptyState emoji="🌼" title="还没有打卡项目" hint="请家长在电脑的家长中心添加" />
      )}

      <section className="section">
        <div className="section-head">
          <h2>
            <span className="section-emoji" data-ink-icon="spark" aria-hidden="true">
              ✨
            </span>
            最近动态
          </h2>
          <button type="button" className="link-btn" onClick={onOpenFeed}>
            全部
          </button>
        </div>
        {recent.length ? (
          <ul className="recent-list">
            {recent.map((item) => (
              <li key={item.id}>
                <span className="recent-emoji" data-ink-icon={item.icon} aria-hidden="true">
                  {item.emoji}
                </span>
                <div>
                  <strong>{item.text}</strong>
                  <small>
                    {dayLabel(item.date)} {formatTime(item.at)}
                  </small>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">今天还没有动态，打卡后会出现在这里。</p>
        )}
      </section>

      {state.error && <p className="banner warn">{state.error}</p>}

      <Celebration show={celebrating} />
    </div>
  )
}
