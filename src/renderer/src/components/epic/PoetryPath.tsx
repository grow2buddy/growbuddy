import { useMemo, useState } from 'react'
import type { ChildStage, EpicPack, EpicStage } from '@shared/epic'
import { availability } from '../../lib/epics/progress'
import { poemAsset } from '../../lib/epics/poetryAssets'

interface PoetryPathProps {
  pack: EpicPack
  completed: Set<string>
  pending: Set<string>
  /** 开营学段：高亮「我的年级」 */
  displayBand: ChildStage
  templateLabels: Record<string, string>
  onPlay: (stage: EpicStage) => void
}

type SectionKey = 'lower' | 'middle' | 'upper' | 'extra'
type ExtraFilter = 'all' | 'middleSchool' | 'highSchool'

interface PathSection {
  key: SectionKey
  title: string
  subtitlePrefix: string
  unlockBand: ChildStage
  stages: EpicStage[]
}

/** 原手编关卡中属于初中课本的篇目，统一归入「课外」区 */
const EXTRA_MIDDLE_STAGE_IDS = new Set(['poem_song_1', 'poem_song_2', 'poem_fusion_2'])

function isHighSchoolStage(stage: EpicStage): boolean {
  return stage.id.startsWith('poem_h')
}

function isMiddleSchoolStage(stage: EpicStage): boolean {
  return stage.id.startsWith('poem_m') || EXTRA_MIDDLE_STAGE_IDS.has(stage.id)
}

function sectionOf(stage: EpicStage): SectionKey {
  if (isMiddleSchoolStage(stage) || isHighSchoolStage(stage)) return 'extra'
  if (stage.ageBands.includes('lower')) return 'lower'
  if (stage.ageBands.includes('middle')) return 'middle'
  return 'upper'
}

/** 按年级划分的「诗路」主界面：小学低年级 / 小学中年级 / 小学高年级 / 课外（初中、高中） */
export function PoetryPath({ pack, completed, pending, displayBand, templateLabels, onPlay }: PoetryPathProps) {
  const [extraFilter, setExtraFilter] = useState<ExtraFilter>('all')

  const sections = useMemo<PathSection[]>(() => {
    const buckets: Record<SectionKey, EpicStage[]> = {
      lower: [],
      middle: [],
      upper: [],
      extra: []
    }
    for (const stage of pack.stages) {
      buckets[sectionOf(stage)].push(stage)
    }
    const list: PathSection[] = [
      {
        key: 'lower',
        title: '小学低年级',
        subtitlePrefix: '一、二年级',
        unlockBand: 'lower',
        stages: buckets.lower
      },
      {
        key: 'middle',
        title: '小学中年级',
        subtitlePrefix: '三、四年级',
        unlockBand: 'middle',
        stages: buckets.middle
      },
      {
        key: 'upper',
        title: '小学高年级',
        subtitlePrefix: '五、六年级',
        unlockBand: 'upper',
        stages: buckets.upper
      },
      {
        key: 'extra',
        title: '课外',
        subtitlePrefix: '初中 · 高中拓展',
        unlockBand: 'junior',
        stages: buckets.extra
      }
    ]
    return list.filter((sec) => sec.stages.length > 0)
  }, [pack])

  const openByBand = useMemo(
    () => ({
      lower: availability(pack, 'lower', completed),
      middle: availability(pack, 'middle', completed),
      upper: availability(pack, 'upper', completed),
      junior: availability(pack, 'junior', completed)
    }),
    [pack, completed]
  )

  const mineKey: SectionKey = displayBand === 'junior' ? 'extra' : displayBand

  return (
    <div className="poetry-path" data-testid="poetry-path">
      {sections.map((section) => {
        const open = openByBand[section.unlockBand]
        const litCount = section.stages.filter((stage) => completed.has(stage.id)).length
        const isMine = section.key === mineKey
        const middleCount =
          section.key === 'extra' ? section.stages.filter(isMiddleSchoolStage).length : 0
        const highCount =
          section.key === 'extra' ? section.stages.filter(isHighSchoolStage).length : 0
        const visibleStages =
          section.key !== 'extra' || extraFilter === 'all'
            ? section.stages
            : extraFilter === 'middleSchool'
              ? section.stages.filter(isMiddleSchoolStage)
              : section.stages.filter(isHighSchoolStage)

        return (
          <section
            key={section.key}
            className={`path-section${isMine ? ' is-mine' : ''}`}
            data-testid={`path-section-${section.key}`}
          >
            <header className="path-section-head">
              <div>
                <strong className="path-section-title">
                  {section.title}
                  {isMine ? <span className="path-section-mine">📌 我的年级</span> : null}
                </strong>
                <p className="path-section-sub">
                  {section.subtitlePrefix} · 共 {section.stages.length} 首 · 已点亮 {litCount}
                </p>
              </div>
              {section.key === 'extra' ? (
                <div className="path-extra-filters" role="tablist" aria-label="课外学段筛选">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={extraFilter === 'all'}
                    className={`path-filter-chip${extraFilter === 'all' ? ' is-active' : ''}`}
                    onClick={() => setExtraFilter('all')}
                  >
                    全部 {section.stages.length}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={extraFilter === 'middleSchool'}
                    className={`path-filter-chip${extraFilter === 'middleSchool' ? ' is-active' : ''}`}
                    onClick={() => setExtraFilter('middleSchool')}
                  >
                    初中 {middleCount}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={extraFilter === 'highSchool'}
                    className={`path-filter-chip${extraFilter === 'highSchool' ? ' is-active' : ''}`}
                    onClick={() => setExtraFilter('highSchool')}
                  >
                    高中 {highCount}
                  </button>
                </div>
              ) : null}
            </header>
            <div className="poem-path-grid">
              {visibleStages.map((stage) => (
                <PoemCard
                  key={stage.id}
                  stage={stage}
                  unlocked={open.get(stage.id) ?? false}
                  done={completed.has(stage.id)}
                  isPending={!completed.has(stage.id) && pending.has(stage.id)}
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
  templateLabels: Record<string, string>
  onPlay: (stage: EpicStage) => void
}

function PoemCard({ stage, unlocked, done, isPending, templateLabels, onPlay }: PoemCardProps) {
  const icon = poemAsset(stage.id).icon
  const author = stage.game.data.poem?.author
  const status = done ? 'done' : isPending ? 'pending' : unlocked ? 'ready' : 'locked'
  const statusLabel = done ? '✓ 已点亮' : isPending ? '⏳ 待家人确认' : unlocked ? '可学习' : '🔒 待解锁'
  const action = done ? '再读一遍 ›' : unlocked ? '去学习 ›' : '待解锁'
  const tag = isHighSchoolStage(stage)
    ? '高中'
    : isMiddleSchoolStage(stage)
      ? '初中'
      : stage.kind === 'fusion'
        ? '融合章'
        : stage.kind === 'boss'
          ? '飞花令'
          : stage.optional && !stage.id.startsWith('poem_g')
            ? '支线'
            : null

  return (
    <button
      type="button"
      className={`poem-path-card is-${status}${stage.kind === 'fusion' ? ' is-fusion' : ''}`}
      data-testid={`stage-${stage.id}`}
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
