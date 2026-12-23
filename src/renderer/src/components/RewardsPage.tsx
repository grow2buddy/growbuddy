import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../store'
import { balanceOf, screenVoucherSummary } from '../lib/badges'
import { starEnergyBalance } from '@shared/starEnergy'
import type { GamePlayMode, Reward, RewardCategory, RewardType } from '@shared/types'
import {
  deviceEmoji,
  REWARD_CATEGORIES,
  REWARD_CATEGORY_ORDER,
  rewardCategoryOf,
  STOCK_RESET_LABEL
} from '../lib/constants'
import { addDays, monthKey, startOfWeek, todayKey } from '../lib/date'
import {
  dailyRemaining,
  getRewardStock,
  isRewardDayBlocked,
  isRewardSeasonBlocked,
  isRewardSoldOut,
  perChildRemaining
} from '../lib/rewards'
import { redeemRestriction } from '../lib/redeem'
import { confirm } from '../lib/confirm'
import { formatRemaining, timerProgress, timerRemainingMs } from '../lib/timer'
import { getGameMeta } from '../lib/games/catalog'
import { gameEmoji, gameRewardSummary } from '../lib/games/labels'
import Modal from './Modal'
import PinGate from './PinGate'
import GamePlayModal from './game/GamePlayModal'
import ShopRecordsPage from './ShopRecordsPage'
import FragmentShopPage from './FragmentShopPage'
import { COMPANION_SPECIES } from '../lib/pets/catalog'
import { SPECIES_VOICE_LINES, roleOfSpecies, type VoiceRole } from '@shared/voice'
import { resolveSproutSettings } from '@shared/sprout'
import { pickVoiceLine, speakCompanionLine } from '../lib/voice'

