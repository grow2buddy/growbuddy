import { useEffect, useRef, useState } from 'react'
import { useApp } from '../store'
import { todayKey } from '../lib/date'
import {
  CARE_ACTIONS,
  COMPANION_SPECIES,
  DAILY_CARE_LIMIT,
  expToNextStage,
  getSpecies,
  stageIndexOf
} from '../lib/pets/catalog'
import { canCareToday, settlePetMood } from '../lib/pets/growth'
import { petSpriteFile } from '../lib/pets/sprites'
import type { CareAction, Pet } from '@shared/types'
import PetArt2D from './pets2d/PetArt2D'
import { EvolutionModal, MemoryBookPanel, PetDexPanel } from './pets2d/PetDiary'

/** 真实阶段由经验推导；冗余的 stageIndex 仅作兜底 */
function realStageIndex(p: Pet): number {
  const species = getSpecies(p.speciesId)
  return species ? stageIndexOf(species, p.exp) : p.stageIndex
}

/** 右侧列表每个物种的进度条配色（绘本暖色板） */
const SPECIES_BAR: Record<string, string> = {
  fox: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  dog: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  cat: 'linear-gradient(90deg,#7fc6ef,#4aa8e6)',
  bunny: 'linear-gradient(90deg,#f6a9c8,#ec7fa6)',
  cabbage: 'linear-gradient(90deg,#a6d977,#6fae4c)',
  carrot: 'linear-gradient(90deg,#ffc06a,#f39338)',
  wheat: 'linear-gradient(90deg,#f2cf5b,#e0a93c)'
}

function moodBubble(mood: number): string {
  if (mood < 35) return '有点想你多陪陪它'
  if (mood < 70) return '今天也在慢慢长大'
  return '今天超开心的！'
}

type TabKey = 'pets' | 'dex' | 'memories'
type RosterFilter = 'all' | 'pet' | 'plant'

