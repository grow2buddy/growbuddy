import { useEffect, useMemo, useState } from 'react'
import { useApp } from '../store'
import { balanceOf, screenVoucherSummary } from '../lib/badges'
import type { GamePlayMode, RewardCategory, RewardType } from '@shared/types'
import {
  deviceEmoji,
  REWARD_CATEGORIES,
  REWARD_CATEGORY_ORDER,
  rewardCategoryOf,
  STOCK_RESET_LABEL
} from '../lib/constants'
import { addDays, formatCN, monthKey, startOfWeek, todayKey } from '../lib/date'
import {
  getRewardStock,
  isRewardDayBlocked,
  isRewardSeasonBlocked,
  isRewardSoldOut
} from '../lib/rewards'
import { redeemRestriction } from '../lib/redeem'
import { formatRemaining, timerProgress, timerRemainingMs } from '../lib/timer'
import { getGameMeta } from '../lib/games/catalog'
import { gameEmoji, gameRewardSummary } from '../lib/games/labels'
import Modal from './Modal'
import PinGate from './PinGate'
import GamePlayModal from './game/GamePlayModal'
import { COMPANION_SPECIES, getSpecies } from '../lib/pets/catalog'

export default function RewardsPage() {
  const { data, activeChild, actions } = useApp()
  const [pinOpen, setPinOpen] = useState(false)
  const [pinPurpose, setPinPurpose] = useState<'redeem' | 'undo' | 'use' | 'play'>('redeem')
  const [undoTarget, setUndoTarget] = useState<{ id: string; reward: string } | null>(null)
  const [useTarget, setUseTarget] = useState<{ id: string; label: string } | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [unlocked, setUnlocked] = useState(false)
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
  const [now, setNow] = useState(Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  if (!data || !activeChild) return null

  const stats = balanceOf(data, activeChild.id)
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

  const openForm = () => {
    if (unlocked) {
      setFormOpen(true)
      return
    }
    setPinPurpose('redeem')
    setPinOpen(true)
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
    openForm()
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

  const submit = () => {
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
    const id = actions.redeem({
      reward: reward.trim(),
      cost: Number(cost),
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

  return (
    <div className="rewards shop">
      <header className="shop-header card">
        <div className="shop-title">
          <span className="shop-title-emoji" aria-hidden="true">
            🛒
          </span>
          <div>
            <h2>商店</h2>
            <p>用攒下的勋章，换一个小心愿吧</p>
          </div>
        </div>
        <div className="shop-balance-pill">
          <span className="sbp-medal" aria-hidden="true">
            🏅
          </span>
          <strong>{stats.balance}</strong>
          <span>枚可用</span>
        </div>
      </header>

      <div className="shop-layout">
        <aside className="shop-sidebar">
          <section className="wallet-card card">
            <p className="wallet-kicker">
              {activeChild.avatar} {activeChild.name} 的钱包
            </p>
            <div className="wallet-number">
              <span className="wallet-medal" aria-hidden="true">
                🏅
              </span>
              <strong>{stats.balance}</strong>
              <span>枚</span>
            </div>
            <p className="wallet-tip">
              {stats.balance > 0 ? '和爸爸妈妈商量一下，想要兑换什么奖励呢？' : '勋章不够啦，继续打卡就能攒到新的勋章！'}
            </p>
            <div className="wallet-stats">
              <div className="wallet-stat">
                <span>累计获得</span>
                <strong>{stats.earned}</strong>
              </div>
              <div className="wallet-stat">
                <span>本周</span>
                <strong>{earnedThisWeek}</strong>
              </div>
              <div className="wallet-stat">
                <span>本月</span>
                <strong>{earnedThisMonth}</strong>
              </div>
              {stats.adjusted !== 0 && (
                <div className="wallet-stat">
                  <span>家长调整</span>
                  <strong className={stats.adjusted > 0 ? 'stat-plus' : 'stat-minus'}>
                    {stats.adjusted > 0 ? `+${stats.adjusted}` : stats.adjusted}
                  </strong>
                </div>
              )}
              <div className="wallet-stat">
                <span>已经兑换</span>
                <strong>{stats.spent}</strong>
              </div>
            </div>
            <button type="button" className="btn btn-primary wallet-register" onClick={openForm}>
              家长登记兑换
            </button>
          </section>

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
        </aside>

        <main className="shop-main">
          <section className="shop-shelf card">
            <div className="shop-shelf-head">
              <div>
                <h3>商店货架</h3>
                <p>每枚勋章 = 一次心愿的小筹码</p>
              </div>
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

            {redeemBlockedMsg && <div className="restriction-banner">⏰ {redeemBlockedMsg}</div>}

            {library.length === 0 ? (
              <div className="empty-card">奖励库还是空的，请家长在「家长模式 → 奖励库」里添加。</div>
            ) : (
              <div className="shop-groups">
                {REWARD_CATEGORY_ORDER.map((catKey) => {
                  if (activeCat !== 'all' && activeCat !== catKey) return null
                  const cat = REWARD_CATEGORIES[catKey]
                  const items = library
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
                        </div>
                      )}
                      <div className="shop-grid">
                        {items.map((idea) => {
                          const soldOut = isRewardSoldOut(idea, today)
                          const seasonBlocked = isRewardSeasonBlocked(idea, today)
                          const dayBlocked = isRewardDayBlocked(idea, data.settings, today)
                          const blocked = seasonBlocked || dayBlocked
                          const affordable = stats.balance >= idea.cost
                          const remaining = getRewardStock(idea, today)
                          const stockLimited = remaining !== null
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
                          const blockedHint = seasonBlocked
                            ? seasonHint
                            : dayBlocked
                              ? dayHint
                              : ''
                          const itemCat = idea.category ?? rewardCategoryOf(idea.cost)
                          const className = [
                            'shop-item',
                            `tone-${REWARD_CATEGORIES[itemCat].color}`,
                            soldOut ? 'sold-out' : '',
                            blocked ? 'season-blocked' : '',
                            !soldOut && !blocked && !affordable ? 'locked' : ''
                          ]
                            .filter(Boolean)
                            .join(' ')
                          const subtitle =
                            idea.type === 'screen'
                              ? `${idea.device} ${idea.minutes} 分钟`
                              : idea.type === 'game'
                                ? gameRewardSummary(idea)
                                : REWARD_CATEGORIES[itemCat].label
                          return (
                            <button
                              key={idea.id}
                              type="button"
                              data-testid={`redeem-${idea.id}`}
                              className={className}
                              disabled={soldOut || blocked}
                              onClick={() => {
                                if (soldOut || blocked) return
                                pickReward(idea)
                              }}
                            >
                              <div className="shop-item-top">
                                <span className="shop-item-emoji" aria-hidden="true">
                                  {idea.emoji}
                                </span>
                                <span className="shop-item-tag">
                                  {blocked ? (
                                    <em className="tag-state">{blockedHint}开放</em>
                                  ) : soldOut ? (
                                    <em className="tag-state">
                                      {periodLabel ? `${periodLabel}已兑完` : '已兑完'}
                                    </em>
                                  ) : !affordable ? (
                                    <em className="tag-state">还差 {idea.cost - stats.balance} 枚</em>
                                  ) : (
                                    <em className="tag-price">🏅 {idea.cost}</em>
                                  )}
                                </span>
                              </div>
                              <div className="shop-item-body">
                                <strong>{idea.name}</strong>
                                <small>{subtitle}</small>
                              </div>
                              {stockLimited && !soldOut && !blocked && remaining !== null && (
                                <span className="shop-item-stock">
                                  {periodLabel ? `${periodLabel}剩 ` : '剩 '}
                                  {remaining}
                                </span>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>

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
                            onClick={() => {
                              if (redeemBlockedMsg) {
                                actions.showToast(redeemBlockedMsg)
                                return
                              }
                              actions.adoptCompanion(sp.id)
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
        </main>
      </div>

      <section className="section shop-history">
        <div className="section-head">
          <h3>兑换记录</h3>
          <p>共 {history.length} 次心愿达成</p>
        </div>
        {history.length === 0 ? (
          <div className="empty-card">还没有兑换记录。等勋章攒够了，来这里许下第一个心愿吧！</div>
        ) : (
          <ul className="history-list" data-testid="redemption-list">
            {history.map((item) => {
              const isScreen = item.type === 'screen'
              const isGame = item.type === 'game'
              const isCompanion = item.type === 'companion'
              const pending = isScreen && item.used === false
              const running = isScreen
                ? data.timers.find(
                    (timer) => timer.redemptionId === item.id && timer.status === 'running'
                  )
                : undefined
              const gameTotal = Math.max(1, item.plays ?? 1)
              const gamePlayed = Math.max(0, item.playsUsed ?? 0)
              const gameRemaining =
                item.playMode === 'rounds' ? Math.max(0, gameTotal - gamePlayed) : item.used ? 0 : 1
              const gameRunning = isGame
                ? data.timers.find(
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
              // 优先用奖励库条目的图标，找不到再按类型兜底
              const linkedReward = item.rewardId ? data.rewards.find((r) => r.id === item.rewardId) : undefined
              const companionSpecies = isCompanion && item.speciesId ? getSpecies(item.speciesId) : undefined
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
                      onClick={() => askUse({ id: item.id, label: `${item.device ?? '屏幕时间'} ${item.minutes ?? 0} 分钟` })}
                    >
                      开始计时
                    </button>
                  )}
                  {isGame && gameRemaining > 0 && (
                    <button
                      type="button"
                      className="history-use"
                      onClick={() => askPlay(item.id, gameStarted)}
                    >
                      {gameStarted ? '继续玩' : '开始游戏'}
                    </button>
                  )}
                  {canUndo && (
                    <button
                      type="button"
                      className="history-undo"
                      onClick={() => askUndo({ id: item.id, reward: item.reward })}
                    >
                      撤销
                    </button>
                  )}
                  <span className="history-cost">-{item.cost} 🏅</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {pinOpen && (
        <PinGate
          title={
            pinPurpose === 'undo'
              ? '撤销这次兑换'
              : pinPurpose === 'use'
                ? '开始屏幕时间计时'
                : pinPurpose === 'play'
                  ? '开始游戏'
                  : '家长验证'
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
              return
            }
            setUnlocked(true)
            setFormOpen(true)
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
          <div className="form-field">
            <label htmlFor="redeem-reward">奖励内容</label>
            <input
              id="redeem-reward"
              value={reward}
              onChange={(e) => setReward(e.target.value)}
              placeholder="例如：看一场电影 / 看电视"
              autoFocus
            />
          </div>

          <div className="form-row">
            <div className="form-field">
              <label htmlFor="redeem-type">奖励类型</label>
              {type === 'game' ? (
                <div id="redeem-type" className="game-type-readonly">
                  {gameMeta?.emoji ?? '🎮'} 内置游戏
                </div>
              ) : (
                <select
                  id="redeem-type"
                  value={type}
                  onChange={(e) => {
                    const next = e.target.value as 'item' | 'screen'
                    setType(next)
                    if (next === 'screen' && !device) setDevice('电视')
                  }}
                >
                  <option value="item">实物 / 活动奖励</option>
                  <option value="screen">屏幕时间</option>
                </select>
              )}
            </div>
            <div className="form-field">
              <label htmlFor="redeem-cost">需要勋章</label>
              <input
                id="redeem-cost"
                type="number"
                min={1}
                max={99}
                value={cost}
                onChange={(e) => setCost(Number(e.target.value))}
              />
            </div>
            <div className="form-field">
              <label htmlFor="redeem-date">兑现日期</label>
              <input id="redeem-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>

          {type === 'game' && (
            <div className="game-redeem-card">
              <span className="game-redeem-emoji" aria-hidden="true">
                {gameMeta?.emoji ?? '🎮'}
              </span>
              <div className="game-redeem-body">
                <strong>{gameMeta?.name ?? '内置游戏'}</strong>
                <p>{gameMeta?.description ?? '这个游戏暂不可用'}</p>
              </div>
              <em>{playMode === 'rounds' ? `${plays} 局` : `${minutes} 分钟`}</em>
            </div>
          )}

          {type === 'screen' && (
            <div className="form-row">
              <div className="form-field">
                <label htmlFor="redeem-device">设备</label>
                <input
                  id="redeem-device"
                  value={device}
                  maxLength={8}
                  onChange={(e) => setDevice(e.target.value)}
                  placeholder="例如：电视 / 平板 / 手机"
                />
              </div>
              <div className="form-field">
                <label htmlFor="redeem-minutes">单次时长（分钟）</label>
                <input
                  id="redeem-minutes"
                  type="number"
                  min={1}
                  max={240}
                  value={minutes}
                  onChange={(e) => setMinutes(Number(e.target.value))}
                />
              </div>
            </div>
          )}

          {(type === 'screen' || type === 'game') && (
            <label className="timer-start-toggle">
              <input
                type="checkbox"
                checked={startNow}
                onChange={(e) => setStartNow(e.target.checked)}
              />
              <span>
                <strong>
                  {type === 'game' ? '兑换后立即开始游戏' : '兑换后立即开始计时'}
                </strong>
                <em>
                  {type === 'game'
                    ? playMode === 'rounds'
                      ? '取消勾选会先生成一张待玩的游戏券'
                      : '取消勾选会先生成一张游戏时间券'
                    : '取消勾选会先生成一张待使用的屏幕时间券'}
                </em>
              </span>
            </label>
          )}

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
            {type === 'screen' &&
              (startNow
                ? ' 确认后会立即开始倒计时，快到时间和到点都会提醒。'
                : ' 屏幕时间会先生成待使用额度券，开始计时后才算用掉。')}
            {type === 'game' &&
              (startNow
                ? ' 确认后会立即打开游戏；时间模式会马上开始倒计时。'
                : ' 游戏券会先放进「我的游戏」，开始后才计时或扣局数。')}
          </p>
        </Modal>
      )}

      {playingId && (
        <GamePlayModal redemptionId={playingId} onClose={() => setPlayingId(null)} />
      )}
    </div>
  )
}
