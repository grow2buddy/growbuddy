import { useEffect, useState } from 'react'
import type { CompanionSpecies, Pet, PetDexEntry, PetMemory } from '@shared/types'
import { COMPANION_SPECIES, getSpecies } from '../../lib/pets/catalog'
import { evolutionCopy } from '../../lib/pets/petDiary'
import { petMainSpriteFile, petSpriteFile } from '../../lib/pets/sprites'
import PetArt2D from './PetArt2D'

/* ------------------------------------------------------------------ */
/* 小工具                                                              */
/* ------------------------------------------------------------------ */

function formatDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

function stageEmoji(speciesId: string | undefined, stageIndex: number | undefined): string {
  const species = speciesId ? getSpecies(speciesId) : undefined
  return species?.stages[stageIndex ?? 0]?.emoji ?? '🐾'
}

/**
 * 形态立绘：优先该阶段位图，加载失败回退主形态，再失败回退 emoji。
 * 图鉴与形态预览共用，保证“已解锁形态显示对应形态头像”。
 */
function StageArt({
  speciesId,
  stageIndex,
  alt,
  className,
  fallback
}: {
  speciesId: string
  stageIndex: number
  alt: string
  className: string
  fallback: string
}) {
  const stageUrl = petSpriteFile(speciesId, stageIndex)
  const mainUrl = petMainSpriteFile(speciesId)
  const [src, setSrc] = useState<string | null>(stageUrl)
  const [broken, setBroken] = useState(false)

  useEffect(() => {
    setSrc(stageUrl)
    setBroken(false)
  }, [stageUrl])

  if (!src || broken) {
    return (
      <span className={`${className} is-emoji`} aria-hidden="true">
        {fallback}
      </span>
    )
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      draggable={false}
      onError={() => {
        if (mainUrl && src !== mainUrl) setSrc(mainUrl)
        else setBroken(true)
      }}
    />
  )
}

/* ------------------------------------------------------------------ */
/* 进化仪式弹窗                                                         */
/* ------------------------------------------------------------------ */

