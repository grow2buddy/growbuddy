import { useMemo, useState } from 'react'
import type { ChildStage, EpicPack, EpicStage } from '@shared/epic'
import type { ReciteReviewItem } from '@shared/recite-review'
import { availability } from '../../lib/epics/progress'
import { poemAsset } from '../../lib/epics/poetryAssets'

interface PoetryPathProps {
  pack: EpicPack
  completed: Set<string>
  pending: Set<string>
  /** 开营学段：高亮「我的年级」 */
  displayBand: ChildStage
  templateLabels: Record<string, string>
  /** 今天该复背的诗（按遗忘曲线到期） */
  reviews?: ReciteReviewItem[]
  onPlay: (stage: EpicStage) => void
}

type SectionKey = 'lower' | 'middle' | 'upper' | 'extra'
type SectionTab = 'all' | SectionKey
type StatusFilter = 'all' | 'todo' | 'done'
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

function matchesQuery(stage: EpicStage, query: string): boolean {
  if (!query) return true
  const poem = stage.game.data.poem
  if (stage.title.toLowerCase().includes(query)) return true
  if (poem?.title.toLowerCase().includes(query)) return true
  if (poem?.author.toLowerCase().includes(query)) return true
  if (poem?.lines.some((line) => line.toLowerCase().includes(query))) return true
  return false
}

