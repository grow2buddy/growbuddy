import { useMemo } from 'react'
import type { ChildStage, EpicPack, EpicStage } from '@shared/epic'
import { STAGE_LABELS, STAGE_ORDER, availability, stagesForBand } from '../../lib/epics/progress'
import { poemAsset } from '../../lib/epics/poetryAssets'

interface PoetryPathProps {
  pack: EpicPack
  completed: Set<string>
  pending: Set<string>
  /** 开营学段：该分区的卡片带 stage-{id} testid（e2e 契约）并高亮「我的年级」 */
  displayBand: ChildStage
  templateLabels: Record<string, string>
  onPlay: (stage: EpicStage) => void
}

interface PathSection {
  band: ChildStage
  stages: EpicStage[]
  /** 下一年级诗篇与本级完全相同（如高年级与初中），副标题合并标注 */
  nextSame: boolean
}

/** 按年级划分的「诗路」主界面：每个年级列出该年级全部诗篇（跨年级重复，状态共享） */
export function PoetryPath({ pack, completed, pending, displayBand, templateLabels, onPlay }: PoetryPathProps) {
  const sections = useMemo(() => {
    const result: PathSection[] = []
    let prevIds = ''
    for (const band of STAGE_ORDER) {
      const stages = stagesForBand(pack, band)
      if (stages.length === 0) continue
      const ids = stages.map((stage) => stage.id).join(',')
      if (ids === prevIds) {
        // 与上一分区诗篇完全相同：不重复渲染，标注到上一分区
        result[result.length - 1].nextSame = true
      } else {
        result.push({ band, stages, nextSame: false })
      }
      prevIds = ids
    }
    return result
  }, [pack])

  return (
    <div className="poetry-path" data-testid="poetry-path">
      {sections.map((section) => {
        const open = availability(pack, section.band, completed)
        const litCount = section.stages.filter((stage) => completed.has(stage.id)).length
        const isMine = section.band === displayBand
        return (
          <section
            key={section.band}
            className={`path-section${isMine ? ' is-mine' : ''}`}
            data-testid={`path-section-${section.band}`}
          >
            <header className="path-section-head">
              <div>
                <strong className="path-section-title">
                  {STAGE_LABELS[section.band]}
                  {isMine ? <span className="path-section-mine">📌 我的年级</span> : null}
                </strong>
                <p className="path-section-sub">
                  共 {section.stages.length} 首 · 已点亮 {litCount}
                  {section.band !== 'lower' ? ' · 含基础篇' : ''}
                  {section.nextSame ? ' · 初中同篇' : ''}
                </p>
              </div>
            </header>
            <div className="poem-path-grid">
              {section.stages.map((stage) => (
                <PoemCard
                  key={`${section.band}-${stage.id}`}
                  stage={stage}
                  unlocked={open.get(stage.id) ?? false}
                  done={completed.has(stage.id)}
                  isPending={!completed.has(stage.id) && pending.has(stage.id)}
                  canonical={isMine}
                  templateLabels={templateLabels}
                  onPlay={onPlay}
                />
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

interface PoemCardProps {
  stage: EpicStage
  unlocked: boolean
  done: boolean
  isPending: boolean
  /** 我的年级分区：携带 stage-{id} testid（e2e 契约） */
  canonical: boolean
  templateLabels: Record<string, string>
  onPlay: (stage: EpicStage) => void
}

function PoemCard({ stage, unlocked, done, isPending, canonical, templateLabels, onPlay }: PoemCardProps) {
  const icon = poemAsset(stage.id).icon
  const author = stage.game.data.poem?.author
  const status = done ? 'done' : isPending ? 'pending' : unlocked ? 'ready' : 'locked'
  const statusLabel = done ? '✓ 已点亮' : isPending ? '⏳ 待家人确认' : unlocked ? '可学习' : '🔒 待解锁'
  const action = done ? '再读一遍 ›' : unlocked ? '去学习 ›' : '待解锁'
  const tag = stage.optional ? '支线' : stage.kind === 'fusion' ? '融合章' : stage.kind === 'boss' ? '飞花令' : null

  return (
    <button
      type="button"
      className={`poem-path-card is-${status}${stage.kind === 'fusion' ? ' is-fusion' : ''}`}
      {...(canonical ? { 'data-testid': `stage-${stage.id}` } : { 'data-stage': stage.id })}
      disabled={!unlocked}
      onClick={() => onPlay(stage)}
      title={stage.summary}
    >
      <span className="poem-path-cover">
        {icon ? (
          <img
            src={icon}
            alt=""
            loading="lazy"
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        ) : (
          <span className="poem-path-cover-emoji" aria-hidden="true">
            {stage.emoji}
          </span>
        )}
      </span>
      <span className="poem-path-body">
        <span className="poem-path-title-row">
          <strong className="poem-path-title">{stage.title}</strong>
          {tag ? <span className="poem-path-tag">{tag}</span> : null}
        </span>
        <span className="poem-path-meta">
          {author ? `${author} · ` : ''}
          {templateLabels[stage.game.template] ?? '小关卡'}
        </span>
        <span className="poem-path-status">{statusLabel}</span>
      </span>
      <span className="poem-path-action">{action}</span>
    </button>
  )
}
