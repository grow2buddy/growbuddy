import { useEffect, useState } from 'react'
import type { Activity, Checkin, WorkGroup } from '@shared/types'
import { useApp } from '../store'
import { formatCN, timeLabel } from '../lib/date'
import { workImageSrc } from '../lib/image'
import { WORK_GROUPS, WORK_GROUP_ORDER } from '../lib/constants'
import { requestWorkReview } from '../lib/assistant/review'
import { aiAvailable } from '../lib/assistant/engine'
import Modal from './Modal'
import VideoGallery from './VideoGallery'
import { confirm } from '../lib/confirm'

type Filter = WorkGroup | 'all'

function groupOf(activity?: Activity): WorkGroup {
  return activity?.group ?? 'code'
}

/** 手机端同步后本地文件会被删除，加载失败时显示「已同步到电脑」 */
function WorkThumb({
  src,
  alt,
  fallback,
  synced
}: {
  src?: string
  alt: string
  fallback: string
  synced: boolean
}) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [src])
  if (!src || broken) {
    return (
      <span className={`work-thumb-fallback ${synced ? 'synced' : ''}`}>
        {synced ? '☁️' : fallback}
        {synced && <em className="work-synced-label">已同步到电脑</em>}
      </span>
    )
  }
  return <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} />
}

export default function WorksGallery({
  mode,
  embedded = false
}: {
  mode: 'child' | 'parent'
  embedded?: boolean
}) {
  const { data, activeChild, actions } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [zoomIndex, setZoomIndex] = useState<number | null>(null)
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({})
  const [filter, setFilter] = useState<Filter>('all')
  const [view, setView] = useState<'works' | 'videos'>('works')
  const [reviewing, setReviewing] = useState(false)
  const [reviewError, setReviewError] = useState('')

  if (!data || !activeChild) return null

  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))
  const works = data.checkins
    .filter((checkin) => {
      if (checkin.childId !== activeChild.id) return false
      return activityMap.get(checkin.activityId)?.type === 'work'
    })
    .sort((a, b) => (a.date === b.date ? (a.at < b.at ? 1 : -1) : a.date < b.date ? 1 : -1))

  const counts: Record<Filter, number> = {
    all: works.length,
    code: 0,
    ai: 0,
    art: 0
  }
  for (const work of works) {
    counts[groupOf(activityMap.get(work.activityId))] += 1
  }

  const visible = filter === 'all' ? works : works.filter((work) => groupOf(activityMap.get(work.activityId)) === filter)
  const videoCount = (data.recordings ?? []).filter((item) => item.childId === activeChild.id).length

  const selected = selectedId ? works.find((work) => work.id === selectedId) ?? null : null
  const selectedActivity = selected ? activityMap.get(selected.activityId) : undefined
  const selectedImages = selected?.images ?? []

  const closeDetail = () => {
    setSelectedId(null)
    setZoomIndex(null)
    setBrokenImages({})
  }

  const markBroken = (index: number) =>
    setBrokenImages((prev) => (prev[index] ? prev : { ...prev, [index]: true }))

  const review = selected
    ? data.insights.find(
        (insight) =>
          insight.kind === 'workReview' && insight.refId === selected.id && !insight.dismissed
      )
    : undefined

  const runReview = async (work: Checkin) => {
    setReviewing(true)
    setReviewError('')
    const result = await requestWorkReview(data, work.id, actions.saveInsight)
    setReviewing(false)
    if (!result.ok) setReviewError(result.error ?? '点评失败，请稍后再试')
  }

  const share = (work: Checkin) => {
    if (work.shared) return
    actions.shareWork(work.id)
    if (data.settings.assistant.autoWorkReview && aiAvailable(data)) void runReview(work)
  }

  const remove = async (work: Checkin) => {
    const ok = await confirm({
      title: '删除这个作品？',
      message: '作品照片会一起清理，删除后不可恢复。',
      confirmText: '删除作品',
      tone: 'danger',
      icon: '🖼️'
    })
    if (ok) {
      actions.deleteWorkCheckin(work.id)
      closeDetail()
    }
  }

  return (
    <div className={embedded ? 'works-embedded' : 'works-page'}>
      {!embedded && (
        <section className="section-head row works-head card">
          <div>
            <h3>我的作品</h3>
            <p>动手做出来的每一件小东西，都值得被收藏 · 作品任务不计入屏幕时间</p>
          </div>
          <span className="works-count">
            共 {works.length} 件作品 · {videoCount} 段视频
          </span>
        </section>
      )}
      {embedded && (
        <div className="panel-section-head">
          <div>
            <h3>{activeChild.name}的作品集</h3>
            <p>点开可看大图和记录；作品任务不计入屏幕时间，也不与屏幕时间券相关</p>
          </div>
          <span className="works-count">
            共 {works.length} 件作品 · {videoCount} 段视频
          </span>
        </div>
      )}

      <div className="works-view-switch">
        <button
          type="button"
          className={`filter-pill ${view === 'works' ? 'active' : ''}`}
          onClick={() => setView('works')}
        >
          🛠️ 作品 <em>{works.length}</em>
        </button>
        <button
          type="button"
          className={`filter-pill ${view === 'videos' ? 'active' : ''}`}
          onClick={() => setView('videos')}
        >
          🎬 视频 <em>{videoCount}</em>
        </button>
      </div>

      {view === 'videos' ? (
        <VideoGallery mode={mode} />
      ) : (
        <>
          {works.length > 0 && (
        <div className="works-filters">
          <button
            type="button"
            className={`filter-pill ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            全部 <em>{counts.all}</em>
          </button>
          {WORK_GROUP_ORDER.map((group) => (
            <button
              key={group}
              type="button"
              className={`filter-pill ${filter === group ? 'active' : ''}`}
              onClick={() => setFilter(group)}
            >
              {WORK_GROUPS[group].emoji} {WORK_GROUPS[group].label} <em>{counts[group]}</em>
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="empty-card">
          {works.length === 0
            ? mode === 'parent'
              ? `${activeChild.name}还没有作品记录。可以鼓励孩子做一个编程小作品、问 AI 一个问题，或者画一幅画，再回来记录。`
              : '还没有作品，去「今日打卡」点一个「动手创造」项目，记录你的第一个作品吧！'
            : '这个方向还没有作品，换个分类看看，或者去创作一个吧～'}
        </div>
      ) : (
        <div className="works-grid">
          {visible.map((work) => {
            const activity = activityMap.get(work.activityId)
            const src = workImageSrc(work.images?.[0])
            return (
              <button key={work.id} type="button" className="work-card" onClick={() => setSelectedId(work.id)}>
                <div className="work-thumb">
                  <WorkThumb
                    src={src}
                    alt={work.note ?? activity?.name ?? '作品图片'}
                    fallback={activity?.emoji ?? '🛠️'}
                    synced={Boolean(work.images?.[0]?.syncedAt)}
                  />
                  {!work.images?.length && <span className="work-noimg">文字作品</span>}
                  {work.images && work.images.length > 1 && (
                    <span className="work-img-count">🖼 {work.images.length}</span>
                  )}
                  {work.shared && <span className="work-shared-tag">已展示</span>}
                </div>
                <div className="work-card-body">
                  <strong>{work.note}</strong>
                  <span>
                    {formatCN(work.date)} · {activity?.name ?? '已删除项目'}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      )}
        </>
      )}

      {view === 'works' && selected && (
        <Modal
          title={selectedActivity ? `作品 · ${selectedActivity.name}` : '作品详情'}
          wide
          onClose={closeDetail}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={closeDetail}>
                关闭
              </button>
              {!selected.shared && (
                <button type="button" className="btn btn-secondary" onClick={() => share(selected)}>
                  🌟 展示给家人
                </button>
              )}
              {mode === 'parent' && !review && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={reviewing}
                  onClick={() => void runReview(selected)}
                >
                  {reviewing ? 'AI 正在看…' : '🤖 AI 点评'}
                </button>
              )}
              {mode === 'parent' && (
                <button type="button" className="btn btn-danger" onClick={() => remove(selected)}>
                  删除作品
                </button>
              )}
            </>
          }
        >
          <div className="work-detail">
            {selectedImages.length > 0 ? (
              <div className={`work-detail-images count-${selectedImages.length}`}>
                {selectedImages.map((image, index) => (
                  <button
                    key={`${image.path}-${index}`}
                    type="button"
                    className={`work-detail-image ${brokenImages[index] ? 'synced-away' : ''}`}
                    onClick={() => {
                      if (!brokenImages[index]) setZoomIndex(index)
                    }}
                    title={brokenImages[index] ? '图片已同步到电脑' : '点击放大'}
                  >
                    {brokenImages[index] ? (
                      <span className="work-detail-fallback">
                        <span aria-hidden="true">☁️</span>
                        <em>已同步到电脑</em>
                      </span>
                    ) : (
                      <img
                        src={workImageSrc(image)}
                        alt={`${selected.note ?? '作品'} 图片 ${index + 1}`}
                        onError={() => markBroken(index)}
                      />
                    )}
                  </button>
                ))}
              </div>
            ) : (
              <div className="work-detail-placeholder">
                <span>{selectedActivity?.emoji ?? '🛠️'}</span>
                <em>这次只记录了文字，没有配图</em>
              </div>
            )}
            <blockquote className="work-quote">“{selected.note}”</blockquote>
            <div className="work-detail-meta">
              <span>
                {formatCN(selected.date)} {timeLabel(selected.at)}
              </span>
              <span>{selectedActivity?.name ?? '已删除项目'}</span>
              <span>{selected.by === 'parent' ? '家长代记' : '孩子自己记录'}</span>
              {selected.shared && <span className="shared">已展示给家人</span>}
            </div>
            {reviewError && <p className="work-review-error">{reviewError}</p>}
            {review && (
              <div className="work-review">
                <div className="work-review-head">
                  <strong>🤖 AI 点评</strong>
                  {(review.data as { score?: number } | undefined)?.score && (
                    <span className="work-review-score">
                      {(review.data as { score?: number }).score} / 5
                    </span>
                  )}
                </div>
                <p className="work-review-text">{review.content}</p>
                {(review.data as { encouragement?: string } | undefined)?.encouragement && (
                  <p className="work-review-cheer">
                    对{activeChild.name}说：
                    {(review.data as { encouragement?: string }).encouragement}
                  </p>
                )}
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => actions.dismissInsight(review.id)}
                >
                  隐藏这条点评
                </button>
              </div>
            )}
          </div>

          {zoomIndex !== null && selectedImages[zoomIndex] && !brokenImages[zoomIndex] && (
            <div className="work-zoom-overlay" onClick={() => setZoomIndex(null)}>
              <img
                src={workImageSrc(selectedImages[zoomIndex])}
                alt="放大查看作品"
                onError={() => {
                  markBroken(zoomIndex)
                  setZoomIndex(null)
                }}
              />
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
