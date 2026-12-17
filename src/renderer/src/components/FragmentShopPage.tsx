import { useEffect, useMemo, useState, type SyntheticEvent } from 'react'
import { useApp } from '../store'
import {
  DAILY_ENERGY_CAP,
  DEFAULT_PITY,
  GENERIC_REDEEM_COST,
  GUARANTEE_COUNT,
  OPEN_COST,
  TRIAL_UNLOCK_AT,
  effectiveThemeId,
  fragmentsOf,
  FRAGMENT_CATALOG,
  isThemeComplete,
  normalizeFragmentState,
  ownedIds,
  parentPreviewRemainingMs,
  trialRemainingMs,
  type DrawResult,
  type FragmentDef
} from '@shared/fragments'
import { todayKey as localTodayKey, formatFullCN } from '../lib/date'
import {
  getTheme,
  DEFAULT_TERMS,
  termLabel,
  careDayDates,
  chapterClaimMap,
  chapterProgress,
  type TermKey
} from '@shared/theme'
import { APP_VERSION } from '@shared/version'
import { themeAssetUrl } from '../lib/epics/poetryAssets'
import { reportResourceFailure } from '../lib/monitor/resourceFailure'
import Modal from './Modal'
import PinGate from './PinGate'

/**
 * 碎片商店：靠每日完成度攒矿能，开箱集齐 9 张解锁主题。
 *
 * 设计口径见 docs/碎片商店与主题解锁设计_v1.md：
 * - 能量按前一天的完成率结算（今天的打卡计入明天），不按打卡条数
 * - 前 6 张必得不重复，后 3 张 30% 命中 + 8 次保底
 * - 未命中给通用碎片，10 个可指定兑换
 * - 满 6 张可试穿 24 小时
 */