export default function RewardsPage() {
  const { data, activeChild, actions } = useApp()
  const [pinOpen, setPinOpen] = useState(false)
  const [pinPurpose, setPinPurpose] = useState<'undo' | 'use' | 'play'>('use')
  const [undoTarget, setUndoTarget] = useState<{ id: string; reward: string } | null>(null)
  const [useTarget, setUseTarget] = useState<{ id: string; label: string } | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [reward, setReward] = useState('')
  const [cost, setCost] = useState(3)
  const [type, setType] = useState<RewardType>('item')
  const [device, setDevice] = useState('')
  const [minutes, setMinutes] = useState(20)
  const [gameId, setGameId] = useState<string | undefined>(undefined)
  const [playMode, setPlayMode] = useState<GamePlayMode>('time')
  const [plays, setPlays] = useState(1)
  const [startNow, setStartNow] = useState(true)
  const [note, setNote] = useState('')
  const [date, setDate] = useState(todayKey())
  const [rewardId, setRewardId] = useState<string | undefined>(undefined)
  const [activeCat, setActiveCat] = useState<'all' | RewardCategory>('all')
  const [view, setView] = useState<'shop' | 'records' | 'fragments'>('shop')
  const [query, setQuery] = useState('')
  const [stockFilter, setStockFilter] = useState<'all' | 'ready' | 'short' | 'blocked'>('all')
  const [sortBy, setSortBy] = useState<'default' | 'price-asc' | 'price-desc'>('default')
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  if (!data || !activeChild) return null

  const stats = balanceOf(data, activeChild.id)
  const starBalance = starEnergyBalance(data.starEnergyStates ?? [], activeChild.id)
  const today = todayKey()
  const redeemBlockedMsg = redeemRestriction(data.settings, new Date(now))
  const weekStart = startOfWeek(today)
  const weekEnd = addDays(weekStart, 6)
  const currentMonth = monthKey(today)
  const childAwards = data.awards.filter((award) => award.childId === activeChild.id)
  const earnedThisWeek = childAwards
    .filter((award) => award.date >= weekStart && award.date <= weekEnd)
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const earnedThisMonth = childAwards
    .filter((award) => monthKey(award.date) === currentMonth)
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const library = data.rewards.filter((item) => !item.archived)
  const catCounts = useMemo(() => {
    const counts = { small: 0, medium: 0, large: 0 } as Record<RewardCategory, number>
    for (const item of library) {
      counts[item.category ?? rewardCategoryOf(item.cost)] += 1
    }
    return counts
  }, [library])
  const vouchers = screenVoucherSummary(data, activeChild.id)
  const redemptionById = new Map(data.redemptions.map((item) => [item.id, item]))
  const activeTimers = data.timers.filter(
    (timer) =>
      timer.status === 'running' &&
      timer.source === 'reward' &&
      timer.childId === activeChild.id &&
      !!timer.redemptionId &&
      redemptionById.get(timer.redemptionId)?.type === 'screen'
  )
  const gameVouchers = data.redemptions
    .filter((item) => {
      if (item.childId !== activeChild.id || item.type !== 'game') return false
      if (item.playMode === 'rounds') {
        return (item.playsUsed ?? 0) < Math.max(1, item.plays ?? 1)
      }
      return (
        item.used === false ||
        data.timers.some(
          (timer) => timer.redemptionId === item.id && timer.status === 'running'
        )
      )
    })
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const history = data.redemptions
    .filter((r) => r.childId === activeChild.id)
    .sort((a, b) => (a.at < b.at ? 1 : -1))
  const gameMeta = getGameMeta(gameId)
  const currentMonthRedemptions = history.filter((item) => monthKey(item.date) === currentMonth)
  const currentMonthSpent = currentMonthRedemptions.reduce((sum, item) => sum + item.cost, 0)
  const averageCost =
    history.length > 0 ? history.reduce((sum, item) => sum + item.cost, 0) / history.length : 0

  const rewardStateOf = (idea: Reward) => {
    const soldOut = isRewardSoldOut(idea, today)
    const seasonBlocked = isRewardSeasonBlocked(idea, today)
    const dayBlocked = isRewardDayBlocked(idea, data.settings, today)
    const dailyLeft = dailyRemaining(idea, data.redemptions, today, activeChild.id, data.settings)
    const childLeft = perChildRemaining(idea, data.redemptions, activeChild.id)
    const dailyBlocked = dailyLeft === 0
    const childBlocked = childLeft === 0
    return {
      soldOut,
      seasonBlocked,
      dayBlocked,
      blocked: seasonBlocked || dayBlocked,
      dailyBlocked,
      childBlocked,
      frequencyBlocked: dailyBlocked || childBlocked,
      dailyLeft,
      childLeft,
      affordable: stats.balance >= idea.cost && starBalance >= (idea.starCost ?? 0),
      remaining: getRewardStock(idea, today)
    }
  }

  const keyword = query.trim().toLowerCase()
  const filteredLibrary = library.filter((idea) => {
    const cat = idea.category ?? rewardCategoryOf(idea.cost)
    if (activeCat !== 'all' && cat !== activeCat) return false
    if (keyword && !`${idea.name} ${idea.device ?? ''}`.toLowerCase().includes(keyword)) return false
    const state = rewardStateOf(idea)
    if (stockFilter === 'ready')
      return !state.soldOut && !state.blocked && !state.frequencyBlocked && state.affordable
    if (stockFilter === 'short') return !state.soldOut && !state.blocked && !state.frequencyBlocked && !state.affordable
    if (stockFilter === 'blocked') return state.soldOut || state.blocked || state.frequencyBlocked
    return true
  })
  const sortedLibrary = [...filteredLibrary].sort((a, b) => {
    if (sortBy === 'price-desc') return b.cost - a.cost
    if (sortBy === 'price-asc') return a.cost - b.cost
    return a.cost - b.cost
  })

  const resetForm = () => {
    setReward('')
    setNote('')
    setCost(3)
    setType('item')
    setDevice('')
    setMinutes(20)
    setGameId(undefined)
    setPlayMode('time')
    setPlays(1)
    setStartNow(true)
    setDate(todayKey())
    setRewardId(undefined)
  }

  const pickReward = (item: (typeof library)[number]) => {
    if (redeemBlockedMsg) {
      actions.showToast(redeemBlockedMsg)
      return
    }
    setReward(item.name)
    setCost(item.cost)
    setType(item.type)
    setDevice(item.device ?? '')
    setMinutes(item.minutes ?? 20)
    setGameId(item.gameId)
    setPlayMode(item.playMode === 'rounds' ? 'rounds' : 'time')
    setPlays(item.plays ?? 1)
    setStartNow(true)
    setRewardId(item.id)
    setFormOpen(true)
  }

  const askUndo = (item: { id: string; reward: string }) => {
    setUndoTarget(item)
    setPinPurpose('undo')
    setPinOpen(true)
  }

  const askUse = (item: { id: string; label: string }) => {
    setUseTarget(item)
    setPinPurpose('use')
    setPinOpen(true)
  }

  const askPlay = (id: string, started: boolean) => {
    if (started) {
      if (actions.startGame(id)) setPlayingId(id)
      return
    }
    setUseTarget({ id, label: '内置游戏' })
    setPinPurpose('play')
    setPinOpen(true)
  }

  const redeemSummary = () => {
    if (type === 'screen') return `${device || '屏幕设备'} · ${minutes} 分钟`
    if (type === 'game') {
      return `${gameMeta?.name ?? '内置游戏'} · ${
        playMode === 'rounds' ? `${plays} 局` : `${minutes} 分钟`
      }`
    }
    return '实物 / 活动奖励'
  }

  const submit = async () => {
    if (!reward.trim()) {
      actions.showToast('先写下想兑换的奖励吧')
      return
    }
    if (type === 'screen' && (!device.trim() || minutes <= 0)) {
      actions.showToast('屏幕时间需要填写设备和分钟数')
      return
    }
    if (type === 'game' && !gameId) {
      actions.showToast('请选择一个内置游戏')
      return
    }
    const costValue = Number(cost)
    const linked = rewardId ? library.find((r) => r.id === rewardId) : undefined
    const starCost = linked?.starCost ?? 0
    const costParts: string[] = []
    if (costValue > 0) costParts.push(`🏅 ${costValue} 枚`)
    if (starCost > 0) costParts.push(`⭐ ${starCost} 星能`)
    const ok = await confirm({
      title: `确认让 ${activeChild.avatar} ${activeChild.name} 兑换？`,
      message: `${reward.trim()}（${redeemSummary()}）`,
      detail: `本次消耗 ${costParts.join('、') || '免费'}，当前余额 🏅 ${stats.balance} 枚、⭐ ${starBalance}。`,
      confirmText: '确认兑换',
      cancelText: '再想想',
      tone: 'success',
      icon: '🎁'
    })
    if (!ok) return
    const id = actions.redeem({
      reward: reward.trim(),
      cost: costValue,
      note: note.trim() || undefined,
      date,
      type,
      device: type === 'screen' ? device.trim() : undefined,
      minutes: type === 'screen' || (type === 'game' && playMode === 'time') ? Number(minutes) : undefined,
      gameId: type === 'game' ? gameId : undefined,
      playMode: type === 'game' ? playMode : undefined,
      plays: type === 'game' && playMode === 'rounds' ? Number(plays) : undefined,
      startNow: type === 'screen' || type === 'game' ? startNow : undefined,
      rewardId
    })
    if (id) {
      const shouldPlay = type === 'game' && startNow
      setFormOpen(false)
      resetForm()
      if (shouldPlay) setPlayingId(id)
    }
  }

  const renderRewardCard = (idea: Reward) => {
    const state = rewardStateOf(idea)
    const stockLimited = state.remaining !== null
    const periodLabel = idea.stockReset ? STOCK_RESET_LABEL[idea.stockReset] : ''
    const seasonHint = idea.allowedMonths?.length
      ? `仅 ${idea.allowedMonths.map((m) => `${m}月`).join('、')}`
      : ''
    const dayHint =
      idea.allowedDays === 'rest'
        ? '仅节假日'
        : idea.allowedDays === 'weekday'
          ? '仅工作日'
          : ''
    const blockedHint = state.seasonBlocked ? seasonHint : state.dayBlocked ? dayHint : ''
    const freqHint = state.dailyBlocked ? '今日已兑满' : state.childBlocked ? '累计已兑满' : ''
    const itemCat = idea.category ?? rewardCategoryOf(idea.cost)
    const catMeta = REWARD_CATEGORIES[itemCat]
    const className = [
      'shop-item',
      `tone-${catMeta.color}`,
      state.soldOut ? 'sold-out' : '',
      state.blocked || state.frequencyBlocked ? 'season-blocked' : '',
      !state.soldOut && !state.blocked && !state.frequencyBlocked && !state.affordable ? 'locked' : '',
      !state.soldOut && !state.blocked && !state.frequencyBlocked && state.affordable ? 'is-ready' : ''
    ]
      .filter(Boolean)
      .join(' ')
    const subtitle =
      idea.type === 'screen'
        ? `${idea.device} ${idea.minutes} 分钟`
        : idea.type === 'game'
          ? gameRewardSummary(idea)
          : catMeta.label

    return (
      <button
        key={idea.id}
        type="button"
        data-testid={`redeem-${idea.id}`}
        className={className}
        disabled={state.soldOut || state.blocked || state.frequencyBlocked}
        onClick={() => {
          if (state.soldOut || state.blocked || state.frequencyBlocked) return
          pickReward(idea)
        }}
      >
        <div className="shop-item-top">
          <span className="shop-item-emoji" aria-hidden="true">
            {idea.emoji}
          </span>
          <span className="shop-item-tag">
            {state.blocked ? (
              <em className="tag-state">{blockedHint}开放</em>
            ) : state.soldOut ? (
              <em className="tag-state">{periodLabel ? `${periodLabel}已兑完` : '已兑完'}</em>
            ) : state.frequencyBlocked ? (
              <em className="tag-state">{freqHint}</em>
            ) : !state.affordable ? (
              <em className="tag-state">
                {idea.cost > stats.balance
                  ? `还差 ${idea.cost - stats.balance} 枚`
                  : `还差 ${(idea.starCost ?? 0) - starBalance} ⭐`}
              </em>
            ) : (
              <em className="tag-price">
                {idea.cost > 0 && <>🏅 {idea.cost}</>}
                {(idea.starCost ?? 0) > 0 && <> ⭐ {idea.starCost}</>}
              </em>
            )}
          </span>
        </div>
        <div className="shop-item-body">
          <strong>{idea.name}</strong>
          <small>{subtitle}</small>
        </div>
        <div className="shop-item-foot">
          <span className="shop-item-cat">
            {catMeta.emoji} {catMeta.label}
          </span>
          <span className="shop-item-stock">
            {stockLimited && !state.soldOut && !state.blocked && !state.frequencyBlocked && state.remaining !== null
              ? `${periodLabel ? `${periodLabel}剩 ` : '剩 '}${state.remaining}`
              : null}
            {state.dailyLeft !== null && !state.blocked && !state.soldOut
              ? (stockLimited ? ' · ' : '') + `今日剩 ${state.dailyLeft}`
              : null}
            {state.childLeft !== null && !state.blocked && !state.soldOut
              ? ` · 累计剩 ${state.childLeft}`
              : null}
          </span>
        </div>
      </button>
    )
  }

  return (
    <div className="rewards shop">
      {view === 'fragments' ? (
        <FragmentShopPage onBack={() => setView('shop')} />
      ) : view === 'records' ? (
        <ShopRecordsPage
          childName={activeChild.name}
          history={history}
          rewards={data.rewards}
          timers={data.timers}
          balance={stats.balance}
          onBack={() => setView('shop')}
          onUndo={(item) => askUndo(item)}
          onUse={(item) => askUse(item)}
          onPlay={(id, started) => askPlay(id, started)}
        />
      ) : (
        <>
      <header className="shop-header card">
        <div className="shop-title">
          <span className="shop-title-emoji" aria-hidden="true">
            🛒
          </span>
          <div>
            <p className="shop-kicker">
              {activeChild.avatar} {activeChild.name} 的心愿商店
            </p>
            <h2>商店</h2>
            <p>用攒下的勋章，换一个小心愿吧</p>
          </div>
        </div>
        <div className="shop-header-side">
          <div className="shop-balance-pill">
            <span className="sbp-medal" aria-hidden="true">
              🏅
            </span>
            <strong>{stats.balance}</strong>
            <span>枚可用</span>
          </div>
          <div className="shop-header-actions">
            <button
              type="button"
              className="btn shop-records-btn"
              data-testid="shop-theme-world"
              onClick={() => setView('fragments')}
            >
              🧩 主题世界
            </button>
            <button
              type="button"
              className="btn shop-records-btn"
              data-testid="shop-records"
              onClick={() => setView('records')}
            >
              🧾 兑换记录
              <em>{history.length}</em>
            </button>
          </div>
        </div>
        <div className="shop-stat-strip">
          <div className="shop-stat">
            <span>累计获得</span>
            <strong>{stats.earned}</strong>
          </div>
          <div className="shop-stat">
            <span>本周 +</span>
            <strong>{earnedThisWeek}</strong>
          </div>
          <div className="shop-stat">
            <span>本月 +</span>
            <strong>{earnedThisMonth}</strong>
          </div>
          <div className="shop-stat">
            <span>已经兑换</span>
            <strong>{stats.spent}</strong>
          </div>
          {stats.adjusted !== 0 ? (
            <div className="shop-stat">
              <span>家长调整</span>
              <strong className={stats.adjusted > 0 ? 'stat-plus' : 'stat-minus'}>
                {stats.adjusted > 0 ? `+${stats.adjusted}` : stats.adjusted}
              </strong>
            </div>
          ) : (
            <div className="shop-stat">
              <span>平均每次</span>
              <strong>{averageCost.toFixed(1)}</strong>
            </div>
          )}
        </div>
      </header>

      <div className="shop-layout">
        <aside className="shop-sidebar">
          <section className="shop-pocket card">
            <div className="pocket-head">
              <h3>我的券</h3>
              <p>换好的额度，跟爸爸妈妈说一声就能用</p>
            </div>

            {gameVouchers.length > 0 && (
              <div className="pocket-block">
                <p className="pocket-label">🎮 我的游戏</p>
                <div className="voucher-row game-voucher-row">
                  {gameVouchers.map((item) => {
                    const meta = getGameMeta(item.gameId)
                    const isRounds = item.playMode === 'rounds'
                    const roundsLeft = Math.max(
                      0,
                      Math.max(1, item.plays ?? 1) - Math.max(0, item.playsUsed ?? 0)
                    )
                    const runningTimer = isRounds
                      ? undefined
                      : data.timers.find(
                          (timer) => timer.redemptionId === item.id && timer.status === 'running'
                        )
                    const started = isRounds ? (item.playsUsed ?? 0) > 0 : item.used === true
                    const detail = isRounds
                      ? `还有 ${roundsLeft} 局`
                      : runningTimer
                        ? `剩余 ${formatRemaining(timerRemainingMs(runningTimer, now))}`
                        : `${item.minutes ?? 0} 分钟`
                    return (
                      <article key={item.id} className="voucher-card game-voucher-card">
                        <span className="voucher-emoji" aria-hidden="true">
                          {gameEmoji(item.gameId)}
                        </span>
                        <div className="voucher-body">
                          <strong>{item.reward}</strong>
                          <p>{detail}</p>
                          <span>{meta?.tagline ?? '内置游戏'}</span>
                        </div>
                        <button
                          type="button"
                          className="history-use"
                          onClick={() => askPlay(item.id, started)}
                        >
                          {started ? '继续玩' : '开始游戏'}
                        </button>
                      </article>
                    )
                  })}
                </div>
              </div>
            )}

            {activeTimers.length > 0 && (
              <div className="pocket-block">
                <p className="pocket-label">⏳ 计时中</p>
                <div className="active-timer-row">
                  {activeTimers.map((timer) => (
                    <article key={timer.id} className="active-timer-card">
                      <span className="voucher-emoji" aria-hidden="true">
                        {timer.emoji || deviceEmoji(timer.device)}
                      </span>
                      <div className="active-timer-main">
                        <div className="active-timer-head">
                          <strong>{timer.title}</strong>
                          <span className="active-timer-count">
                            {formatRemaining(timerRemainingMs(timer, now))}
                          </span>
                        </div>
                        <div className="timer-track">
                          <i style={{ width: `${timerProgress(timer, now)}%` }} />
                        </div>
                        <p>
                          共 {timer.minutes} 分钟 · 快到时间会提醒
                          {timer.warnedAt ? ' · 已提醒' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => actions.stopTimer(timer.id)}
                      >
                        结束
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {vouchers.length > 0 && (
              <div className="pocket-block">
                <p className="pocket-label">🎟️ 待使用</p>
                <div className="voucher-row">
                  {vouchers.map((voucher) => (
                    <article key={voucher.device} className="voucher-card">
                      <span className="voucher-emoji" aria-hidden="true">
                        {deviceEmoji(voucher.device)}
                      </span>
                      <div className="voucher-body">
                        <strong>{voucher.device}</strong>
                        <p>
                          还有 <em>{voucher.count}</em> 次
                        </p>
                        <span>一共 {voucher.minutes} 分钟还没用</span>
                      </div>
                      <span className="voucher-stamp">待使用</span>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {gameVouchers.length === 0 && activeTimers.length === 0 && vouchers.length === 0 && (
              <div className="pocket-empty">
                还没有券。去货架挑一个喜欢的，攒够勋章就能换啦。
              </div>
            )}
          </section>

          <section className="shop-insight card">
            <div className="shop-insight-head">
              <span>本月兑换</span>
              <button type="button" onClick={() => setView('records')}>
                兑换分析 →
              </button>
            </div>
            <div className="shop-insight-main">
              <strong>{currentMonthRedemptions.length}</strong>
              <span>次</span>
              <em>-{currentMonthSpent} 枚</em>
            </div>
            <div className="shop-insight-bars" aria-hidden="true">
              <i style={{ width: `${Math.min(100, currentMonthSpent * 6)}%` }} />
            </div>
            <p>
              {history.length > 0
                ? `累计 ${history.length} 次 · 平均每次 ${averageCost.toFixed(1)} 枚`
                : '还没有兑换过，攒够勋章后从这里开始。'}
            </p>
            <button
              type="button"
              className="shop-insight-link"
              onClick={() => setView('records')}
            >
              查看兑换记录与趋势
            </button>
          </section>

          <section className="shop-guide card">
            <p className="shop-guide-title">🧭 兑换小提示</p>
            <ul>
              <li>
                <span aria-hidden="true">🏅</span>
                <div>
                  <strong>先攒后换</strong>
                  <p>「再攒攒」里只差几枚，完成打卡就能换。</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">🤝</span>
                <div>
                  <strong>换完找家长确认</strong>
                  <p>屏幕时间和游戏会由家长验证后开始。</p>
                </div>
              </li>
              <li>
                <span aria-hidden="true">📈</span>
                <div>
                  <strong>看看兑换节奏</strong>
                  <p>记录页有近 6 个月趋势和最常换的心愿。</p>
                </div>
              </li>
            </ul>
          </section>
        </aside>

        <main className="shop-main">
          <section className="shop-shelf card">
            <div className="shop-shelf-head">
              <div>
                <p className="shop-shelf-kicker">心愿货架</p>
                <h3>商店货架</h3>
                <p>每枚勋章 = 一次心愿的小筹码</p>
              </div>
              <span className="shop-shelf-count">{sortedLibrary.length} 件</span>
            </div>

            <div className="shop-tools">
              <label className="shop-search">
                <span aria-hidden="true">🔍</span>
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="搜索奖励，比如「冰淇淋」「平板」"
                />
              </label>
              <label className="shop-sort">
                <span>排序</span>
                <select
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(event.target.value as 'default' | 'price-asc' | 'price-desc')
                  }
                >
                  <option value="default">按分类</option>
                  <option value="price-asc">价格从低到高</option>
                  <option value="price-desc">价格从高到低</option>
                </select>
              </label>
            </div>

            <div className="shop-filters" role="tablist" aria-label="奖励分类">
              <button
                type="button"
                role="tab"
                aria-selected={activeCat === 'all'}
                className={`shop-filter ${activeCat === 'all' ? 'active' : ''}`}
                onClick={() => setActiveCat('all')}
              >
                全部<em>{library.length}</em>
              </button>
              {REWARD_CATEGORY_ORDER.map((catKey) => {
                const cat = REWARD_CATEGORIES[catKey]
                const count = catCounts[catKey]
                return (
                  <button
                    key={catKey}
                    type="button"
                    role="tab"
                    aria-selected={activeCat === catKey}
                    className={`shop-filter tone-${cat.color} ${activeCat === catKey ? 'active' : ''}`}
                    onClick={() => setActiveCat(catKey)}
                  >
                    <span aria-hidden="true">{cat.emoji}</span>
                    {cat.label}
                    <em>{count}</em>
                  </button>
                )
              })}
            </div>

            <div className="shop-status-row">
              {(
                [
                  { key: 'all', label: '全部状态' },
                  { key: 'ready', label: '现在能换' },
                  { key: 'short', label: '再攒攒' },
                  { key: 'blocked', label: '暂不可换' }
                ] as const
              ).map((item) => {
                const count = library.filter((idea) => {
                  const state = rewardStateOf(idea)
                  if (item.key === 'ready') return !state.soldOut && !state.blocked && state.affordable
                  if (item.key === 'short') return !state.soldOut && !state.blocked && !state.affordable
                  if (item.key === 'blocked') return state.soldOut || state.blocked
                  return true
                }).length
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`shop-status ${stockFilter === item.key ? 'active' : ''}`}
                    onClick={() => setStockFilter(item.key)}
                  >
                    {item.label}
                    <em>{count}</em>
                  </button>
                )
              })}
              <p>筛出 {sortedLibrary.length} 件</p>
            </div>

            {redeemBlockedMsg && <div className="restriction-banner">⏰ {redeemBlockedMsg}</div>}

            {library.length === 0 ? (
              <div className="empty-card">奖励库还是空的，请家长在「家长模式 → 奖励库」里添加。</div>
            ) : sortedLibrary.length === 0 ? (
              <div className="empty-card shop-empty">
                <strong>没有符合条件的奖励</strong>
                <span>换个关键词，或把分类和状态切回「全部」。</span>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    setQuery('')
                    setActiveCat('all')
                    setStockFilter('all')
                  }}
                >
                  清空筛选
                </button>
              </div>
            ) : sortBy === 'default' ? (
              <div className="shop-groups">
                {REWARD_CATEGORY_ORDER.map((catKey) => {
                  if (activeCat !== 'all' && activeCat !== catKey) return null
                  const cat = REWARD_CATEGORIES[catKey]
                  const items = filteredLibrary
                    .filter((idea) => (idea.category ?? rewardCategoryOf(idea.cost)) === catKey)
                    .sort((a, b) => a.cost - b.cost)
                  if (items.length === 0) return null
                  return (
                    <div key={catKey} className="shop-group">
                      {activeCat === 'all' && (
                        <div className="shop-group-title">
                          <span className="shop-group-emoji" aria-hidden="true">
                            {cat.emoji}
                          </span>
                          <strong>{cat.label}</strong>
                          <small>
                            {cat.min}
                            {cat.max === Infinity ? '+' : `-${cat.max}`} 枚
                          </small>
                          <em>{items.length} 件</em>
                        </div>
                      )}
                      <div className="shop-grid">{items.map(renderRewardCard)}</div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="shop-groups">
                <div className="shop-group">
                  <div className="shop-group-title">
                    <span className="shop-group-emoji" aria-hidden="true">
                      💰
                    </span>
                    <strong>{sortBy === 'price-asc' ? '价格从低到高' : '价格从高到低'}</strong>
                    <em>{sortedLibrary.length} 件</em>
                  </div>
                  <div className="shop-grid">{sortedLibrary.map(renderRewardCard)}</div>
                </div>
              </div>
            )}
          </section>

          {!query.trim() && stockFilter === 'all' && sortBy === 'default' && (
          <section className="shop-shelf card companion-shelf">
            <div className="shop-shelf-head">
              <div>
                <h3>养成小屋</h3>
                <p>领养一只小宠物或种一棵植物，每天打卡陪它一起长大</p>
              </div>
            </div>
            <div className="shop-groups">
              {(['pet', 'plant'] as const).map((kind) => {
                const species = COMPANION_SPECIES.filter((s) => s.kind === kind)
                if (species.length === 0) return null
                return (
                  <div key={kind} className="shop-group">
                    <div className="shop-group-title">
                      <span className="shop-group-emoji" aria-hidden="true">
                        {kind === 'pet' ? '🐾' : '🌱'}
                      </span>
                      <strong>{kind === 'pet' ? '宠物' : '植物'}</strong>
                    </div>
                    <div className="shop-grid">
                      {species.map((sp) => {
                        const affordable = stats.balance >= sp.cost
                        const owned = (data.pets ?? []).filter(
                          (p) => p.childId === activeChild.id && p.speciesId === sp.id
                        ).length
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            data-testid={`adopt-${sp.id}`}
                            className={`shop-item ${affordable ? '' : 'locked'}`}
                            onClick={async () => {
                              if (redeemBlockedMsg) {
                                actions.showToast(redeemBlockedMsg)
                                return
                              }
                              if (!affordable) {
                                actions.showToast(`勋章还差 ${sp.cost - stats.balance} 枚，先攒一攒再来吧`)
                                return
                              }
                              const ok = await confirm({
                                title: `确认让 ${activeChild.avatar} ${activeChild.name} 领养？`,
                                message: `领养${sp.name}（${sp.stages.length} 个成长阶段）`,
                                detail: `本次消耗 🏅 ${sp.cost} 枚，当前余额 ${stats.balance} 枚，领养后剩余 ${Math.max(
                                  0,
                                  stats.balance - sp.cost
                                )} 枚。`,
                                confirmText: '确认领养',
                                cancelText: '再想想',
                                tone: 'success',
                                icon: sp.stages[sp.stages.length - 1].emoji
                              })
                              if (!ok) return
                              actions.adoptCompanion(sp.id)
                              // 领养成功先让它自己报个到，孩子的第一印象就是"它会说话"
                              const role = roleOfSpecies(sp.id) as Exclude<VoiceRole, 'sprout'>
                              void speakCompanionLine({
                                speciesId: sp.id,
                                stageIndex: 0,
                                stageCount: sp.stages.length,
                                text: pickVoiceLine(SPECIES_VOICE_LINES[role].adopt, `${sp.id}:adopt`),
                                id: `pet.${sp.id}.adopt`,
                                kind: sp.kind,
                                settings: resolveSproutSettings(data.settings.sprout),
                                priority: 3,
                                delayMs: 200
                              })
                            }}
                          >
                            <div className="shop-item-top">
                              <span className="shop-item-emoji" aria-hidden="true">
                                {sp.stages[sp.stages.length - 1].emoji}
                              </span>
                              <span className="shop-item-tag">
                                {!affordable ? (
                                  <em className="tag-state">还差 {sp.cost - stats.balance} 枚</em>
                                ) : (
                                  <em className="tag-price">🏅 {sp.cost}</em>
                                )}
                              </span>
                            </div>
                            <div className="shop-item-body">
                              <strong>{sp.name}</strong>
                              <small>
                                {sp.stages.length} 个成长阶段
                                {owned > 0 ? ` · 已养 ${owned}` : ''}
                              </small>
                            </div>
                            <span className="shop-item-stock">
                              {affordable ? '点击领养' : '攒够勋章来领养'}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
          )}
        </main>
      </div>
        </>
      )}

      {pinOpen && (
        <PinGate
          title={
            pinPurpose === 'undo'
              ? '撤销这次兑换'
              : pinPurpose === 'use'
                ? '开始屏幕时间计时'
                : '开始游戏'
          }
          onClose={() => {
            setPinOpen(false)
            setUndoTarget(null)
            setUseTarget(null)
          }}
          onSuccess={() => {
            setPinOpen(false)
            if (pinPurpose === 'undo' && undoTarget) {
              actions.undoRedeem(undoTarget.id)
              setUndoTarget(null)
              return
            }
            if (pinPurpose === 'use' && useTarget) {
              actions.useVoucher(useTarget.id)
              setUseTarget(null)
              return
            }
            if (pinPurpose === 'play' && useTarget) {
              if (actions.startGame(useTarget.id)) setPlayingId(useTarget.id)
              setUseTarget(null)
            }
          }}
        />
      )}

      {formOpen && (
        <Modal
          title="登记一次勋章兑换"
          onClose={() => setFormOpen(false)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setFormOpen(false)}>
                取消
              </button>
              <button
                type="button"
                data-testid="redeem-confirm"
                className="btn btn-primary"
                onClick={submit}
              >
                确认兑换
              </button>
            </>
          }
        >
          <div className="redeem-child-strip">
            <span className="redeem-child-avatar" aria-hidden="true">
              {activeChild.avatar}
            </span>
            <div className="redeem-child-body">
              <span className="redeem-child-label">正在为谁兑换</span>
              <strong>
                {activeChild.name}
                <small>（当前孩子）</small>
              </strong>
            </div>
            <em>🏅 {stats.balance} 枚可用</em>
          </div>

          <div className="game-redeem-card">
            <span className="game-redeem-emoji" aria-hidden="true">
              {type === 'game' ? gameMeta?.emoji ?? '🎮' : type === 'screen' ? deviceEmoji(device) : '🎁'}
            </span>
            <div className="game-redeem-body">
              <strong>{reward || '奖励'}</strong>
              <p>
                {type === 'screen'
                  ? `${device || '屏幕设备'} · ${minutes} 分钟 · 兑换后立即开始`
                  : type === 'game'
                    ? `${gameMeta?.name ?? '内置游戏'} · ${
                        playMode === 'rounds' ? `${plays} 局` : `${minutes} 分钟`
                      } · 兑换后立即开始`
                    : '实物 / 活动奖励'}
              </p>
            </div>
            <em>🏅 {cost}</em>
          </div>

          <div className="form-field">
            <label htmlFor="redeem-date">兑现日期</label>
            <input id="redeem-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>

          <div className="form-field">
            <label htmlFor="redeem-note">备注（可选）</label>
            <input
              id="redeem-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：周末兑现"
            />
          </div>
          <p className="form-hint">
            当前余额 {stats.balance} 枚，兑换后剩余 {Math.max(0, stats.balance - Number(cost || 0))} 枚。
            {type === 'screen' && ' 确认后会立即开始倒计时，快到时间和到点都会提醒。'}
            {type === 'game' && ' 确认后会立即打开游戏；时间模式会马上开始倒计时。'}
          </p>
        </Modal>
      )}

      {playingId && (
        <GamePlayModal redemptionId={playingId} onClose={() => setPlayingId(null)} />
      )}
    </div>
  )
}
