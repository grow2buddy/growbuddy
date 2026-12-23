import { useEffect, useMemo, useState } from 'react'
import type { CompanionSpecies, Redemption, Reward, RewardCategory } from '@shared/types'
import { COMPANION_SPECIES } from '@shared/pets/catalog'
import { petAdoptBlockReason } from '@shared/sync/applyPetOp'
import { petSpriteFile } from '@renderer/lib/pets/sprites'
import {
  getRewardStock,
  isRewardSeasonBlocked,
  redeemRestriction
} from '@shared/rewards'
import {
  redemptionBlockReason,
  rewardSummaryText,
  type RedemptionContext
} from '@shared/sync/applyRedemptionOp'
import { medalBalanceOf } from '@shared/habits'
import { starEnergyBalance } from '@shared/starEnergy'
import {
  ADJUST_QUICK_AMOUNTS,
  summarizeManualAdjustments
} from '@shared/medalAdjust'
import {
  MEDAL_ADJUST_MAX_AMOUNT,
  MEDAL_ADJUST_REASON_LIMIT
} from '@shared/sync/applyMedalAdjustOp'
import { startOfWeek } from '@shared/date'
import Sheet from '../components/Sheet'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import { syncEngine, useMobileStore } from '../lib/store'
import { celebrateFeedback, tapFeedback } from '../lib/native'
import { dayLabel, formatTime, todayKey } from '../lib/format'

const CATEGORY_LABEL: Record<RewardCategory, { label: string; emoji: string }> = {
  small: { label: '小确幸', emoji: '🍬' },
  medium: { label: '小惊喜', emoji: '🎈' },
  large: { label: '大心愿', emoji: '🏆' }
}

const STOCK_RESET_LABEL = {
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
} as const

type CategoryFilter = 'all' | RewardCategory

function categoryOf(cost: number): RewardCategory {
  const value = Math.max(1, Math.round(Number(cost) || 1))
  if (value <= 3) return 'small'
  if (value <= 8) return 'medium'
  return 'large'
}

function typeLabel(record: Redemption): string {
  if (record.type === 'screen') {
    return `${record.device ?? '屏幕'} ${record.minutes ?? 0} 分钟`
  }
  if (record.type === 'game') return '内置游戏'
  if (record.type === 'companion') return '养成物'
  return '实物 / 活动'
}

function SpeciesThumb({ species }: { species: CompanionSpecies }) {
  const url = petSpriteFile(species.id, 0)
  const [broken, setBroken] = useState(false)
  if (!url || broken) {
    return (
      <span className="redeem-emoji" aria-hidden="true">
        {species.stages[0]?.emoji ?? '🐾'}
      </span>
    )
  }
  return (
    <span className="redeem-emoji" aria-hidden="true">
      <img src={url} alt="" onError={() => setBroken(true)} />
    </span>
  )
}