/** 按年级划分的「诗路」主界面：小学低年级 / 小学中年级 / 小学高年级 / 课外（初中、高中） */
export function PoetryPath({
  pack,
  completed,
  pending,
  displayBand,
  templateLabels,
  reviews,
  onPlay
}: PoetryPathProps) {
  const [sectionTab, setSectionTab] = useState<SectionTab>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [extraFilter, setExtraFilter] = useState<ExtraFilter>('all')
  const [search, setSearch] = useState('')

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
  const normalizedQuery = search.trim().toLowerCase()

  const filteredSections = useMemo(() => {
    return sections
      .filter((sec) => sectionTab === 'all' || sec.key === sectionTab)
      .map((sec) => {
        const filtered = sec.stages.filter((stage) => {
          if (sec.key === 'extra' && extraFilter === 'middleSchool' && !isMiddleSchoolStage(stage)) {
            return false
          }
          if (sec.key === 'extra' && extraFilter === 'highSchool' && !isHighSchoolStage(stage)) {
            return false
          }
          if (statusFilter === 'done' && !completed.has(stage.id)) return false
          if (statusFilter === 'todo' && completed.has(stage.id)) return false
          return matchesQuery(stage, normalizedQuery)
        })
        return { section: sec, visibleStages: filtered }
      })
      .filter((item) => item.visibleStages.length > 0 || (sectionTab === item.section.key && !normalizedQuery && statusFilter === 'all'))
  }, [sections, sectionTab, extraFilter, statusFilter, completed, normalizedQuery])

  const totalMatches = filteredSections.reduce((sum, item) => sum + item.visibleStages.length, 0)

  // 复背队列里的诗都在本地诗库里，但手机归档记的是诗名，得按名字回查关卡
  const reviewRows = (reviews ?? [])
    .map((item) => {
      const stage =
        pack.stages.find((candidate) => candidate.id === item.stageId) ??
        pack.stages.find(
          (candidate) =>
            candidate.title === item.poemTitle ||
            candidate.game.data.poem?.title === item.poemTitle
        )
      return stage ? { item, stage } : null
    })
    .filter((row): row is { item: ReciteReviewItem; stage: EpicStage } => Boolean(row))

  return (
    <div className="poetry-path" data-testid="poetry-path">
      {reviewRows.length > 0 ? (
        <section className="poem-review-bar" data-testid="poem-review-bar">
          <div className="poem-review-head">
            <strong>今天该复背 {reviewRows.length} 首</strong>
            <span>背过不等于记住，隔几天再背一遍才稳</span>
          </div>
          <div className="poem-review-list">
            {reviewRows.slice(0, 4).map(({ item, stage }) => (
              <button
                key={`${item.childId}-${item.stageId}`}
                type="button"
                className={`poem-review-chip${item.lastFailAt ? ' is-forgotten' : ''}`}
                disabled={!completed.has(stage.id)}
                onClick={() => onPlay(stage)}
                title={`第 ${item.passCount + 1} 次复背 · 上次 ${item.score} 分`}
              >
                <span className="poem-review-name">{item.poemTitle}</span>
                <em>
                  {completed.has(stage.id)
                    ? `${item.overdueDays > 0 ? `逾期 ${item.overdueDays} 天` : '今天到期'}${
                        item.lastFailAt ? ' · 刚忘过' : ''
                      }`
                    : '先在诗库里点亮这首诗'}
                </em>
              </button>
            ))}
            {reviewRows.length > 4 ? (
              <span className="poem-review-more">还有 {reviewRows.length - 4} 首</span>
            ) : null}
          </div>
        </section>
      ) : null}

      <div className="path-toolbar" role="region" aria-label="诗库筛选与搜索">
        <div className="path-tabs" role="tablist" aria-label="按年级切换">
          <button
            type="button"
            role="tab"
            aria-selected={sectionTab === 'all'}
            className={`path-filter-chip${sectionTab === 'all' ? ' is-active' : ''}`}
            onClick={() => setSectionTab('all')}
          >
            全部 ({pack.stages.length})
          </button>
          {sections.map((sec) => (
            <button
              key={sec.key}
              type="button"
              role="tab"
              aria-selected={sectionTab === sec.key}
              className={`path-filter-chip${sectionTab === sec.key ? ' is-active' : ''}`}
              onClick={() => setSectionTab(sec.key)}
            >
              {sec.title} ({sec.stages.length})
            </button>
          ))}
        </div>

        <div className="path-toolbar-right">
          <div className="path-status-pills" role="group" aria-label="按学习状态筛选">
            {([
              ['all', '全部'],
              ['todo', '待学习'],
              ['done', '已点亮']
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`path-status-pill${statusFilter === key ? ' is-active' : ''}`}
                onClick={() => setStatusFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="path-search">
            <span className="path-search-icon" aria-hidden="true">🔍</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="搜诗名、诗人或诗句…"
              aria-label="搜索古诗词"
            />
            {search ? (
              <button
                type="button"
                className="path-search-clear"
                onClick={() => setSearch('')}
                aria-label="清空搜索"
              >
                ✕
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {totalMatches === 0 ? (
        <div className="path-empty">
          <p>没有找到符合条件的古诗，换个关键词或筛选条件试试吧。</p>
          <button
            type="button"
            className="btn ghost small"
            onClick={() => {
              setSearch('')
              setStatusFilter('all')
              setSectionTab('all')
              setExtraFilter('all')
            }}
          >
            重置筛选
          </button>
        </div>
      ) : null}

      {filteredSections.map(({ section, visibleStages }) => {
        const open = openByBand[section.unlockBand]
        const litCount = section.stages.filter((stage) => completed.has(stage.id)).length
        const isMine = section.key === mineKey
        const middleCount =
          section.key === 'extra' ? section.stages.filter(isMiddleSchoolStage).length : 0
        const highCount =
          section.key === 'extra' ? section.stages.filter(isHighSchoolStage).length : 0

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
                  {visibleStages.length !== section.stages.length ? ` · 当前显示 ${visibleStages.length} 首` : ''}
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
  // 有些古诗的封面/音频没打进资源包（如 poem_h3_260），加载失败时退回 emoji 封面，
  // 不用破图占位，也不影响进入关卡（GB-004）
  const [iconFailed, setIconFailed] = useState(false)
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
        {icon && !iconFailed ? (
          <img
            src={icon}
            alt=""
            loading="lazy"
            onError={() => {
              setIconFailed(true)
              window.babyAPI?.logEvent?.('warn', `古诗封面加载失败：${icon}（${stage.id}）`)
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