export default function FragmentShopPage({ onBack }: { onBack?: () => void }) {
  const { data, activeChild, actions } = useApp()

  const today = localTodayKey()
  const [now, setNow] = useState(() => Date.now())
  const [reveal, setReveal] = useState<DrawResult | null>(null)
  const [probOpen, setProbOpen] = useState(false)
  const [pending, setPending] = useState<FragmentDef | null>(null)
  const [coverOpen, setCoverOpen] = useState(false)
  const [digging, setDigging] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // 试穿到期自动回退，只清 trial 字段，不动已装备主题
  useEffect(() => {
    actions.pruneThemeTrial()
  }, [actions, now])

  const state = useMemo(() => {
    const raw = (data?.fragmentStates ?? []).find((item) => item?.childId === activeChild?.id)
    return normalizeFragmentState(raw, activeChild?.id ?? 'unknown', today)
  }, [data?.fragmentStates, activeChild?.id, today])

  // 多主题：目录里有几套碎片就能切换几套；能量/通用碎片共享，收藏与保底按主题隔离。
  // 新主题默认优先曝光，方块大陆的进度与保底都保留，可随时切回。
  const themeChoices = useMemo(() => Object.keys(FRAGMENT_CATALOG), [])
  const [themeId, setThemeId] = useState<string>('pet-garden')
  const pack = getTheme(APP_VERSION, themeId)
  // 能量单位跟随当前主题术语（花园=阳光，方块大陆=矿能，直白模式=能量）
  const energyWord = termLabel('energy', pack.terms, state.termMode)
  const careWord = termLabel('checkin', pack.terms, state.termMode)
  const tiles = pack.assets?.tiles ?? []
  const tileSrc = (index: number) => themeAssetUrl(tiles[index] ?? '')
  const coverSrc = pack.assets?.cover ? themeAssetUrl(pack.assets.cover) : ''
  const handleImgError = (
    event: SyntheticEvent<HTMLImageElement>,
    label: '主题封面' | '碎片贴图'
  ) => {
    const img = event.currentTarget
    reportResourceFailure({ kind: 'image', url: img.src, reason: `${label}加载失败` })
    // 保留格子占位布局，隐藏浏览器默认的破碎图标
    img.style.visibility = 'hidden'
  }
  const defs = fragmentsOf(themeId)
  const owned = useMemo(() => new Set(ownedIds(state, themeId)), [state, themeId])
  const ownedNum = owned.size
  const complete = isThemeComplete(state, themeId, defs.length)
  const energy = actions.fragmentEnergyToday()
  const trialLeft = trialRemainingMs(state, now)
  const parentLeft = parentPreviewRemainingMs(state, now)
  const equipped = effectiveThemeId(state, now)
  const pitiful = state.pity[themeId] ?? 0

  // 章节旅程按“累计真实照料天数”推进（排除补签、按日期去重），与碎片开箱解耦。
  // 同时保留排序后的日期，用于从历史打卡派生章节达成日期，不额外落库。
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

  const handleOpen = () => {
    if (energy < OPEN_COST || digging) return
    // 先让挖掘动作演完再翻牌，给小孩一个"正在挖"的期待感
    setDigging(true)
    window.setTimeout(() => {
      const result = actions.openFragmentBox(themeId)
      setDigging(false)
      setReveal(result)
    }, 760)
  }

  // 切换主题时关掉上一个主题的开箱/兑换弹窗，避免翻牌图与当前主题错位
  const switchTheme = (id: string) => {
    if (id === themeId) return
    setThemeId(id)
    setReveal(null)
    setPending(null)
    setCoverOpen(false)
    setDigging(false)
  }

  const handleEquip = (id: string) => {
    if (actions.equipTheme(id)) setCoverOpen(false)
  }

  const handleClaimChapter = (chapterId: string) => {
    actions.claimChapterReward({
      themeId,
      chapterId,
      chapters: pack.chapters,
      themeName: pack.name
    })
  }

  return (
    <div className="fragments-page">
      {onBack && (
        <button type="button" className="frag-back" onClick={onBack}>
          ← 返回商店
        </button>
      )}
      {themeChoices.length > 1 && (
        <div className="frag-theme-tabs" role="tablist" aria-label="选择主题世界">
          {themeChoices.map((id) => {
            const choice = getTheme(APP_VERSION, id)
            const count = ownedIds(state, id).length
            const total = fragmentsOf(id).length
            const activeTab = id === themeId
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab}
                className={activeTab ? 'active' : ''}
                onClick={() => switchTheme(id)}
              >
                <span className="frag-tab-name">{choice.name}</span>
                {choice.ui.badge && count === 0 ? (
                  <i className="frag-tab-badge">{choice.ui.badge}</i>
                ) : (
                  <em className="frag-tab-count">
                    {count}/{total}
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
            onError={(event) => handleImgError(event, '主题封面')}
          />
        )}
        <div className="frag-hero-text">
          <span className="frag-hero-tag">{equipped === themeId ? '正在这个世界里' : '待解锁的世界'}</span>
          <h2>{pack.name}</h2>
          <p>
            {complete
              ? `九块拼图已经集齐，「${pack.name}」属于你了。`
              : `再用每天的努力集齐 ${defs.length - ownedNum} 块，就能永久拥有「${pack.name}」。`}
          </p>
        </div>
        <div className="frag-energy">
          <div className="frag-energy-top">
            <strong>{energy}</strong>
            <span>
              / {OPEN_COST} {energyWord}
            </span>
          </div>
          <div className="frag-energy-bar" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (energy / OPEN_COST) * 100)}%` }} />
          </div>
          <small>当天完成度 ≥ 60% 才能拿满 5 点</small>
          <div className="frag-energy-foot">
            <span>
              拼图 <b>{ownedNum}</b>/{defs.length}
            </span>
            <div className="frag-dots" aria-hidden="true">
              {defs.map((def) => (
                <i key={def.id} className={owned.has(def.id) ? 'on' : ''} />
              ))}
            </div>
          </div>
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
        <section className={`frag-board card${digging ? ' is-digging' : ''}`}>
        <div className="frag-board-head">
          <h3>碎片拼图</h3>
          <span className="frag-count">
            <b>{ownedNum}</b> / {defs.length}
          </span>
        </div>
        <div className="frag-milestones">
          <span className={ownedNum >= TRIAL_UNLOCK_AT ? 'done' : ''}>6 张 · 可试穿</span>
          <span className={complete ? 'done' : ''}>9 张 · 永久拥有</span>
        </div>
        {/* 主操作放在格子上方：屏幕不高时不用滚动就能点到 */}
        <div className="frag-board-foot">
          <button
            type="button"
            className="frag-open-btn"
            onClick={handleOpen}
            disabled={energy < OPEN_COST || !activeChild || digging}
          >
            {digging ? (
              '正在挖…'
            ) : energy < OPEN_COST ? (
              `${energyWord}不够，今天打卡明天再来`
            ) : (
              <>
                挖掘一次
                <span className="frag-cost">
                  {OPEN_COST} {energyWord}
                </span>
              </>
            )}
          </button>
          <div className="frag-generic">
            <span>通用碎片</span>
            <strong>{state.generic}</strong>
            <small>/ {GENERIC_REDEEM_COST} 可指定换 1 张</small>
          </div>
        </div>
        <div className="frag-grid">
          {defs.map((def) => {
            const has = owned.has(def.id)
            return (
              <button
                key={def.id}
                type="button"
                className={`frag-tile ${has ? 'owned' : 'locked'} rarity-${def.rarity}${digging && !has ? ' shaking' : ''}`}
                onClick={() => (has ? undefined : setPending(def))}
                disabled={has}
                title={has ? def.name : '集齐后揭晓'}
              >
                {has ? (
                  <>
                    <img
                      src={tileSrc(def.index)}
                      alt={def.name}
                      draggable={false}
                      onError={(event) => handleImgError(event, '碎片贴图')}
                    />
                    <span className="frag-name">{def.name}</span>
                  </>
                ) : (
                  <>
                    <img
                      className="frag-ghost"
                      src={tileSrc(def.index)}
                      alt=""
                      draggable={false}
                      onError={(event) => handleImgError(event, '碎片贴图')}
                    />
                    <span className="frag-q" aria-hidden="true">
                      ?
                    </span>
                    <span className="frag-name">待挖掘</span>
                  </>
                )}
              </button>
            )
          })}
        </div>
        <div className="frag-pity">
          <span>稀有保底</span>
          <div className="frag-pity-bar" aria-hidden="true">
            <i style={{ width: `${(pitiful / DEFAULT_PITY) * 100}%` }} />
          </div>
          <small>{pitiful >= DEFAULT_PITY ? '下次必出稀有' : `${DEFAULT_PITY - pitiful} 次内必出稀有`}</small>
        </div>
        {!complete && ownedNum >= TRIAL_UNLOCK_AT && trialLeft === 0 && (
          <p className="frag-hint">已经有 {ownedNum} 张了，可以先试穿 24 小时，再决定要不要集齐。</p>
        )}
        {trialLeft > 0 && (
          <p className="frag-hint">试穿中，还剩 {formatLeft(trialLeft)}，到期会退回原来的世界。</p>
        )}
      </section>

      <aside className="frag-side">
      <section className="frag-theme-card card">
        <div className="frag-theme-info">
          <div className="frag-theme-title">
            <h3>{pack.name}</h3>
            <span
              className={`frag-status ${
                equipped === themeId ? 'live' : complete ? 'owned' : 'locked'
              }`}
            >
              {equipped === themeId ? (parentLeft > 0 ? '试看中' : '使用中') : complete ? '已拥有' : '未解锁'}
            </span>
          </div>
          {pack.desc && <p className="frag-theme-desc">{pack.desc}</p>}
          <p>
            {equipped === themeId
              ? `正在使用「${pack.name}」。`
              : complete
                ? `已集齐，随时可以装备「${pack.name}」。`
                : `还差 ${defs.length - ownedNum} 张拼完整，当前仍在原来的世界。`}
          </p>
        </div>
        <div className="frag-theme-actions">
          {(complete || equipped === themeId) && (
            <button type="button" className="frag-btn" onClick={() => setCoverOpen(true)}>
              查看完整世界
            </button>
          )}
          {equipped !== 'default' && parentLeft === 0 && (
            <button type="button" className="frag-btn ghost" onClick={() => handleEquip('default')}>
              回到默认世界
            </button>
          )}
          {!complete && ownedNum >= TRIAL_UNLOCK_AT && trialLeft === 0 && (
            <button type="button" className="frag-btn" onClick={() => actions.startThemeTrial(themeId)}>
              试穿 24 小时
            </button>
          )}
          {complete && equipped !== themeId && (
            <button type="button" className="frag-btn primary" onClick={() => handleEquip(themeId)}>
              装备这个世界
            </button>
          )}
          {/* 家长入口：验证 PIN 后可完整看 5 分钟，方便决定要不要让孩子继续攒 */}
          {parentLeft === 0 && equipped !== themeId && (
            <button type="button" className="frag-btn ghost" onClick={() => setPinOpen(true)}>
              家长试看 5 分钟
            </button>
          )}
          {parentLeft > 0 && (
            <button type="button" className="frag-btn ghost" onClick={() => actions.stopParentPreview()}>
              结束试看（还剩 {formatLeft(parentLeft)}）
            </button>
          )}
        </div>
        {parentLeft > 0 && (
          <p className="frag-hint">
            家长试看中，{formatLeft(parentLeft)}后自动回到原来的世界。不消耗碎片，也不占用孩子的试穿名额。
          </p>
        )}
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
        <button type="button" className="frag-link" onClick={() => setProbOpen(true)}>
          查看掉落概率
        </button>
        <p className="frag-meta-note">
          家长端始终显示直白名称，不受这个世界影响。连续 {pitiful} 次没命中，还差 {Math.max(0, DEFAULT_PITY - pitiful)} 次必出。
        </p>
      </section>

      <section className="frag-guide card">
        <h3>这个世界怎么挖出来</h3>
        <ol className="frag-guide-steps">
          <li>
            <b>攒{energyWord}</b>
            <span>每天按前一天的打卡、任务、专注结算，最多拿到 {DAILY_ENERGY_CAP} 点{energyWord}；今天的努力算到明天，第二天重新结算。</span>
          </li>
          <li>
            <b>挖碎片</b>
            <span>每 {OPEN_COST} 点{energyWord}挖一次，前 {GUARANTEE_COUNT} 张一定不重复；后 3 张稀有，连挖 {DEFAULT_PITY} 次没中也必出。</span>
          </li>
          <li>
            <b>拼出世界</b>
            <span>9 张集齐就永久拥有。攒够 10 个通用碎片，也能指定换走任意一张。</span>
          </li>
        </ol>
      </section>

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
      </aside>
      </section>

      {reveal && (
        <Modal title={reveal.kind === 'fragment' ? '挖到了一块碎片' : '这次没挖到碎片'} onClose={() => setReveal(null)}>
          {reveal.kind === 'fragment' ? (
            <div className="frag-reveal">
              <img src={tileSrc(reveal.index)} alt="" draggable={false} />
              <h4>{defs.find((d) => d.id === reveal.fragmentId)?.name ?? '未知图块'}</h4>
              <p>{defs.find((d) => d.id === reveal.fragmentId)?.desc}</p>
            </div>
          ) : reveal.kind === 'generic' ? (
            <div className="frag-reveal">
              <div className="frag-generic-icon">◈</div>
              <h4>拿到 {reveal.amount} 个通用碎片</h4>
              <p>通用碎片可以在商店里指定兑换缺的那一张，攒够 {GENERIC_REDEEM_COST} 个就行。</p>
            </div>
          ) : (
            <p>{reveal.reason === 'no-energy' ? `今天的${energyWord}不够了，明天再来。` : '这个世界还没准备好。'}</p>
          )}
        </Modal>
      )}

      {pending && (
        <Modal
          title={`兑换「${pending.name}」`}
          onClose={() => setPending(null)}
          footer={
            <div className="frag-modal-actions">
              <button type="button" className="frag-btn ghost" onClick={() => setPending(null)}>
                再想想
              </button>
              <button
                type="button"
                className="frag-btn primary"
                disabled={state.generic < GENERIC_REDEEM_COST}
                onClick={() => {
                  if (actions.redeemFragment(pending.id)) setPending(null)
                }}
              >
                用 {GENERIC_REDEEM_COST} 个通用碎片兑换
              </button>
            </div>
          }
        >
          <p>
            你手上 {state.generic} 个通用碎片，兑换后还剩 {Math.max(0, state.generic - GENERIC_REDEEM_COST)} 个。
          </p>
          <p className="frag-meta-note">{pending.desc}</p>
        </Modal>
      )}

      {probOpen && (
        <Modal title="掉落概率" onClose={() => setProbOpen(false)}>
          <ul className="frag-prob">
            <li>第 1–6 张：100% 获得未拥有碎片，不会重复</li>
            <li>第 7–9 张：每次 30% 命中未拥有碎片</li>
            <li>未命中：获得 1 个通用碎片，并累计保底</li>
            <li>连续 8 次未命中后，下一次必定命中</li>
            <li>集齐后每次开箱返还 2 个通用碎片</li>
            <li>通用碎片 10 个可指定兑换任意一张</li>
          </ul>
          <p className="frag-meta-note">每次开箱消耗 {OPEN_COST} 点{energyWord}，每天最多 5 点，且不提供任何付费购买渠道。</p>
        </Modal>
      )}

      {coverOpen && (
        <Modal title={pack.name} onClose={() => setCoverOpen(false)} large>
          <img
            className="frag-cover"
            src={coverSrc}
            alt={`${pack.name}全景`}
            draggable={false}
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

function formatLeft(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h > 0) return `${h} 小时 ${m} 分`
  return `${m} 分 ${s} 秒`
}