import { useMemo, useState } from 'react'
import type { Redemption, Reward, RewardType, Timer } from '@shared/types'
import { addDays, formatCN, monthKey, todayKey } from '../lib/date'
import { deviceEmoji } from '../lib/constants'
import { gameEmoji } from '../lib/games/labels'
import { getSpecies } from '../lib/pets/catalog'

const TYPE_META: Record<RewardType, { label: string; emoji: string }> = {
  item: { label: '实物 / 活动', emoji: '🎁' },
  screen: { label: '屏幕时间', emoji: '⏳' },
  game: { label: '内置游戏', emoji: '🎮' },
  companion: { label: '养成小屋', emoji: '🐾' }
}

const TYPE_ORDER: RewardType[] = ['item', 'screen', 'game', 'companion']

function shiftMonth(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(key: string): string {
  const [year, month] = key.split('-')
  return `${year} 年 ${Number(month)} 月`
}

interface Props {
  childName: string
  history: Redemption[]
  rewards: Reward[]
  timers: Timer[]
  balance: number
  onBack: () => void
  onRegister: () => void
  onUndo: (item: { id: string; reward: string }) => void
  onUse: (item: { id: string; label: string }) => void
  onPlay: (id: string, started: boolean) => void
}

export default function ShopRecordsPage({
  childName,
  history,
  rewards,
  timers,
  balance,
  onBack,
  onRegister,
  onUndo,
  onUse,
  onPlay
}: Props) {
  const [typeFilter, setTypeFilter] = useState<'all' | RewardType>('all')
  const [range, setRange] = useState<'all' | 'month' | 'lastMonth' | 'quarter'>('all')
  const [query, setQuery] = useState('')

  const today = todayKey()
  const thisMonthKey = monthKey(today)
  const lastMonthKey = shiftMonth(thisMonthKey, -1)
  const rewardMap = useMemo(() => new Map(rewards.map((item) => [item.id, item])), [rewards])

  const totalCost = useMemo(() => history.reduce((sum, item) => sum + item.cost, 0), [history])
  const avgCost = history.length > 0 ? totalCost / history.length : 0
  const monthItems = history.filter((item) => monthKey(item.date) === thisMonthKey)
  const monthCost = monthItems.reduce((sum, item) => sum + item.cost, 0)
  const lastMonthItems = history.filter((item) => monthKey(item.date) === lastMonthKey)

  const trend = useMemo(() => {
    return Array.from({ length: 6 }, (_, index) => {
      const key = shiftMonth(thisMonthKey, index - 5)
      const items = history.filter((item) => monthKey(item.date) === key)
      return {
        key,
        label: `${Number(key.split('-')[1])}月`,
        count: items.length,
        cost: items.reduce((sum, item) => sum + item.cost, 0)
      }
    })
  }, [history, thisMonthKey])
  const trendMax = Math.max(1, ...trend.map((item) => item.count))

  const typeStats = useMemo(() => {
    return TYPE_ORDER.map((type) => {
      const items = history.filter((item) => (item.type ?? 'item') === type)
      return {
        type,
        label: TYPE_META[type].label,
        emoji: TYPE_META[type].emoji,
        count: items.length,
        cost: items.reduce((sum, item) => sum + item.cost, 0),
        percent: history.length > 0 ? Math.round((items.length / history.length) * 100) : 0
      }
    }).filter((item) => item.count > 0)
  }, [history])

  const topRewards = useMemo(() => {
    const map = new Map<string, { name: string; emoji: string; count: number; cost: number }>()
    for (const item of history) {
      const key = item.rewardId ?? item.reward
      const linked = item.rewardId ? rewardMap.get(item.rewardId) : undefined
      const type = item.type ?? 'item'
      const emoji =
        linked?.emoji ??
        (type === 'screen'
          ? deviceEmoji(item.device)
          : type === 'game'
            ? gameEmoji(item.gameId)
            : TYPE_META[type].emoji)
      const current = map.get(key)
      if (current) {
        current.count += 1
        current.cost += item.cost
      } else {
        map.set(key, { name: item.reward, emoji, count: 1, cost: item.cost })
      }
    }
    return [...map.values()].sort((a, b) => b.count - a.count || b.cost - a.cost).slice(0, 5)
  }, [history, rewardMap])

  const monthDelta = monthItems.length - lastMonthItems.length
  const insight =
    history.length === 0
      ? '还没有兑换记录，挑一个心愿开始吧。'
      : monthItems.length === 0
        ? `本月还没有兑换，上月共 ${lastMonthItems.length} 次。`
        : monthDelta > 0
          ? `本月比上月多兑换 ${monthDelta} 次，继续保持。`
          : monthDelta < 0
            ? `本月比上月少兑换 ${-monthDelta} 次，勋章攒得更稳了。`
            : '本月和上月兑换次数一样。'

  const visible = history.filter((item) => {
    const type = item.type ?? 'item'
    if (typeFilter !== 'all' && type !== typeFilter) return false
    if (range === 'month' && monthKey(item.date) !== thisMonthKey) return false
    if (range === 'lastMonth' && monthKey(item.date) !== lastMonthKey) return false
    if (range === 'quarter' && item.date < addDays(today, -89)) return false
    const keyword = query.trim()
    if (!keyword) return true
    return `${item.reward} ${item.note ?? ''}`.toLowerCase().includes(keyword.toLowerCase())
  })

  const groups = new Map<string, Redemption[]>()
  for (const item of visible) {
    const key = monthKey(item.date)
    const list = groups.get(key) ?? []
    list.push(item)
    groups.set(key, list)
  }
  const groupList = [...groups.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1))

  const rangeOptions: { key: typeof range; label: string }[] = [
    { key: 'all', label: '全部时间' },
    { key: 'month', label: '本月' },
    { key: 'lastMonth', label: '上月' },
    { key: 'quarter', label: '近 90 天' }
  ]

  return (
    <div className="rewards shop records-page">
      <header className="records-hero card">
        <button type="button" className="records-back" onClick={onBack}>
          ← 返回商店
        </button>
        <div className="records-hero-main">
          <span className="records-hero-emoji" aria-hidden="true">
            🧾
          </span>
          <div>
            <p className="records-kicker">心愿兑换分析</p>
            <h2>兑换记录</h2>
            <p>
              {childName} 共达成 {history.length} 个心愿 · 累计用掉 {totalCost} 枚勋章 · 当前还剩 {balance} 枚
            </p>
          </div>
        </div>
        <button type="button" className="btn btn-primary records-register" onClick={onRegister}>
          登记一次兑换
        </button>
      </header>

      {history.length === 0 ? (
        <div className="records-empty card">
          <span aria-hidden="true">🎈</span>
          <h3>还没有兑换记录</h3>
          <p>等勋章攒够了，去货架挑一个心愿，第一次兑换就会记在这里。</p>
          <button type="button" className="btn btn-primary" onClick={onBack}>
            去商店看看
          </button>
        </div>
      ) : (
        <>
          <section className="records-analytics">
            <div className="records-stats">
              <div className="records-stat card">
                <span>累计兑换</span>
                <strong>{history.length}</strong>
                <em>次心愿达成</em>
              </div>
              <div className="records-stat card">
                <span>累计消耗</span>
                <strong>{totalCost}</strong>
                <em>枚勋章</em>
              </div>
              <div className="records-stat card">
                <span>平均每次</span>
                <strong>{avgCost.toFixed(1)}</strong>
                <em>枚勋章</em>
              </div>
              <div className="records-stat card accent">
                <span>本月</span>
                <strong>{monthItems.length}</strong>
                <em>-{monthCost} 枚 · 上月 {lastMonthItems.length} 次</em>
              </div>
            </div>

            <div className="records-charts">
              <div className="records-panel card">
                <div className="records-panel-head">
                  <div>
                    <strong>近 6 个月兑换节奏</strong>
                    <span>柱子越高，换得越多</span>
                  </div>
                  <p>共 {trend.reduce((sum, item) => sum + item.count, 0)} 次</p>
                </div>
                <div className="records-trend" role="img" aria-label="近 6 个月兑换次数">
                  {trend.map((item) => (
                    <div key={item.key} className="records-trend-col">
                      <span className="records-trend-count">{item.count > 0 ? item.count : ''}</span>
                      <div className="records-trend-track">
                        <i
                          className={item.key === thisMonthKey ? 'is-current' : ''}
                          style={{
                            height: item.count > 0 ? `${Math.max(8, (item.count / trendMax) * 100)}%` : '0%'
                          }}
                          title={`${item.label}：${item.count} 次，${item.cost} 枚`}
                        />
                      </div>
                      <span className="records-trend-label">{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="records-panel card">
                <div className="records-panel-head">
                  <div>
                    <strong>心愿类型</strong>
                    <span>{insight}</span>
                  </div>
                </div>
                <div className="records-types">
                  {typeStats.map((item) => (
                    <div key={item.type} className="records-type-row">
                      <span className="records-type-emoji" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <div className="records-type-body">
                        <div className="records-type-label">
                          <strong>{item.label}</strong>
                          <span>
                            {item.count} 次 · {item.cost} 枚
                          </span>
                        </div>
                        <div className="records-type-bar">
                          <i style={{ width: `${item.percent}%` }} className={`tone-${item.type}`} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {topRewards.length > 0 && (
              <div className="records-panel card records-top">
                <div className="records-panel-head">
                  <div>
                    <strong>最常兑换的心愿</strong>
                    <span>同一个心愿换过多次的排前面</span>
                  </div>
                </div>
                <div className="records-top-grid">
                  {topRewards.map((item, index) => (
                    <div key={item.name} className="records-top-item">
                      <span className="records-top-rank">{index + 1}</span>
                      <span className="records-top-emoji" aria-hidden="true">
                        {item.emoji}
                      </span>
                      <strong>{item.name}</strong>
                      <span>
                        ×{item.count} · 共 {item.cost} 枚
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="records-toolbar card">
            <label className="records-search">
              <span aria-hidden="true">🔍</span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索奖励名称或备注"
              />
            </label>
            <div className="records-chips" role="tablist" aria-label="兑换类型">
              <button
                type="button"
                className={`records-chip ${typeFilter === 'all' ? 'active' : ''}`}
                onClick={() => setTypeFilter('all')}
              >
                全部 <em>{history.length}</em>
              </button>
              {TYPE_ORDER.map((type) => {
                const count = history.filter((item) => (item.type ?? 'item') === type).length
                if (count === 0) return null
                return (
                  <button
                    key={type}
                    type="button"
                    className={`records-chip ${typeFilter === type ? 'active' : ''} tone-${type}`}
                    onClick={() => setTypeFilter(type)}
                  >
                    {TYPE_META[type].emoji} {TYPE_META[type].label} <em>{count}</em>
                  </button>
                )
              })}
            </div>
            <div className="records-range" role="tablist" aria-label="时间范围">
              {rangeOptions.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`records-range-btn ${range === item.key ? 'active' : ''}`}
                  onClick={() => setRange(item.key)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </section>

          <div className="records-list" data-testid="redemption-list">
            {groupList.length === 0 ? (
              <div className="empty-card">没有符合条件的记录，换个类型或时间看看。</div>
            ) : (
              groupList.map(([key, items]) => (
                <section key={key} className="records-month">
                  <div className="records-month-head">
                    <strong>{monthLabel(key)}</strong>
                    <span>
                      {items.length} 次 · 共 -{items.reduce((sum, item) => sum + item.cost, 0)} 枚
                    </span>
                  </div>
                  <ul className="history-list">
                    {items.map((item) => {
                      const isScreen = item.type === 'screen'
                      const isGame = item.type === 'game'
                      const isCompanion = item.type === 'companion'
                      const pending = isScreen && item.used === false
                      const running = isScreen
                        ? timers.find(
                            (timer) => timer.redemptionId === item.id && timer.status === 'running'
                          )
                        : undefined
                      const gameTotal = Math.max(1, item.plays ?? 1)
                      const gamePlayed = Math.max(0, item.playsUsed ?? 0)
                      const gameRemaining =
                        item.playMode === 'rounds'
                          ? Math.max(0, gameTotal - gamePlayed)
                          : item.used
                            ? 0
                            : 1
                      const gameRunning = isGame
                        ? timers.find(
                            (timer) => timer.redemptionId === item.id && timer.status === 'running'
                          )
                        : undefined
                      const gameStarted = isGame
                        ? item.playMode === 'rounds'
                          ? gamePlayed > 0
                          : item.used === true
                        : false
                      let statusText = ''
                      let statusKind = 'done'
                      if (isCompanion) {
                        statusText = '已领养'
                        statusKind = 'done'
                      } else if (isScreen) {
                        statusText = running ? '计时中' : pending ? '待使用' : '已使用'
                        statusKind = running ? 'running' : pending ? 'pending' : 'done'
                      } else if (isGame) {
                        if (item.playMode === 'rounds') {
                          statusText = gameRemaining > 0 ? (gamePlayed > 0 ? '继续玩' : '待玩') : '已玩完'
                          statusKind = gameRemaining > 0 ? 'pending' : 'done'
                        } else {
                          statusText = gameRunning ? '计时中' : item.used ? '已玩完' : '待开始'
                          statusKind = gameRunning ? 'running' : item.used ? 'done' : 'pending'
                        }
                      }
                      const label = isScreen
                        ? `${item.reward} · ${item.device ?? '屏幕时间'} ${item.minutes ?? 0} 分钟`
                        : item.reward
                      const linkedReward = item.rewardId ? rewardMap.get(item.rewardId) : undefined
                      const companionSpecies =
                        isCompanion && item.speciesId ? getSpecies(item.speciesId) : undefined
                      const historyIcon =
                        linkedReward?.emoji ??
                        (isCompanion
                          ? companionSpecies?.stages[companionSpecies.stages.length - 1]?.emoji ?? '🐾'
                          : isScreen
                            ? deviceEmoji(item.device)
                            : isGame
                              ? gameEmoji(item.gameId)
                              : '🎁')
                      const canUndo = isScreen
                        ? pending
                        : isGame
                          ? item.playMode === 'rounds'
                            ? gamePlayed === 0
                            : item.used === false
                          : true
                      return (
                        <li key={item.id} className="history-item">
                          <span className="history-icon">{historyIcon}</span>
                          <div className="history-body">
                            <strong>
                              {label}
                              {(isScreen || isGame || isCompanion) && (
                                <span className={`history-status ${statusKind}`}>{statusText}</span>
                              )}
                            </strong>
                            <span>
                              {formatCN(item.date)}
                              {isGame && item.playMode === 'rounds'
                                ? ` · 已玩 ${gamePlayed}/${gameTotal} 局`
                                : ''}
                              {isScreen && !pending && item.usedAt
                                ? ` · ${formatCN(item.usedAt.slice(0, 10))} 使用`
                                : ''}
                            </span>
                            {item.note && <em>{item.note}</em>}
                          </div>
                          {pending && (
                            <button
                              type="button"
                              className="history-use"
                              onClick={() =>
                                onUse({
                                  id: item.id,
                                  label: `${item.device ?? '屏幕时间'} ${item.minutes ?? 0} 分钟`
                                })
                              }
                            >
                              开始计时
                            </button>
                          )}
                          {isGame && gameRemaining > 0 && (
                            <button
                              type="button"
                              className="history-use"
                              onClick={() => onPlay(item.id, gameStarted)}
                            >
                              {gameStarted ? '进入游戏' : '开始游戏'}
                            </button>
                          )}
                          {canUndo && (
                            <button
                              type="button"
                              className="history-undo"
                              onClick={() => onUndo({ id: item.id, reward: item.reward })}
                            >
                              撤销
                            </button>
                          )}
                          <span className="history-cost">-{item.cost} 🏅</span>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              ))
            )}
          </div>
        </>
      )}

      <span className="records-foot">每一笔兑换，都是被兑现的小心愿。</span>
    </div>
  )
}
