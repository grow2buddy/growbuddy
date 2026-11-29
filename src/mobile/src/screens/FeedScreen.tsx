import { useMemo, useState } from 'react'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import EmptyState from '../components/EmptyState'
import { syncEngine, useMobileStore } from '../lib/store'
import { dayLabel, formatMoney, formatTime, todayKey } from '../lib/format'

type Filter = 'all' | 'checkin' | 'work' | 'ledger' | 'award'

interface FeedItem {
  id: string
  at: string
  date: string
  kind: Filter | 'redemption' | 'adjust'
  emoji: string
  title: string
  detail?: string
}

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: '全部' },
  { key: 'checkin', label: '打卡' },
  { key: 'work', label: '作品' },
  { key: 'ledger', label: '记账' },
  { key: 'award', label: '勋章' }
]

export default function FeedScreen() {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [filter, setFilter] = useState<Filter>('all')

  const items = useMemo(() => {
    if (!parts || !childId) return []
    const activities = parts.meta.activities
    const rules = parts.meta.rules
    const feed: FeedItem[] = []

    for (const checkin of parts.checkins) {
      if (checkin.childId !== childId) continue
      const activity = activities.find((item) => item.id === checkin.activityId)
      const isWork = activity?.type === 'work' || Boolean(checkin.images?.length)
      feed.push({
        id: checkin.id,
        at: checkin.at,
        date: checkin.date,
        kind: isWork ? 'work' : 'checkin',
        emoji: activity?.emoji ?? (isWork ? '🎨' : '✅'),
        title: activity?.name ?? '打卡',
        detail: checkin.note
      })
    }

    for (const entry of parts.ledger.entries) {
      if (entry.childId !== childId) continue
      feed.push({
        id: entry.id,
        at: entry.at,
        date: entry.date,
        kind: 'ledger',
        emoji: entry.direction === 'income' ? '💰' : '🧾',
        title: entry.note,
        detail: `${entry.direction === 'income' ? '收入' : '支出'} ${formatMoney(entry.amount)}`
      })
    }

    for (const award of parts.awards) {
      if (award.childId !== childId) continue
      const rule = rules.find((item) => item.id === award.ruleId)
      feed.push({
        id: award.id,
        at: award.at,
        date: award.date,
        kind: 'award',
        emoji: rule?.emoji ?? '🏅',
        title: rule ? `获得勋章「${rule.name}」` : '获得勋章',
        detail: award.level && award.level > 1 ? `第 ${award.level} 级` : undefined
      })
    }

    for (const redemption of parts.redemptions) {
      if (redemption.childId !== childId) continue
      feed.push({
        id: redemption.id,
        at: redemption.at,
        date: redemption.date,
        kind: 'redemption',
        emoji: '🎁',
        title: `兑换了「${redemption.reward}」`,
        detail: `花费 ${redemption.cost} 枚勋章`
      })
    }

    for (const adjust of parts.medalAdjustments) {
      if (adjust.childId !== childId) continue
      feed.push({
        id: adjust.id,
        at: adjust.at,
        date: adjust.date ?? adjust.at.slice(0, 10),
        kind: 'adjust',
        emoji: adjust.amount >= 0 ? '➕' : '➖',
        title: adjust.reason,
        detail: `${adjust.amount >= 0 ? '+' : ''}${adjust.amount} 枚勋章`
      })
    }

    const selected = feed
      .filter((item) => {
        if (filter === 'all') return true
        if (filter === 'award') return item.kind === 'award' || item.kind === 'redemption' || item.kind === 'adjust'
        return item.kind === filter
      })
      .sort((left, right) => right.at.localeCompare(left.at))
      .slice(0, 200)

    const groups: { date: string; items: FeedItem[] }[] = []
    for (const item of selected) {
      const last = groups[groups.length - 1]
      if (last && last.date === item.date) last.items.push(item)
      else groups.push({ date: item.date, items: [item] })
    }
    return groups
  }, [parts, childId, filter])

  const summary = useMemo(() => {
    const all = items.flatMap((group) => group.items)
    const today = todayKey()
    return {
      total: all.length,
      today: all.filter((item) => item.date === today).length,
      checkin: all.filter((item) => item.kind === 'checkin').length,
      work: all.filter((item) => item.kind === 'work').length,
      ledger: all.filter((item) => item.kind === 'ledger').length,
      honor: all.filter(
        (item) => item.kind === 'award' || item.kind === 'redemption' || item.kind === 'adjust'
      ).length
    }
  }, [items])

  if (!parts || !childId) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" />
      </div>
    )
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">近期的成长</p>
          <h1 className="screen-title">动态</h1>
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

      <div className="filter-row" role="tablist" aria-label="筛选动态">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={filter === item.key}
            className={`filter-chip ${filter === item.key ? 'active' : ''}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
        <button
          type="button"
          className="filter-refresh"
          onClick={() => void syncEngine.sync()}
          disabled={state.syncing}
        >
          {state.syncing ? '刷新中' : '刷新'}
        </button>
      </div>

      <div className="feed-layout">
        <div className="feed-main">
          {items.length ? (
            items.map((group) => (
              <section key={group.date} className="feed-group">
                <h2 className="feed-date">{dayLabel(group.date)}</h2>
                <ul className="timeline">
                  {group.items.map((item) => (
                    <li key={item.id} className={`timeline-item kind-${item.kind}`}>
                      <span className="timeline-dot" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <div className="timeline-text">
                        <strong>{item.title}</strong>
                        {item.detail && <p>{item.detail}</p>}
                        <small>{formatTime(item.at)}</small>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          ) : (
            <EmptyState emoji="🌤️" title="暂时没有动态" hint="打卡、记账或得到勋章后会出现在这里" />
          )}
        </div>

        <aside className="feed-aside" aria-label="动态概览">
          <section className="card feed-side-card">
            <p className="feed-side-kicker">本期概览</p>
            <div className="feed-side-total">
              <strong>{summary.total}</strong>
              <span>条成长记录</span>
            </div>
            <p className="feed-side-today">
              今天 <b>{summary.today}</b> 条动态
            </p>
            <ul className="feed-side-stats">
              <li>
                <span className="feed-stat-dot checkin" aria-hidden="true" />
                <span>打卡</span>
                <strong>{summary.checkin}</strong>
              </li>
              <li>
                <span className="feed-stat-dot work" aria-hidden="true" />
                <span>作品</span>
                <strong>{summary.work}</strong>
              </li>
              <li>
                <span className="feed-stat-dot ledger" aria-hidden="true" />
                <span>记账</span>
                <strong>{summary.ledger}</strong>
              </li>
              <li>
                <span className="feed-stat-dot honor" aria-hidden="true" />
                <span>勋章与兑换</span>
                <strong>{summary.honor}</strong>
              </li>
            </ul>
          </section>
          <section className="card feed-side-note">
            <strong>每一条都是真实记录</strong>
            <p>动态来自孩子的打卡、作品、记账和勋章，电脑端会一起保存。</p>
          </section>
        </aside>
      </div>
    </div>
  )
}
