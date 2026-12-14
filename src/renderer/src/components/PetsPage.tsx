import { Suspense, lazy, useEffect, useRef, useState } from 'react'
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
import type { CareAction } from '@shared/types'

const PetViewer = lazy(() => import('./pets/PetViewer'))

export default function PetsPage({ onGoShop }: { onGoShop?: () => void } = {}) {
  const { data, activeChild, actions } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [modelVersion, setModelVersion] = useState(0)
  // 照顾动作触发宠物反馈动画：nonce 递增确保同一动作重复点击也能重新触发
  const [careTrigger, setCareTrigger] = useState<{ action: CareAction; nonce: number } | null>(null)
  const careNonce = useRef(0)
  const today = todayKey()

  // 桌面端首次进入时按需下载 3D 模型；下载完成后重挂载查看器
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.artifactsEnsurePets) return
    let alive = true
    void api.artifactsEnsurePets().then((result) => {
      if (alive && result.ok) setModelVersion((value) => value + 1)
    })
    return () => {
      alive = false
    }
  }, [])

  const pets =
    data && activeChild ? (data.pets ?? []).filter((p) => p.childId === activeChild.id) : []

  // 默认选中第一只养成物
  useEffect(() => {
    if (!selectedId && pets.length > 0) setSelectedId(pets[0].id)
  }, [selectedId, pets])

  if (!data || !activeChild) return null

  const selected = pets.find((p) => p.id === selectedId) ?? pets[0] ?? null

  if (pets.length === 0) {
    return (
      <div className="pets-page">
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

  return (
    <div className="pets-page">
      <header className="pets-header card">
        <span className="pets-header-emoji" aria-hidden="true">
          🐾
        </span>
        <div>
          <h2>养成</h2>
          <p>每天打卡陪它长大，也可以照顾它让它更开心</p>
        </div>
      </header>

      <div className="pets-layout">
        <section className="pet-detail card">
          <div className="pet-stage">
            <Suspense
              fallback={
                <div className="pet-viewer pet-viewer-fallback">
                  <span className="pet-fallback-emoji" aria-hidden="true">
                    {stage.emoji}
                  </span>
                </div>
              }
            >
              <PetViewer
                key={`${modelVersion}-${selected.id}`}
                speciesId={selected.speciesId}
                exp={selected.exp}
                careTrigger={careTrigger}
              />
            </Suspense>
          </div>

          <div className="pet-info">
            <div className="pet-name-row">
              <h3>{selected.name}</h3>
              <span className="pet-kind-tag">{species.kind === 'pet' ? '宠物' : '植物'}</span>
            </div>
            <p className="pet-stage-name">
              {species.name} · {stage.name}
              {maxed ? '（已满级）' : ''}
            </p>

            <div className="pet-bar">
              <div className="pet-bar-label">
                <span>成长</span>
                <span>{maxed ? '满级' : `${expProg.current} / ${expProg.needed}`}</span>
              </div>
              <div className="pet-bar-track">
                <i
                  style={{
                    width: maxed ? '100%' : `${Math.min(100, (expProg.current / expProg.needed) * 100)}%`
                  }}
                />
              </div>
            </div>

            <div className="pet-bar">
              <div className="pet-bar-label">
                <span>心情</span>
                <span>{displayMood}</span>
              </div>
              <div className="pet-bar-track mood">
                <i style={{ width: `${displayMood}%` }} />
              </div>
            </div>

            <div className="pet-actions">
              {CARE_ACTIONS.map((ca) => (
                <button
                  key={ca.action}
                  type="button"
                  className="btn pet-care-btn"
                  disabled={!canCare}
                  onClick={() => {
                    actions.carePet(selected.id, ca.action)
                    careNonce.current += 1
                    setCareTrigger({ action: ca.action, nonce: careNonce.current })
                  }}
                >
                  <span aria-hidden="true">{ca.emoji}</span>
                  {ca.label}
                </button>
              ))}
              <p className="pet-care-tip">今天还能照顾 {careLeft} 次</p>
            </div>
          </div>
        </section>

        <section className="pet-list card">
          <h3>我的养成物</h3>
          <div className="pet-grid">
            {pets.map((p) => {
              const sp = getSpecies(p.speciesId)
              const si = sp ? stageIndexOf(sp, p.exp) : 0
              const st = sp?.stages[si]
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`pet-card ${p.id === selected.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(p.id)}
                >
                  <span className="pet-card-emoji" aria-hidden="true">
                    {st?.emoji ?? '🐾'}
                  </span>
                  <strong>{p.name}</strong>
                  <small>{st?.name ?? ''}</small>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