export function EvolutionModal({ pet, onClose }: { pet: Pet; onClose: () => void }) {
  const species = getSpecies(pet.speciesId)
  const stageIndex = pet.stageIndex
  const stageName = species?.stages[stageIndex]?.name ?? '新阶段'
  const title = species ? `${pet.name} · ${stageName}` : `${pet.name} 长大了`
  const copyText = species
    ? evolutionCopy(species.name, stageName, species.kind === 'plant' ? 'plant' : 'pet')
    : '陪伴又走过一段旅程，继续一起走吧。'

  return (
    <div className="pd-modal-mask" role="dialog" aria-modal="true" aria-label={`${pet.name}进化仪式`}>
      <div className="pd-modal">
        <div className="pd-confetti" aria-hidden="true">
          {Array.from({ length: 14 }).map((_, i) => (
            <span key={i} style={{ ['--i' as string]: i }} />
          ))}
        </div>
        <div className="pd-modal-kicker">成长里程碑</div>
        <h2 className="pd-modal-title">{title}</h2>
        <div className="pd-modal-stage">
          <PetArt2D speciesId={pet.speciesId} exp={pet.exp} mood={92} />
        </div>
        <p className="pd-modal-text">{copyText}</p>
        <button type="button" className="pd-primary-btn" onClick={onClose} autoFocus>
          太棒了
        </button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 成长图鉴                                                             */
/* ------------------------------------------------------------------ */

/** 形态预览弹窗：展示已解锁形态的大图，可在已解锁区间内前后翻看 */
function StagePreviewModal({
  species,
  stageIndex,
  maxStage,
  onNavigate,
  onClose
}: {
  species: CompanionSpecies
  stageIndex: number
  maxStage: number
  onNavigate: (stageIndex: number) => void
  onClose: () => void
}) {
  const stages = species.stages
  const stage = stages[stageIndex] ?? stages[0]
  const lastUnlocked = Math.min(maxStage, stages.length - 1)
  const nextStage = stages[stageIndex + 1]
  const unlockedCount = lastUnlocked + 1

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
      if (event.key === 'ArrowLeft' && stageIndex > 0) onNavigate(stageIndex - 1)
      if (event.key === 'ArrowRight' && stageIndex < lastUnlocked) onNavigate(stageIndex + 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lastUnlocked, onClose, onNavigate, stageIndex])

  return (
    <div
      className="pd-modal-mask"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="pd-modal pd-preview"
        role="dialog"
        aria-modal="true"
        aria-label={`${species.name}${stage.name}形态预览`}
      >
        <button type="button" className="pd-preview-close" onClick={onClose} aria-label="关闭预览" autoFocus>
          ×
        </button>
        <div className="pd-modal-kicker">
          成长图鉴 · 第 {stageIndex + 1} 形态
        </div>
        <h2 className="pd-modal-title">
          {species.name} · {stage.name}
        </h2>
        <div className="pd-preview-stage">
          <StageArt
            key={`${species.id}-${stageIndex}`}
            speciesId={species.id}
            stageIndex={stageIndex}
            alt={`${species.name}${stage.name}`}
            className="pd-preview-img"
            fallback={stage.emoji ?? '🐾'}
          />
          {stageIndex === maxStage && <span className="pd-preview-current">当前形态</span>}
        </div>
        <p className="pd-preview-meta">
          累计 {stage.expRequired} 点经验解锁 · 已收集 {unlockedCount}/{stages.length} 个形态
        </p>
        <p className="pd-preview-next">
          {nextStage && stageIndex < lastUnlocked
            ? `下一形态：${nextStage.name}（累计 ${nextStage.expRequired} 点经验解锁）`
            : stageIndex >= stages.length - 1
              ? '已是最终形态，谢谢你的陪伴'
              : `下一形态：${nextStage?.name}，继续打卡照顾即可解锁`}
        </p>
        <div className="pd-preview-nav">
          <button
            type="button"
            disabled={stageIndex <= 0}
            onClick={() => onNavigate(stageIndex - 1)}
            aria-label="上一形态"
          >
            ‹ 上一形态
          </button>
          <button
            type="button"
            disabled={stageIndex >= lastUnlocked}
            onClick={() => onNavigate(stageIndex + 1)}
            aria-label="下一形态"
          >
            下一形态 ›
          </button>
        </div>
      </div>
    </div>
  )
}

export function PetDexPanel({ dex }: { dex: PetDexEntry[] }) {
  const [preview, setPreview] = useState<{ speciesId: string; stageIndex: number } | null>(null)
  const maxMap = new Map(dex.map((entry) => [entry.speciesId, entry.maxStage]))
  const totalStages = COMPANION_SPECIES.reduce((sum, s) => sum + s.stages.length, 0)
  const unlockedStages = COMPANION_SPECIES.reduce((sum, s) => {
    const max = maxMap.get(s.id)
    return sum + (max === undefined ? 0 : Math.min(max + 1, s.stages.length))
  }, 0)

  const previewSpecies = preview ? getSpecies(preview.speciesId) : undefined
  const previewMax = preview ? Math.max(0, maxMap.get(preview.speciesId) ?? 0) : 0

  return (
    <section className="pd-panel">
      <header className="pd-panel-head">
        <h3>成长图鉴</h3>
        <span className="pd-panel-count">
          {unlockedStages}/{totalStages} 形态
        </span>
      </header>
      <div className="pd-dex-grid">
        {COMPANION_SPECIES.map((species) => {
          const max = maxMap.get(species.id)
          const owned = max !== undefined
          const lastStageIndex = species.stages.length - 1
          const latest = Math.min(Math.max(0, max ?? 0), lastStageIndex)
          const latestStage = species.stages[latest] ?? species.stages[0]
          return (
            <article key={species.id} className={`pd-dex-card${owned ? '' : ' is-locked'}`}>
              <div className="pd-dex-name">
                {owned ? (
                  <button
                    type="button"
                    className="pd-dex-species-avatar"
                    onClick={() => setPreview({ speciesId: species.id, stageIndex: latest })}
                    title={`预览${species.name} · ${latestStage.name}`}
                    aria-label={`预览${species.name}当前形态`}
                  >
                    <StageArt
                      speciesId={species.id}
                      stageIndex={latest}
                      alt=""
                      className="pd-dex-species-img"
                      fallback={latestStage.emoji ?? '🐾'}
                    />
                  </button>
                ) : (
                  <span className="pd-dex-species-avatar is-locked" aria-hidden="true">
                    {species.stages[0]?.emoji ?? '🐾'}
                  </span>
                )}
                <span>{species.name}</span>
                <em>{species.kind === 'plant' ? '植物' : '伙伴'}</em>
              </div>
              <div className="pd-dex-stages">
                {species.stages.map((stage, i) => {
                  const unlocked = owned && i <= (max ?? -1)
                  const isCurrent = owned && i === max
                  return (
                    <button
                      type="button"
                      key={stage.name}
                      className={`pd-dex-stage${unlocked ? ' is-on' : ''}${isCurrent ? ' is-current' : ''}`}
                      disabled={!unlocked}
                      onClick={() => setPreview({ speciesId: species.id, stageIndex: i })}
                      title={unlocked ? `预览${stage.name}形态` : `未解锁：${stage.name}`}
                      aria-label={
                        unlocked
                          ? `预览${species.name}${stage.name}形态`
                          : `${species.name}${stage.name}形态未解锁`
                      }
                    >
                      <span className="pd-dex-stage-avatar">
                        {unlocked ? (
                          <StageArt
                            speciesId={species.id}
                            stageIndex={i}
                            alt=""
                            className="pd-dex-stage-img"
                            fallback={stage.emoji ?? '🐾'}
                          />
                        ) : (
                          <span className="pd-dex-stage-lock" aria-hidden="true">
                            🔒
                          </span>
                        )}
                      </span>
                      <span className="pd-dex-stage-name">{unlocked ? stage.name : '？？？'}</span>
                    </button>
                  )
                })}
              </div>
              <p className="pd-dex-hint">
                {!owned
                  ? `还没遇见${species.name}，去领养一只吧`
                  : max! >= species.stages.length - 1
                    ? '已陪它走到最终形态，谢谢你的坚持'
                    : `下一形态：${species.stages[(max ?? 0) + 1]?.name ?? ''}，继续打卡照顾即可解锁`}
              </p>
            </article>
          )
        })}
      </div>

      {preview && previewSpecies && (
        <StagePreviewModal
          species={previewSpecies}
          stageIndex={Math.min(preview.stageIndex, previewMax, previewSpecies.stages.length - 1)}
          maxStage={Math.min(previewMax, previewSpecies.stages.length - 1)}
          onNavigate={(stageIndex) =>
            setPreview({ speciesId: previewSpecies.id, stageIndex })
          }
          onClose={() => setPreview(null)}
        />
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* 成长纪念册（进化 + 明信片时间线）                                      */
/* ------------------------------------------------------------------ */

export function MemoryBookPanel({ memories }: { memories: PetMemory[] }) {
  const items = [...memories].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 30)

  if (items.length === 0) {
    return (
      <section className="pd-panel">
        <header className="pd-panel-head">
          <h3>成长纪念册</h3>
        </header>
        <div className="pd-empty">
          <div className="pd-empty-emoji">📖</div>
          <p>纪念册还是空白的</p>
          <span>宠物进化、章节纪念和探险明信片，都会收藏在这里。</span>
        </div>
      </section>
    )
  }

  return (
    <section className="pd-panel">
      <header className="pd-panel-head">
        <h3>成长纪念册</h3>
        <span className="pd-panel-count">最近 {items.length} 条</span>
      </header>
      <ol className="pd-timeline">
        {items.map((memory) => {
          const day = formatDay(memory.at)
          if (memory.type === 'chapter') {
            return (
              <li key={memory.id} className="pd-memory is-chapter">
                <div className="pd-memory-dot">🌱</div>
                <article className="pd-chapter-card">
                  <span className="pd-chapter-seal" aria-hidden="true">🏡</span>
                  <div>
                    <div className="pd-memory-meta">
                      <strong>{memory.title}</strong>
                      <time>{day}</time>
                    </div>
                    <p>{memory.text}</p>
                    <i>萌宠花园章节纪念</i>
                  </div>
                </article>
              </li>
            )
          }
          if (memory.type === 'postcard') {
            return (
              <li key={memory.id} className="pd-memory is-postcard">
                <div className="pd-memory-dot">💌</div>
                <article className="pd-postcard">
                  <div className="pd-postcard-stamp">
                    <span>{stageEmoji(memory.speciesId, memory.stageIndex)}</span>
                    <i>{memory.locationId ? '花园邮戳' : '纪念'}</i>
                  </div>
                  <div className="pd-postcard-body">
                    <div className="pd-memory-meta">
                      <strong>{memory.title}</strong>
                      <time>{day}</time>
                    </div>
                    <p>{memory.text}</p>
                  </div>
                </article>
              </li>
            )
          }
          return (
            <li key={memory.id} className="pd-memory is-evolve">
              <div className="pd-memory-dot">🌟</div>
              <article className="pd-evolve-card">
                <span className="pd-evolve-emoji">{stageEmoji(memory.speciesId, memory.stageIndex)}</span>
                <div>
                  <div className="pd-memory-meta">
                    <strong>{memory.title}</strong>
                    <time>{day}</time>
                  </div>
                  <p>{memory.text}</p>
                </div>
              </article>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
