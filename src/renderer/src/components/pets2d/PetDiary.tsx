import type { Pet, PetDexEntry, PetMemory } from '@shared/types'
import { COMPANION_SPECIES, getSpecies } from '../../lib/pets/catalog'
import { evolutionCopy } from '../../lib/pets/petDiary'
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

export function PetDexPanel({ dex }: { dex: PetDexEntry[] }) {
  const maxMap = new Map(dex.map((entry) => [entry.speciesId, entry.maxStage]))
  const totalStages = COMPANION_SPECIES.reduce((sum, s) => sum + s.stages.length, 0)
  const unlockedStages = COMPANION_SPECIES.reduce((sum, s) => {
    const max = maxMap.get(s.id)
    return sum + (max === undefined ? 0 : Math.min(max + 1, s.stages.length))
  }, 0)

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
          return (
            <article key={species.id} className={`pd-dex-card${owned ? '' : ' is-locked'}`}>
              <div className="pd-dex-name">
                <span className="pd-dex-species-emoji">{species.stages[0]?.emoji ?? '🐾'}</span>
                <span>{species.name}</span>
                <em>{species.kind === 'plant' ? '植物' : '伙伴'}</em>
              </div>
              <div className="pd-dex-stages">
                {species.stages.map((stage, i) => {
                  const unlocked = owned && i <= (max ?? -1)
                  const isCurrent = owned && i === max
                  return (
                    <div
                      key={stage.name}
                      className={`pd-dex-stage${unlocked ? ' is-on' : ''}${isCurrent ? ' is-current' : ''}`}
                      title={unlocked ? stage.name : `未解锁：${stage.name}`}
                    >
                      <span className="pd-dex-stage-emoji">{unlocked ? stage.emoji : '🔒'}</span>
                      <span className="pd-dex-stage-name">{unlocked ? stage.name : '？？？'}</span>
                    </div>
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
