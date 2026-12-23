import { useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import { useApp } from '../store'
import {
  fragmentsOf,
  ownedCount,
  normalizeFragmentState,
  effectiveThemeId,
  THEME_WHOLE_COST
} from '@shared/fragments'
import {
  getTheme,
  listThemes,
  DEFAULT_TERMS,
  DEFAULT_THEME_ID,
  termLabel,
  careDayDates,
  chapterClaimMap,
  chapterProgress,
  isThemeAvailable,
  type TermKey
} from '@shared/theme'
import { starEnergyBalance } from '@shared/starEnergy'
import { APP_VERSION } from '@shared/version'
import { todayKey as localTodayKey, formatFullCN } from '../lib/date'
import { themeAssetUrl } from '../lib/epics/poetryAssets'
import { reportResourceFailure } from '../lib/monitor/resourceFailure'
import Modal from './Modal'
import PinGate from './PinGate'

/**
 * 主题商店：整套直接兑换（方案 §6.3）。
 *
 * - 可收集主题整套 30 ⭐，兑换后补全该主题全部碎片；已有部分碎片保留，不折价、不补偿。
 * - 免费主题（默认主题等）不扣星能，直接装备。
 * - 旧抽卡、每日能量、通用碎片兑换、保底概率与试穿入口已下线；旧货币仅在迁移时读取。
 */
export default function FragmentShopPage({ onBack }: { onBack?: () => void }) {
  const { data, activeChild, actions } = useApp()

  const today = localTodayKey()
  const [now, setNow] = useState(() => Date.now())
  const [coverOpen, setCoverOpen] = useState(false)
  const [redeemOpen, setRedeemOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)

  // 基准主题（id `default`）是「没有换装」的状态，不作为可收集世界出现在页签里
  const themes = useMemo(() => listThemes(APP_VERSION).filter((item) => item.id !== 'default'), [])

  const raw = (data?.fragmentStates ?? []).find((item) => item?.childId === activeChild?.id)
  const state = useMemo(
    () => normalizeFragmentState(raw, activeChild?.id ?? 'unknown', today),
    [raw, activeChild?.id, today]
  )

  // 进入商店时默认定位到当前正在使用的主题；装备主题不在列表里再回退第一个内置主题
  const initialThemeId = (() => {
    const equippedNow = effectiveThemeId(state, now)
    return themes.find((item) => item.id === equippedNow)?.id ?? themes[0]?.id ?? DEFAULT_THEME_ID
  })()
  const [themeId, setThemeId] = useState<string>(initialThemeId)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // 到期清理家长试看；只清预览字段，不动已装备主题
  useEffect(() => {
    actions.pruneThemeTrial()
  }, [actions, now])

  const pack = getTheme(APP_VERSION, themeId)
  const defs = fragmentsOf(themeId)
  const total = defs.length
  const ownedNum = ownedCount(state, themeId)
  const isFree = pack.availability === 'free'
  const available = isThemeAvailable(pack, state)
  const equipped = effectiveThemeId(state, now)
  const isActive = equipped === themeId
  const starBalance = starEnergyBalance(data?.starEnergyStates ?? [], activeChild?.id ?? '')
  const canRedeem = !isFree && !available && starBalance >= THEME_WHOLE_COST

  const coverSrc = pack.assets?.cover ? themeAssetUrl(pack.assets.cover) : ''
  const handleImgError = (event: SyntheticEvent<HTMLImageElement>, label: '主题封面') => {
    const img = event.currentTarget
    reportResourceFailure({ kind: 'image', url: img.src, reason: `${label}加载失败` })
    img.style.visibility = 'hidden'
  }
  const handleImgLoad = (event: SyntheticEvent<HTMLImageElement>) => {
    event.currentTarget.style.visibility = 'visible'
  }

  // 章节旅程按“累计真实照料天数”推进，与整套兑换解耦。
  const careDates = useMemo(
    () => careDayDates(data?.checkins ?? [], activeChild?.id),
    [data?.checkins, activeChild?.id]
  )
  const careDays = careDates.length
  const journey = useMemo(
    () => chapterProgress(pack.chapters, careDays, careDates),
    [pack.chapters, careDays, careDates]
  )
  const claimMap = useMemo(
    () => chapterClaimMap(data?.chapterClaims, activeChild?.id, themeId),
    [data?.chapterClaims, activeChild?.id, themeId]
  )

  // 按孩子端最常看到的顺序列出被改写的词，只挑真的改过的
  const termPairs = useMemo(() => {
    const order: TermKey[] = [
      'checkin',
      'quest',
      'shop',
      'medal',
      'homework',
      'pocketMoney',
      'pet',
      'coin',
      'streak',
      'theme'
    ]
    return order
      .map((key): [TermKey, string, string] => [
        key,
        DEFAULT_TERMS[key],
        termLabel(key, pack.terms)
      ])
      .filter(([, plain, themed]) => plain !== themed)
  }, [pack.terms])

  const careWord = termLabel('checkin', pack.terms, state.termMode)

  const switchTheme = (id: string) => {
    if (id === themeId) return
    setThemeId(id)
    setCoverOpen(false)
    setRedeemOpen(false)
  }

  const handleEquip = (id: string) => {
    if (actions.equipTheme(id)) setCoverOpen(false)
  }

  const handleConfirmRedeem = () => {
    if (actions.redeemTheme(themeId)) setRedeemOpen(false)
  }

  const handleClaimChapter = (chapterId: string) => {
    actions.claimChapterReward({
      themeId,
      chapterId,
      chapters: pack.chapters,
      themeName: pack.name
    })
  }

  const statusLabel = isActive
    ? '使用中'
    : available
      ? '已拥有'
      : '未解锁'

  return (
    <div className="fragments-page">
      {onBack && (
        <button type="button" className="frag-back" onClick={onBack}>
          ← 返回商店
        </button>
      )}

      <div className="frag-shop-balance">
        <span className="frag-shop-balance-star" aria-hidden="true">⭐</span>
        <strong>{starBalance}</strong>
        <span>星能可用</span>
      </div>

      {themes.length > 1 && (
        <div className="frag-theme-tabs" role="tablist" aria-label="选择主题世界">
          {themes.map((choice) => {
            const count = ownedCount(state, choice.id)
            const totalCount = fragmentsOf(choice.id).length
            const activeTab = choice.id === themeId
            const owned = isThemeAvailable(choice, state)
            return (
              <button
                key={choice.id}
                type="button"
                role="tab"
                aria-selected={activeTab}
                className={activeTab ? 'active' : ''}
                onClick={() => switchTheme(choice.id)}
              >
                <span className="frag-tab-name">{choice.name}</span>
                {choice.availability === 'free' ? (
                  <i className="frag-tab-badge">免费</i>
                ) : owned ? (
                  <em className="frag-tab-count">已拥有</em>
                ) : (
                  <em className="frag-tab-count">
                    {count}/{totalCount}
                  </em>
                )}
              </button>
            )
          })}
        </div>
      )}

      <section className="frag-hero card">
        {coverSrc && (
          <img
            className="frag-hero-thumb"
            src={coverSrc}
            alt=""
            aria-hidden="true"
            draggable={false}
            onLoad={handleImgLoad}
            onError={(event) => handleImgError(event, '主题封面')}
          />
        )}
        <div className="frag-hero-text">
          <span className={`frag-hero-tag frag-status-${available ? 'owned' : 'locked'}`}>
            {statusLabel}
          </span>
          <h2>{pack.name}</h2>
          <p>
            {isFree
              ? '默认主题，直接换上就可以用。'
              : available
                ? `「${pack.name}」已经属于你，随时可以装备。`
                : `用 ${THEME_WHOLE_COST} ⭐ 一次性集齐整套「${pack.name}」。`}
          </p>
        </div>
        <div className="frag-energy">
          <div className="frag-energy-top">
            <strong>{starBalance}</strong>
            <span>/{THEME_WHOLE_COST} ⭐</span>
          </div>
          <div
            className="frag-energy-bar"
            aria-hidden="true"
          >
            <i style={{ width: `${Math.min(100, (starBalance / THEME_WHOLE_COST) * 100)}%` }} />
          </div>
          <small>星能靠完成学习任务获得，每天最多 5 点</small>
          {!isFree && total > 0 && (
            <div className="frag-energy-foot">
              <span>
                拼图 <b>{ownedNum}</b>/{total}
              </span>
            </div>
          )}
        </div>
      </section>

      {journey.length > 0 && (
        <section className="frag-journey card" aria-label={`${pack.name}成长旅程`}>
          <div className="frag-journey-head">
            <h3>{pack.name} · 成长旅程</h3>
            <span className="frag-journey-days">
              已{careWord} <b>{careDays}</b> 天
            </span>
          </div>
          <ol className="frag-chapters">
            {journey.map((item) => (
              <li key={item.chapter.id} className={`frag-chapter is-${item.status}`}>
                <div className="frag-chapter-top">
                  <span className="frag-chapter-dot" aria-hidden="true">
                    {item.status === 'done' ? '✓' : item.index + 1}
                  </span>
                  <span className="frag-chapter-state">
                    {item.status === 'done'
                      ? `已达成 · ${item.targetDays} 天`
                      : item.status === 'active'
                        ? `${careDays}/${item.targetDays} 天`
                        : `${item.targetDays} 天`}
                  </span>
                </div>
                <h4>{item.chapter.name}</h4>
                <p>{item.chapter.intro}</p>
                {item.chapter.reward && (
                  <p className="frag-chapter-reward">
                    奖励：
                    {item.chapter.reward.medals
                      ? `${item.chapter.reward.medals} 枚${termLabel('medal', pack.terms, state.termMode)} + `
                      : ''}
                    章节纪念
                  </p>
                )}
                {item.status === 'done' && item.unlockedDate && (
                  <p className="frag-chapter-date">达成于 {formatFullCN(item.unlockedDate)}</p>
                )}
                {item.status === 'active' && (
                  <div className="frag-chapter-bar" aria-hidden="true">
                    <i style={{ width: `${Math.round(item.ratio * 100)}%` }} />
                  </div>
                )}
                {item.status === 'done' &&
                  (claimMap.has(item.chapter.id) ? (
                    <span className="frag-chapter-claimed" data-testid={`chapter-claimed-${item.chapter.id}`}>
                      ✓ 已收入纪念册
                    </span>
                  ) : (
                    <button
                      type="button"
                      className="frag-chapter-claim"
                      data-testid={`claim-chapter-${item.chapter.id}`}
                      onClick={() => handleClaimChapter(item.chapter.id)}
                    >
                      {item.chapter.reward?.medals ? '领取章节奖励' : '收下章节纪念'}
                    </button>
                  ))}
              </li>
            ))}
          </ol>
          <p className="frag-journey-note">
            按每天真实{careWord}记录统计，补签不计入；累计天数不会因漏签清零。
          </p>
        </section>
      )}

      <section className="frag-body">
        <aside className="frag-side">
          <section className="frag-theme-card card">
            <div className="frag-theme-info">
              <div className="frag-theme-title">
                <h3>{pack.name}</h3>
                <span className={`frag-status ${isActive ? 'live' : available ? 'owned' : 'locked'}`}>
                  {statusLabel}
                </span>
              </div>
              {pack.desc && <p className="frag-theme-desc">{pack.desc}</p>}
              <p>
                {isActive
                  ? `正在使用「${pack.name}」。`
                  : available
                    ? `已解锁，随时可以装备「${pack.name}」。`
                    : `整套兑换后即可装备「${pack.name}」。`}
              </p>
            </div>
            <div className="frag-theme-actions">
              {coverSrc && (
                <button type="button" className="frag-btn" onClick={() => setCoverOpen(true)}>
                  查看完整世界
                </button>
              )}
              {isActive && themeId !== DEFAULT_THEME_ID && (
                <button type="button" className="frag-btn ghost" onClick={() => handleEquip(DEFAULT_THEME_ID)}>
                  回到默认世界
                </button>
              )}
              {!isFree && !available && (
                <button
                  type="button"
                  className="frag-btn primary"
                  disabled={!canRedeem}
                  onClick={() => setRedeemOpen(true)}
                >
                  {starBalance < THEME_WHOLE_COST
                    ? `星能还差 ${THEME_WHOLE_COST - starBalance} ⭐`
                    : `整套兑换 · ${THEME_WHOLE_COST} ⭐`}
                </button>
              )}
              {available && !isActive && (
                <button type="button" className="frag-btn primary" onClick={() => handleEquip(themeId)}>
                  装备这个世界
                </button>
              )}
              {!isActive && (
                <button type="button" className="frag-btn ghost" onClick={() => setPinOpen(true)}>
                  家长试看 5 分钟
                </button>
              )}
            </div>
          </section>

          <section className="frag-meta card">
            <div className="frag-meta-row">
              <span>孩子端术语</span>
              <div className="frag-seg">
                <button
                  type="button"
                  className={state.termMode !== 'plain' ? 'active' : ''}
                  onClick={() => actions.setTermMode('theme')}
                >
                  主题词
                </button>
                <button
                  type="button"
                  className={state.termMode === 'plain' ? 'active' : ''}
                  onClick={() => actions.setTermMode('plain')}
                >
                  直白
                </button>
              </div>
            </div>
          </section>

          <section className="frag-guide card">
            <h3>主题怎么获得</h3>
            <ol className="frag-guide-steps">
              <li>
                <b>赚星能 ⭐</b>
                <span>完成作业留档、知识点复习、成绩录入、背诵评测都能获得星能，每天最多 5 点。</span>
              </li>
              <li>
                <b>整套兑换</b>
                <span>攒够 {THEME_WHOLE_COST} ⭐ 即可一次性集齐一个可收集主题，不用再一张张抽。</span>
              </li>
              <li>
                <b>自由切换</b>
                <span>已解锁的主题随时换上；默认主题免费，随时可以切回来。</span>
              </li>
            </ol>
          </section>

          {termPairs.length > 0 && (
            <section className="frag-guide card frag-terms-card">
              <h3>这个世界会改这些词</h3>
              <p className="frag-terms-note">只改孩子端。家长端始终显示原文，不会看不懂。</p>
              <div className="frag-terms-grid">
                {termPairs.map(([key, plain, themed]) => (
                  <div className="frag-term" key={key}>
                    <span className="frag-term-plain">{plain}</span>
                    <span className="frag-term-arrow">→</span>
                    <b className="frag-term-themed">{themed}</b>
                  </div>
                ))}
              </div>
            </section>
          )}
        </aside>
      </section>

      {redeemOpen && (
        <Modal
          title={`兑换整套「${pack.name}」`}
          onClose={() => setRedeemOpen(false)}
          footer={
            <div className="frag-modal-actions">
              <button type="button" className="frag-btn ghost" onClick={() => setRedeemOpen(false)}>
                再想想
              </button>
              <button
                type="button"
                className="frag-btn primary"
                disabled={!canRedeem}
                onClick={handleConfirmRedeem}
              >
                支付 {THEME_WHOLE_COST} ⭐ 兑换
              </button>
            </div>
          }
        >
          <p>
            本次兑换消耗 <b>{THEME_WHOLE_COST} ⭐</b>星能；兑换后「{pack.name}」整套永久解锁。
            {ownedNum > 0 ? `当前已收集的 ${ownedNum} 块拼图保留，不折价、不补偿。` : ''}
          </p>
          <p className="frag-meta-note">
            当前星能 {starBalance}，兑换后还剩 {Math.max(0, starBalance - THEME_WHOLE_COST)} ⭐。
          </p>
        </Modal>
      )}

      {coverOpen && (
        <Modal title={pack.name} onClose={() => setCoverOpen(false)} large>
          <img
            className="frag-cover"
            src={coverSrc}
            alt={`${pack.name}全景`}
            draggable={false}
            onLoad={handleImgLoad}
            onError={(event) => handleImgError(event, '主题封面')}
          />
        </Modal>
      )}

      {pinOpen && (
        <PinGate
          title="家长试看这个主题"
          onClose={() => setPinOpen(false)}
          onSuccess={() => {
            setPinOpen(false)
            actions.startParentPreview(themeId)
          }}
        />
      )}
    </div>
  )
}