export default function BadgesScreen() {  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [filter, setFilter] = useState<CategoryFilter>('all')
  const [view, setView] = useState<'shop' | 'records' | 'adopt'>('shop')
  const [selected, setSelected] = useState<Reward | null>(null)
  const [adoptSpecies, setAdoptSpecies] = useState<CompanionSpecies | null>(null)
  const [adoptBusy, setAdoptBusy] = useState(false)
  const [adoptError, setAdoptError] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [success, setSuccess] = useState<string | null>(null)
  const [now, setNow] = useState(() => new Date())
  const [adjustOpen, setAdjustOpen] = useState(false)
  const [adjustMode, setAdjustMode] = useState<'plus' | 'minus'>('plus')
  const [adjustAmount, setAdjustAmount] = useState(1)
  const [adjustReason, setAdjustReason] = useState('')
  const [adjustError, setAdjustError] = useState<string | null>(null)
  const [adjustBusy, setAdjustBusy] = useState(false)

  // 兑换时段（工作日 18:00 之后等）会随时间变化，每隔半分钟重算一次
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!success) return
    const timer = window.setTimeout(() => setSuccess(null), 6000)
    return () => window.clearTimeout(timer)
  }, [success])

  const child = parts?.meta.children.find((item) => item.id === childId) ?? null
  const rewards = useMemo(
    () => (parts?.meta.rewards ?? []).filter((item) => !item.archived),
    [parts]
  )
  // 家长常用的奖励 / 扣减原因：与电脑端家长中心共用同一份统计口径
  const adjustSummary = useMemo(
    () => summarizeManualAdjustments(parts?.medalAdjustments ?? []),
    [parts?.medalAdjustments]
  )
  const adjustSuggestions = adjustMode === 'plus' ? adjustSummary.plus : adjustSummary.minus
  const today = todayKey()

  const balance = childId
    ? medalBalanceOf(
        parts?.awards ?? [],
        parts?.medalAdjustments ?? [],
        parts?.redemptions ?? [],
        childId
      )
    : 0
  const starBalance = childId
    ? starEnergyBalance(parts?.starEnergy?.states ?? [], childId)
    : 0

  const childAwards = (parts?.awards ?? []).filter((award) => award.childId === childId)
  const earned = childAwards.reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const weekStart = startOfWeek(today)
  const weekEarned = childAwards
    .filter((award) => award.date >= weekStart)
    .reduce((sum, award) => sum + (award.medals ?? 1), 0)
  const records = (parts?.redemptions ?? [])
    .filter((record) => record.childId === childId)
    .sort((left, right) => right.at.localeCompare(left.at))
  const spent = records.reduce((sum, record) => sum + record.cost, 0)
  const rewardById = new Map(rewards.map((reward) => [reward.id, reward]))

  const ctx: RedemptionContext | null =
    parts && childId
      ? {
          children: parts.meta.children,
          rewards: parts.meta.rewards ?? [],
          redemptions: parts.redemptions,
          awards: parts.awards,
          medalAdjustments: parts.medalAdjustments,
          timers: parts.timers,
          settings: parts.meta.settings
        }
      : null

  const restriction = parts ? redeemRestriction(parts.meta.settings, now) : null

  const cards = useMemo(() => {
    if (!ctx || !childId) return []
    const items = rewards.map((reward) => {
      const baseReason = redemptionBlockReason(ctx, reward, childId, today, now)
      const starCost = Math.round(Number(reward.starCost) || 0)
      const starShort = starCost > 0 ? Math.max(0, starCost - starBalance) : 0
      // 星能缺口在本地预检提示；余额最终以电脑端裁决为准
      const reason =
        starShort > 0
          ? baseReason
            ? `${baseReason}；还差 ${starShort} ⭐`
            : `还差 ${starShort} ⭐`
          : baseReason
      return {
        reward,
        category: reward.category ?? categoryOf(reward.cost),
        reason,
        starCost,
        starShort,
        stock: getRewardStock(reward, today),
        seasonBlocked: isRewardSeasonBlocked(reward, today)
      }
    })
    return items.sort((left, right) => {
      const leftReady = left.reason ? 1 : 0
      const rightReady = right.reason ? 1 : 0
      if (leftReady !== rightReady) return leftReady - rightReady
      return left.reward.cost - right.reward.cost
    })
  }, [ctx, childId, rewards, today, now, starBalance])

  const visibleCards = cards.filter((card) => filter === 'all' || card.category === filter)

  if (!parts || !child) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" hint="等电脑同步完成后就能看到勋章和奖励" />
      </div>
    )
  }

  const openSheet = (reward: Reward) => {
    tapFeedback()
    setSelected(reward)
    setNote('')
    setError(null)
  }

  const openAdopt = (species: CompanionSpecies) => {
    tapFeedback()
    setAdoptSpecies(species)
    setAdoptError(null)
  }

  const submitAdopt = async () => {
    if (!adoptSpecies) return
    setAdoptBusy(true)
    setAdoptError(null)
    const result = await syncEngine.adoptCompanion(adoptSpecies.id)
    setAdoptBusy(false)
    if (!result.ok) {
      setAdoptError(result.error ?? '领养失败，请稍后再试')
      return
    }
    setSuccess(`领养了${adoptSpecies.name}，去「养成」页看看它吧！`)
    setAdoptSpecies(null)
    celebrateFeedback()
    void syncEngine.sync()
  }

  const submit = async () => {
    if (!selected) return
    setSubmitting(true)
    setError(null)
    const result = await syncEngine.redeemReward({ rewardId: selected.id, note })
    setSubmitting(false)
    if (!result.ok) {
      setError(result.error ?? '兑换失败，请稍后再试')
      return
    }
    setSuccess(
      selected.type === 'screen'
        ? state.desktopOnline
          ? `已兑换「${selected.name}」，电脑端已开始计时`
          : `已兑换「${selected.name}」，电脑连上后会自动开始计时`
        : `已兑换「${selected.name}」，找爸爸妈妈兑现吧`
    )
    setSelected(null)
    celebrateFeedback()
    void syncEngine.sync()
  }

  const openAdjust = () => {
    tapFeedback()
    setAdjustMode('plus')
    // 沿用上次家长调整的方向与数量，连着记几条同类记录时少点两下
    const last = adjustSummary.last
    setAdjustAmount(last && last.amount > 0 ? Math.min(Math.abs(last.amount), MEDAL_ADJUST_MAX_AMOUNT) : 1)
    setAdjustReason('')
    setAdjustError(null)
    setAdjustOpen(true)
  }

  const switchAdjustMode = (mode: 'plus' | 'minus') => {
    tapFeedback()
    setAdjustMode(mode)
    setAdjustError(null)
  }

  const pickAdjustAmount = (amount: number) => {
    tapFeedback()
    setAdjustAmount(Math.min(Math.max(1, amount), MEDAL_ADJUST_MAX_AMOUNT))
  }

  const stepAdjustAmount = (delta: number) => {
    setAdjustAmount((current) =>
      Math.min(Math.max(1, current + delta), MEDAL_ADJUST_MAX_AMOUNT)
    )
  }

  const submitAdjust = async () => {
    const amount = adjustMode === 'minus' ? -adjustAmount : adjustAmount
    const reason = adjustReason.trim()
    setAdjustBusy(true)
    setAdjustError(null)
    const result = await syncEngine.adjustMedals({ amount, reason })
    setAdjustBusy(false)
    if (!result.ok) {
      setAdjustError(result.error ?? '调整失败，请稍后再试')
      return
    }
    setAdjustOpen(false)
    setSuccess(
      amount > 0
        ? `已奖励 ${child.name} ${amount} 枚勋章：${reason}`
        : `已扣减 ${child.name} ${Math.abs(amount)} 枚勋章：${reason}`
    )
    celebrateFeedback()
    void syncEngine.sync()
  }

  // 扣减超过余额会被拦下，这里只保证预览不会出现负勋章
  const adjustAfter = Math.max(
    0,
    balance + (adjustMode === 'minus' ? -adjustAmount : adjustAmount)
  )

  return (
    <div className="screen badges-screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">勋章</p>
          <h1 className="screen-title">我的勋章</h1>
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

      <section className="medal-hero card">
        <div className="medal-hero-top">
          <div className="medal-hero-balance">
            <span className="medal-hero-medal" aria-hidden="true">
              🏅
            </span>
            <div>
              <strong>{balance}</strong>
              <span>枚勋章可用</span>
            </div>
          </div>
          <p className="medal-hero-tip">
            {balance > 0 ? '挑一个喜欢的奖励，点一下就能换' : '先去打卡攒勋章，攒够了就能换'}
          </p>
        </div>
        <div className="medal-hero-stats">
          <div>
            <strong>{earned}</strong>
            <span>累计获得</span>
          </div>
          <div>
            <strong className="plus">+{weekEarned}</strong>
            <span>本周新增</span>
          </div>
          <div>
            <strong>{spent}</strong>
            <span>已经兑换</span>
          </div>
        </div>
        <button type="button" className="medal-adjust-entry" onClick={openAdjust}>
          <span className="medal-adjust-icon" aria-hidden="true">
            🎁
          </span>
          <span className="medal-adjust-text">
            <strong>家长：加减勋章</strong>
            <small>表现好奖励几枚，说好的扣几枚，都会记到电脑上</small>
          </span>
          <span className="medal-adjust-arrow" aria-hidden="true">
            ›
          </span>
        </button>
      </section>

      {success && (
        <section className="redeem-success" role="status">
          <span aria-hidden="true">🎉</span>
          <strong>{success}</strong>
          <button type="button" onClick={() => setSuccess(null)} aria-label="关闭提示">
            ✕
          </button>
        </section>
      )}

      {restriction && <p className="banner warn">{restriction}</p>}
      {state.error && <p className="banner warn">{state.error}</p>}

      <div className="segmented">
        <button
          type="button"
          className={view === 'shop' ? 'active' : ''}
          onClick={() => setView('shop')}
        >
          兑换奖励
        </button>
        <button
          type="button"
          className={view === 'records' ? 'active' : ''}
          onClick={() => setView('records')}
        >
          兑换记录 {records.length > 0 ? `(${records.length})` : ''}
        </button>
        <button
          type="button"
          className={view === 'adopt' ? 'active' : ''}
          onClick={() => setView('adopt')}
        >
          养成小屋
        </button>
      </div>

      {view === 'adopt' ? (
        <>
          <p className="badges-footnote">领养会用勋章兑换，重复点击不会重复扣；已领养的也能再领一只。</p>
          <div className="redeem-grid">
            {COMPANION_SPECIES.map((species) => {
              const owned = (parts.pets.pets ?? []).filter(
                (pet) => pet.childId === childId && pet.speciesId === species.id
              ).length
              const reason = petAdoptBlockReason(
                {
                  children: parts.meta.children,
                  pets: parts.pets.pets,
                  redemptions: parts.redemptions,
                  awards: parts.awards,
                  medalAdjustments: parts.medalAdjustments
                },
                child.id,
                species.id
              )
              return (
                <article key={species.id} className={`redeem-card card${reason ? ' is-locked' : ''}`}>
                  <SpeciesThumb species={species} />
                  <div className="redeem-main">
                    <div className="redeem-title">
                      <strong>{species.name}</strong>
                      <span className={`redeem-tag tag-${species.kind === 'plant' ? 'small' : 'medium'}`}>
                        {species.kind === 'plant' ? '植物' : '伙伴'}
                      </span>
                    </div>
                    <p className="redeem-sub">
                      {species.kind === 'plant'
                        ? `${species.stages.length} 个生长阶段，浇水施肥慢慢长大`
                        : `${species.stages.length} 个成长阶段，打卡照顾陪它长大`}
                    </p>
                    <div className="redeem-meta">
                      <span className="redeem-cost">🏅 {species.cost}</span>
                      {owned > 0 && <span className="redeem-stock">已领养 {owned} 只</span>}
                    </div>
                    {reason ? <p className="redeem-reason">{reason}</p> : <p className="redeem-ready">现在就能领养</p>}
                  </div>
                  <button
                    type="button"
                    className="redeem-action"
                    disabled={Boolean(reason)}
                    onClick={() => openAdopt(species)}
                  >
                    {reason ? '暂不可领' : '领养'}
                  </button>
                </article>
              )
            })}
          </div>
        </>
      ) : view === 'shop' ? (
        <>
          <div className="chip-row scroll medal-filter">
            <button
              type="button"
              className={`chip ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              全部 {rewards.length}
            </button>
            {(Object.keys(CATEGORY_LABEL) as RewardCategory[]).map((key) => (
              <button
                key={key}
                type="button"
                className={`chip ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {CATEGORY_LABEL[key].emoji} {CATEGORY_LABEL[key].label}
              </button>
            ))}
          </div>

          {rewards.length === 0 ? (
            <EmptyState
              emoji="🎁"
              title="奖励货架还空着"
              hint="请家长在电脑端的奖励库里添加奖励"
            />
          ) : visibleCards.length === 0 ? (
            <EmptyState emoji="🧺" title="这个分类下还没有奖励" hint="换个分类看看吧" />
          ) : (
            <div className="redeem-grid">
              {visibleCards.map(({ reward, category, reason, stock, starCost }) => {
                // 兑换时段限制已经在顶部横幅说明，卡片上不再重复整句
                const cardReason =
                  reason && restriction && reason === restriction ? '现在不在兑换时段' : reason
                return (
                  <article
                    key={reward.id}
                    className={`redeem-card card${reason ? ' is-locked' : ''}`}
                  >
                    <span className="redeem-emoji" aria-hidden="true">
                      {reward.emoji || '🎁'}
                    </span>
                    <div className="redeem-main">
                      <div className="redeem-title">
                        <strong>{reward.name}</strong>
                        <span className={`redeem-tag tag-${category}`}>
                          {CATEGORY_LABEL[category].label}
                        </span>
                      </div>
                      <p className="redeem-sub">{rewardSummaryText(reward)}</p>
                      <div className="redeem-meta">
                        {reward.cost > 0 && <span className="redeem-cost">🏅 {reward.cost}</span>}
                        {starCost > 0 && <span className="redeem-cost">⭐ {starCost}</span>}
                        {stock !== null && (
                          <span className={`redeem-stock${stock <= 0 ? ' is-empty' : ''}`}>
                            {stock > 0 ? `剩 ${stock} 次` : '已兑完'}
                          </span>
                        )}
                        {reward.stockReset && reward.stockLimit ? (
                          <span className="redeem-reset">
                            {STOCK_RESET_LABEL[reward.stockReset]}重置
                          </span>
                        ) : null}
                      </div>
                      {cardReason ? (
                        <p className="redeem-reason">{cardReason}</p>
                      ) : (
                        <p className="redeem-ready">现在就能兑换</p>
                      )}
                    </div>
                    <button
                      type="button"
                      className="redeem-action"
                      disabled={Boolean(reason)}
                      onClick={() => openSheet(reward)}
                    >
                      {reason ? '暂不可兑' : '兑换'}
                    </button>
                  </article>
                )
              })}
            </div>
          )}

          <p className="badges-footnote">
            兑换会记到电脑端，实物奖励找爸爸妈妈兑现；屏幕时间兑换后会立即开始计时。
          </p>
        </>
      ) : records.length === 0 ? (
        <EmptyState emoji="🧾" title="还没有兑换记录" hint="换到的奖励会按时间排在这里" />
      ) : (
        <ul className="redeem-records card">
          {records.slice(0, 60).map((record) => (
            <li key={record.id}>
              <span className="record-emoji" aria-hidden="true">
                {record.rewardId ? rewardById.get(record.rewardId)?.emoji ?? '🎁' : '🎁'}
              </span>
              <div className="record-body">
                <strong>{record.reward}</strong>
                <small>
                  {dayLabel(record.date)} {formatTime(record.at)} · {typeLabel(record)}
                </small>
                {record.note ? <em>{record.note}</em> : null}
              </div>
              <span className="record-cost">-{record.cost} 枚</span>
            </li>
          ))}
        </ul>
      )}

      <Sheet open={Boolean(adoptSpecies)} title="确认领养" onClose={() => setAdoptSpecies(null)}>
        {adoptSpecies && (
          <div className="redeem-sheet">
            <div className="redeem-sheet-hero">
              <span aria-hidden="true">{adoptSpecies.stages[0]?.emoji ?? '🐾'}</span>
              <strong>{adoptSpecies.name}</strong>
              <p>领养后去「养成」页打卡照顾，它会一点点长大。</p>
            </div>
            <div className="redeem-sheet-balance">
              <div>
                <span>现在</span>
                <strong>🏅 {balance}</strong>
              </div>
              <span className="redeem-arrow" aria-hidden="true">
                →
              </span>
              <div>
                <span>领养后</span>
                <strong>🏅 {Math.max(0, balance - adoptSpecies.cost)}</strong>
              </div>
            </div>
            <p className="redeem-sheet-hint">
              {state.desktopOnline
                ? '提交后电脑端会立即记账，两边的勋章余额保持一致。'
                : '会先记在手机里，电脑上线后自动同步过去。'}
            </p>
            {adoptError && <p className="field-error">{adoptError}</p>}
            <button
              type="button"
              className="btn btn-primary"
              disabled={adoptBusy}
              onClick={() => void submitAdopt()}
            >
              {adoptBusy ? '正在领养…' : `确认领养 · 🏅 ${adoptSpecies.cost}`}
            </button>
          </div>
        )}
      </Sheet>

      <Sheet open={Boolean(selected)} title="确认兑换" onClose={() => setSelected(null)}>
        {selected && (() => {
          const starCost = Math.round(Number(selected.starCost) || 0)
          const priceParts: string[] = []
          if (selected.cost > 0) priceParts.push(`🏅 ${selected.cost}`)
          if (starCost > 0) priceParts.push(`⭐ ${starCost}`)
          return (
            <div className="redeem-sheet">
              <div className="redeem-sheet-hero">
                <span aria-hidden="true">{selected.emoji || '🎁'}</span>
                <strong>{selected.name}</strong>
                <p>{rewardSummaryText(selected)}</p>
              </div>
              <div className="redeem-sheet-balance">
                <div>
                  <span>现在</span>
                  <strong>🏅 {balance}</strong>
                </div>
                <span className="redeem-arrow" aria-hidden="true">
                  →
                </span>
                <div>
                  <span>兑换后</span>
                  <strong>🏅 {Math.max(0, balance - selected.cost)}</strong>
                </div>
              </div>
              {starCost > 0 && (
                <div className="redeem-sheet-balance">
                  <div>
                    <span>现在</span>
                    <strong>⭐ {starBalance}</strong>
                  </div>
                  <span className="redeem-arrow" aria-hidden="true">
                    →
                  </span>
                  <div>
                    <span>兑换后</span>
                    <strong>⭐ {Math.max(0, starBalance - starCost)}</strong>
                  </div>
                </div>
              )}
            {selected.type === 'screen' && (
              <p className="redeem-sheet-hint">
                {state.desktopOnline
                  ? `确认后电脑端会立即开始 ${selected.minutes ?? 0} 分钟计时，快到时间会提醒。`
                  : '确认后会先记在手机里，电脑上线后自动开始计时。'}
              </p>
            )}
            <label className="field">
              <span>想说的话（可选）</span>
              <input
                type="text"
                value={note}
                onChange={(event) => setNote(event.target.value.slice(0, 40))}
                placeholder="比如：留到周末再用"
              />
            </label>
            {error && <p className="field-error">{error}</p>}
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => void submit()}
            >
              {submitting ? '正在兑换…' : `确认兑换 · ${priceParts.join(' + ')}`}
            </button>
          </div>
          )
        })()}
      </Sheet>

      <Sheet open={adjustOpen} title="调整勋章" onClose={() => setAdjustOpen(false)}>
        <div className="adjust-sheet">
          <div className="redeem-sheet-hero">
            <span aria-hidden="true">{adjustMode === 'plus' ? '🏅' : '🧾'}</span>
            <strong>{child.name}</strong>
            <p>家长操作，会记一条调整记录同步到电脑端</p>
          </div>

          <div className="segmented small">
            <button
              type="button"
              className={adjustMode === 'plus' ? 'active' : ''}
              onClick={() => switchAdjustMode('plus')}
            >
              奖励勋章
            </button>
            <button
              type="button"
              className={adjustMode === 'minus' ? 'active' : ''}
              onClick={() => switchAdjustMode('minus')}
            >
              扣减勋章
            </button>
          </div>

          <div className="adjust-amount">
            <button
              type="button"
              className="adjust-step"
              aria-label="减少一枚"
              onClick={() => stepAdjustAmount(-1)}
            >
              −
            </button>
            <div className="adjust-amount-value">
              <strong>{adjustAmount}</strong>
              <span>枚</span>
            </div>
            <button
              type="button"
              className="adjust-step"
              aria-label="增加一枚"
              onClick={() => stepAdjustAmount(1)}
            >
              +
            </button>
          </div>

          <div className="chip-row adjust-quick">
            {ADJUST_QUICK_AMOUNTS.map((amount) => (
              <button
                key={amount}
                type="button"
                className={`chip ${adjustAmount === amount ? 'active' : ''}`}
                onClick={() => pickAdjustAmount(amount)}
              >
                {amount} 枚
              </button>
            ))}
          </div>

          {adjustSuggestions.length > 0 && (
            <>
              <p className="adjust-label">{adjustMode === 'plus' ? '常奖励的原因' : '常扣减的原因'}</p>
              <div className="chip-row scroll adjust-reasons">
                {adjustSuggestions.map((item) => (
                  <button
                    key={item.reason}
                    type="button"
                    className={`chip ghost ${adjustReason === item.reason ? 'active' : ''}`}
                    onClick={() => {
                      tapFeedback()
                      setAdjustReason(item.reason)
                      if (item.amount > 1) pickAdjustAmount(item.amount)
                    }}
                  >
                    {item.reason}
                  </button>
                ))}
              </div>
            </>
          )}

          <label className="field">
            <span>原因（会记录在案）</span>
            <input
              type="text"
              value={adjustReason}
              maxLength={MEDAL_ADJUST_REASON_LIMIT}
              onChange={(event) => setAdjustReason(event.target.value)}
              placeholder={adjustMode === 'plus' ? '比如：主动帮奶奶拎菜' : '比如：说好的时间没关电视'}
            />
          </label>

          <div className="redeem-sheet-balance">
            <div>
              <span>现在</span>
              <strong>🏅 {balance}</strong>
            </div>
            <span className="redeem-arrow" aria-hidden="true">
              →
            </span>
            <div>
              <span>调整后</span>
              <strong className={adjustMode === 'minus' ? 'is-minus' : 'is-plus'}>
                🏅 {adjustAfter}
              </strong>
            </div>
          </div>

          <p className="redeem-sheet-hint">
            {state.desktopOnline
              ? '提交后电脑端会立即记账，两边的勋章余额保持一致。'
              : '会先记在手机里，电脑上线后自动同步过去。'}
          </p>

          {adjustError && <p className="field-error">{adjustError}</p>}
          <button
            type="button"
            className="btn btn-primary"
            disabled={adjustBusy}
            onClick={() => void submitAdjust()}
          >
            {adjustBusy
              ? '正在提交…'
              : adjustMode === 'plus'
                ? `奖励 ${adjustAmount} 枚勋章`
                : `扣减 ${adjustAmount} 枚勋章`}
          </button>
        </div>
      </Sheet>
    </div>
  )
}