export default function PetsPage({ onGoShop }: { onGoShop?: () => void } = {}) {
  const { data, activeChild, actions } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // 照顾动作触发宠物反馈动画：nonce 递增确保同一动作重复点击也能重新触发
  const [careTrigger, setCareTrigger] = useState<{ action: CareAction; nonce: number } | null>(null)
  const careNonce = useRef(0)
  const [tab, setTab] = useState<TabKey>('pets')
  const [rosterFilter, setRosterFilter] = useState<RosterFilter>('all')
  const [evolveId, setEvolveId] = useState<string | null>(null)
  // 每个孩子每天进养成页只结算一次探险（action 内部本身也幂等）
  const adventureSyncedKey = useRef('')
  const today = todayKey()

  const pets =
    data && activeChild ? (data.pets ?? []).filter((p) => p.childId === activeChild.id) : []

  // 默认选中第一只养成物
  useEffect(() => {
    if (!selectedId && pets.length > 0) setSelectedId(pets[0].id)
  }, [selectedId, pets])

  // 进化仪式队列：真实阶段超过“已庆祝阶段”的宠物逐个弹，关闭后自动切下一只
  useEffect(() => {
    if (pets.length === 0) {
      setEvolveId(null)
      return
    }
    setEvolveId((prev) => {
      if (prev) {
        const current = pets.find((p) => p.id === prev)
        if (current && realStageIndex(current) > (current.celebratedStage ?? realStageIndex(current))) {
          return prev
        }
      }
      const next = pets.find(
        (p) => realStageIndex(p) > (p.celebratedStage ?? realStageIndex(p))
      )
      return next?.id ?? null
    })
  }, [pets])

  // 进页时按当日真实打卡结算探险明信片
  useEffect(() => {
    if (!data || !activeChild) return
    const key = `${activeChild.id}:${today}`
    if (adventureSyncedKey.current === key) return
    adventureSyncedKey.current = key
    actions.syncPetAdventures()
  }, [data, activeChild, today, actions])

  if (!data || !activeChild) return null

  const selected = pets.find((p) => p.id === selectedId) ?? pets[0] ?? null
  const memories = (data.petMemories ?? []).filter((m) => m.childId === activeChild.id)
  const dex = (data.petDex ?? []).filter((d) => d.childId === activeChild.id)

  const tabs: { key: TabKey; label: string; icon: string; badge?: number }[] = [
    { key: 'pets', label: '我的伙伴', icon: '🐾' },
    { key: 'dex', label: '成长图鉴', icon: '📖' },
    { key: 'memories', label: '纪念册', icon: '💌', badge: memories.length }
  ]

  const tabBar = (
    <div className="pd2-topbar">
      <nav className="pd-tabs" role="tablist" aria-label="养成内容切换">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? 'is-active' : ''}
            onClick={() => setTab(t.key)}
          >
            <span aria-hidden="true">{t.icon}</span>
            {t.label}
            {typeof t.badge === 'number' && t.badge > 0 && (
              <i className="pd-tab-badge">{t.badge}</i>
            )}
          </button>
        ))}
      </nav>
    </div>
  )

  if (pets.length === 0) {
    return (
      <div className="pets-page pd2">
        {tabBar}
        {tab === 'pets' && (
          <>
            <div className="pets-empty card">
              <span className="pets-empty-emoji" aria-hidden="true">
                🌱
              </span>
              <h2>还没有养成物</h2>
              <p>去「商店」的养成小屋，用勋章领养一只小宠物或种一棵植物吧。每天打卡会陪它一起长大哦。</p>
              {onGoShop && (
                <button type="button" className="btn btn-primary pets-empty-cta" onClick={onGoShop}>
                  去养成小屋看看
                </button>
              )}
            </div>
            <section className="pets-teaser">
              <div className="pets-teaser-head">
                <strong>养成小屋里可以领养</strong>
                <span>用勋章换，每天打卡陪它长大</span>
              </div>
              <div className="pets-teaser-grid">
                {COMPANION_SPECIES.map((species) => (
                  <button
                    key={species.id}
                    type="button"
                    className={`pets-teaser-card ${species.kind === 'plant' ? 'is-plant' : ''}`}
                    onClick={onGoShop}
                    disabled={!onGoShop}
                  >
                    <span className="pets-teaser-emoji" aria-hidden="true">
                      {species.stages[0]?.emoji ?? '🐾'}
                    </span>
                    <strong>{species.name}</strong>
                    <small>
                      {species.stages.length} 个成长阶段 · {species.cost} 枚
                    </small>
                  </button>
                ))}
              </div>
            </section>
          </>
        )}
        {tab === 'dex' && <PetDexPanel dex={dex} />}
        {tab === 'memories' && <MemoryBookPanel memories={memories} />}
      </div>
    )
  }

  if (!selected) return null
  const species = getSpecies(selected.speciesId)
  if (!species) return null

  const stageIndex = stageIndexOf(species, selected.exp)
  const stage = species.stages[stageIndex]
  const expProg = expToNextStage(species, selected.exp)
  const maxed = expProg.needed === 0
  const displayMood = settlePetMood(selected, today).mood
  const careUsedToday = selected.lastCareDate === today ? selected.careToday : 0
  const careLeft = Math.max(0, DAILY_CARE_LIMIT - careUsedToday)
  const canCare = canCareToday(selected, today)
  const selectedSprite = petSpriteFile(selected.speciesId, stageIndex)

  const evolvePet = evolveId ? pets.find((p) => p.id === evolveId) ?? null : null
  const evolveStage = evolvePet ? realStageIndex(evolvePet) : 0
  const closeEvolve = () => {
    if (evolvePet) actions.dismissPetEvolution(evolvePet.id, evolveStage)
    setEvolveId(null)
  }

  const rosterPets = pets.filter((p) => {
    if (rosterFilter === 'all') return true
    const sp = getSpecies(p.speciesId)
    return rosterFilter === 'plant' ? sp?.kind === 'plant' : sp?.kind !== 'plant'
  })

  return (
    <div className="pets-page pd2">
      {tabBar}

      {tab === 'pets' && (
        <div className="pd2-layout">
          {/* 左：沉浸式儿童房舞台 + 悬浮 HUD */}
          <section className="pd2-stage-card">
            <PetArt2D
              key={selected.id}
              speciesId={selected.speciesId}
              exp={selected.exp}
              careTrigger={careTrigger}
              mood={displayMood}
            />

            <div className="pd2-greeting">
              今天也要
              <br />
              开心长大呀<span className="pd2-greeting-heart">♥</span>
            </div>

            <div className="pd2-floats" aria-hidden="true">
              <span className="pd2-float f1">💗</span>
              <span className="pd2-float f2">✨</span>
              <span className="pd2-float f3">⭐</span>
              <span className="pd2-float f4">💛</span>
            </div>

            <div className="pd2-bubble">
              {moodBubble(displayMood)} <span className="h">♥</span>
            </div>

            <div className="pd2-hud">
              <div className="pd2-hud-top">
                <div className="pd2-avatar">
                  {selectedSprite ? (
                    <img src={selectedSprite} alt="" />
                  ) : (
                    <span>{stage?.emoji ?? '🐾'}</span>
                  )}
                </div>
                <div className="pd2-meta">
                  <div className="pd2-name-row">
                    <span className="pd2-name">{selected.name}</span>
                    <span className="pd2-name-heart">♥</span>
                    <span className="pd2-kind-tag">
                      {species.kind === 'plant' ? '植物' : '宠物'}
                    </span>
                    <span className="pd2-stage-label">
                      {species.name} · {stage.name}
                      {maxed ? '（已满级）' : ''}
                    </span>
                  </div>
                  <div className="pd2-bars">
                    <div className="pd2-bar-block">
                      <div className="pd2-bar-label">
                        <span>成长值</span>
                        <b>{maxed ? '满级' : `${expProg.current} / ${expProg.needed}`}</b>
                      </div>
                      <div className="pd2-track">
                        <i
                          className="pd2-fill exp"
                          style={{
                            width: maxed
                              ? '100%'
                              : `${Math.min(100, (expProg.current / expProg.needed) * 100)}%`
                          }}
                        />
                      </div>
                    </div>
                    <div className="pd2-bar-block">
                      <div className="pd2-bar-label">
                        <span>心情值</span>
                        <b>{displayMood} ♥</b>
                      </div>
                      <div className="pd2-track">
                        <i className="pd2-fill mood" style={{ width: `${displayMood}%` }} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pd2-actions">
                {CARE_ACTIONS.map((ca) => (
                  <button
                    key={ca.action}
                    type="button"
                    className={`pd2-care-btn is-${ca.action}`}
                    disabled={!canCare}
                    onClick={() => {
                      actions.carePet(selected.id, ca.action)
                      careNonce.current += 1
                      setCareTrigger({ action: ca.action, nonce: careNonce.current })
                    }}
                  >
                    <span className="pd2-care-ico" aria-hidden="true">
                      {ca.emoji}
                    </span>
                    {ca.label}
                  </button>
                ))}
                <span className="pd2-care-tip">今天还能照顾 {careLeft} 次</span>
              </div>
            </div>
          </section>

          {/* 右：我的养成物 */}
          <aside className="pd2-roster">
            <div className="pd2-roster-head">
              <div className="pd2-roster-title">
                <span className="pd2-paw">🐾</span>
                我的养成物
              </div>
              <span className="pd2-roster-count">{pets.length} 只</span>
            </div>

            <div className="pd2-filter">
              {(
                [
                  { key: 'all', label: '全部', icon: '🧡' },
                  { key: 'pet', label: '宠物', icon: '🐶' },
                  { key: 'plant', label: '植物', icon: '🌱' }
                ] as { key: RosterFilter; label: string; icon: string }[]
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  className={rosterFilter === f.key ? 'is-on' : ''}
                  onClick={() => setRosterFilter(f.key)}
                >
                  <span aria-hidden="true">{f.icon}</span>
                  {f.label}
                </button>
              ))}
            </div>

            <div className="pd2-roster-grid">
              {rosterPets.map((p) => {
                const sp = getSpecies(p.speciesId)
                const si = sp ? stageIndexOf(sp, p.exp) : p.stageIndex
                const st = sp?.stages[si]
                const prog = sp ? expToNextStage(sp, p.exp) : { current: 0, needed: 0 }
                const pct =
                  prog.needed === 0 ? 100 : Math.min(100, (prog.current / prog.needed) * 100)
                const sprite = petSpriteFile(p.speciesId, si)
                return (
                  <button
                    key={p.id}
                    type="button"
                    className={`pd2-pet ${p.id === selected.id ? 'is-active' : ''}`}
                    onClick={() => setSelectedId(p.id)}
                  >
                    <span className="pd2-pet-circle">
                      {sprite ? (
                        <img src={sprite} alt={p.name} />
                      ) : (
                        <span className="pd2-pet-emoji">{st?.emoji ?? '🐾'}</span>
                      )}
                      {p.id === selected.id && <i className="pd2-pet-badge">♥</i>}
                    </span>
                    <strong className="pd2-pet-name">{p.name}</strong>
                    <span className="pd2-mini-track">
                      <i
                        style={{
                          width: `${pct}%`,
                          background: SPECIES_BAR[p.speciesId] ?? '#9fc6ef'
                        }}
                      />
                    </span>
                    <small className="pd2-pet-val">
                      {prog.needed === 0 ? '已满级' : `${prog.current}/${prog.needed}`}
                    </small>
                  </button>
                )
              })}
              {rosterPets.length === 0 && (
                <p className="pd2-roster-empty">这个分类下还没有养成物</p>
              )}
            </div>

            {onGoShop && (
              <button type="button" className="pd2-cta" onClick={onGoShop}>
                <span className="pd2-cta-gift" aria-hidden="true">
                  🎁
                </span>
                <span className="pd2-cta-txt">
                  解锁更多养成物，陪伴你<em>成长</em>吧！
                </span>
                <span className="pd2-cta-arrow">→</span>
              </button>
            )}
          </aside>
        </div>
      )}

      {tab === 'dex' && <PetDexPanel dex={dex} />}
      {tab === 'memories' && <MemoryBookPanel memories={memories} />}

      {evolvePet && <EvolutionModal pet={evolvePet} onClose={closeEvolve} />}
    </div>
  )
}
