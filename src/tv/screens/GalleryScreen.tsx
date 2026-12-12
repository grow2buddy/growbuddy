import { useState } from 'react'
import type { TvGalleryRecording, TvGalleryWork } from '@shared/tv'
import { fetchGallery } from '../api'
import { Lightbox, type LightboxSlide } from '../components/Lightbox'
import { VideoPlayer } from '../components/VideoPlayer'
import { focusDefault } from '../spatialNav'
import { usePolling } from '../usePolling'

function durationLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

function workSlides(works: TvGalleryWork[]): LightboxSlide[] {
  const slides: LightboxSlide[] = []
  for (const work of works) {
    work.images.forEach((url) => {
      slides.push({
        url,
        title: work.title,
        date: work.date,
        note: work.note
      })
    })
  }
  return slides
}

function startIndexOf(works: TvGalleryWork[], workIndex: number): number {
  let offset = 0
  for (let index = 0; index < workIndex; index += 1) {
    offset += works[index].images.length
  }
  return offset
}

function WorkCard({
  work,
  onOpen
}: {
  work: TvGalleryWork
  onOpen: () => void
}) {
  const [broken, setBroken] = useState(false)
  return (
    <button type="button" data-focusable className="work-card" onClick={onOpen}>
      <span className="work-thumb">
        {work.images[0] && !broken ? (
          <img src={work.images[0]} alt={work.title} onError={() => setBroken(true)} />
        ) : (
          <span className="work-fallback">
            <span>🖼️</span>
            <em>{work.title}</em>
          </span>
        )}
        <span className="work-shade" />
        {work.images.length > 1 ? (
          <span className="work-count">{work.images.length} 张</span>
        ) : null}
        <span className="work-open">OK 查看</span>
      </span>
      <span className="work-meta">
        <span className="work-title">{work.title}</span>
        <span className="work-date">
          {work.date}
          {work.shared ? ' · 已分享' : ''}
        </span>
      </span>
    </button>
  )
}

export function GalleryScreen() {
  const [childId, setChildId] = useState<string | null>(null)
  const [tab, setTab] = useState<'photos' | 'recordings'>('photos')
  const [lightbox, setLightbox] = useState<number | null>(null)
  const [video, setVideo] = useState<number | null>(null)
  const { data, error } = usePolling(fetchGallery.bind(null, childId), 0, [childId])

  if (!data) {
    return (
      <div className="screen">
        <div className={error ? 'error-hint' : 'loading-hint'}>
          {error || '正在布置作品展厅…'}
        </div>
      </div>
    )
  }

  const works = data.works
  const recordings = data.recordings
  const slides = workSlides(works)
  const now = new Date()
  const monthPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const monthWorks = works.filter((work) => work.date.startsWith(monthPrefix)).length
  const totalMinutes = Math.round(
    recordings.reduce((sum, recording) => sum + recording.durationSec, 0) / 60
  )

  const closeLightbox = (): void => {
    setLightbox(null)
    focusDefault()
  }
  const closeVideo = (): void => {
    setVideo(null)
    focusDefault()
  }

  const visibleWorks = works.slice(0, 6)
  // 只有 1~2 件作品时把卡片放大铺满一行，避免右侧留一大片空白
  const workColumns = Math.min(3, Math.max(1, visibleWorks.length))

  return (
    <div className="screen gallery-screen">
      <div className="screen-head">
        <div className="screen-head-copy">
          <span className="screen-kicker">作品频道 · 孩子眼里的世界</span>
          <div className="screen-title">作品展厅</div>
          <div className="screen-sub">按 OK 放大或播放，全家一起看</div>
        </div>
        <div className="child-tabs">
          {data.children.map((child) => (
            <button
              key={child.id}
              type="button"
              data-focusable
              className={`child-tab${child.id === (childId ?? data.children[0]?.id) ? ' is-active' : ''}`}
              onClick={() => {
                setChildId(child.id)
                setTab('photos')
              }}
            >
              <span className="child-tab-emoji">{child.avatar}</span>
              {child.name}
            </button>
          ))}
        </div>
      </div>

      <div className="gallery-head">
        <div className="gallery-tabs">
          <button
            type="button"
            data-focusable
            className={`child-tab${tab === 'photos' ? ' is-active' : ''}`}
            onClick={() => setTab('photos')}
          >
            🖼️ 作品照片
          </button>
          <button
            type="button"
            data-focusable
            className={`child-tab${tab === 'recordings' ? ' is-active' : ''}`}
            onClick={() => setTab('recordings')}
          >
            🎬 录屏视频
          </button>
        </div>
        <div className="gallery-summary">
          <span>
            <b>{works.length}</b> 件作品
          </span>
          <span>
            <b>{monthWorks}</b> 件本月新增
          </span>
          <span>
            <b>{recordings.length}</b> 段录屏
          </span>
          {recordings.length > 0 ? (
            <span>
              共 <b>{totalMinutes}</b> 分钟
            </span>
          ) : null}
          {works.length > 0 || recordings.length > 0 ? (
            <em>{tab === 'photos' ? '照片会自动轮播，OK 暂停或继续' : '录屏播完会自动播下一段'}</em>
          ) : null}
        </div>
      </div>

      {tab === 'photos' ? (
        works.length === 0 ? (
          <div className="empty-state">
            <div className="empty-emoji">🖼️</div>
            <div className="empty-title">还没有作品照片</div>
            <div className="empty-text">在电脑上给打卡添加照片后，电视就会变成家庭展厅。</div>
          </div>
        ) : (
          <div
            className="gallery-grid"
            style={{ gridTemplateColumns: `repeat(${workColumns}, minmax(0, 1fr))` }}
          >
            {visibleWorks.map((work, index) => (
              <WorkCard
                key={work.id}
                work={work}
                onOpen={() => setLightbox(startIndexOf(works, index))}
              />
            ))}
          </div>
        )
      ) : recordings.length === 0 ? (
        <div className="empty-state">
          <div className="empty-emoji">🎬</div>
          <div className="empty-title">还没有录屏</div>
          <div className="empty-text">在电脑上录一段孩子的表演，就能在大屏上回看。</div>
        </div>
      ) : (
        <div className="rec-grid">
          {recordings.map((recording, index) => (
            <RecordingCard
              key={recording.id}
              recording={recording}
              index={index}
              onOpen={() => setVideo(index)}
            />
          ))}
        </div>
      )}

      {lightbox !== null && slides.length > 0 ? (
        <Lightbox slides={slides} startIndex={lightbox} onClose={closeLightbox} />
      ) : null}

      {video !== null && recordings.length > 0 ? (
        <VideoPlayer
          recordings={recordings}
          startIndex={video}
          onClose={closeVideo}
        />
      ) : null}
    </div>
  )
}

function RecordingCard({
  recording,
  index,
  onOpen
}: {
  recording: TvGalleryRecording
  index: number
  onOpen: () => void
}) {
  return (
    <button type="button" data-focusable className="rec-card" onClick={onOpen}>
      <span className="rec-thumb">
        {recording.thumb ? (
          <img src={recording.thumb} alt={recording.title} />
        ) : (
          <span className="rec-thumb-empty">🎬</span>
        )}
        <span className="rec-thumb-shade" />
        <span className="rec-play">▶</span>
        <span className="rec-duration">{durationLabel(recording.durationSec)}</span>
      </span>
      <span className="rec-body">
        <span className="rec-kicker">家庭录屏 · {String(index + 1).padStart(2, '0')}</span>
        <span className="rec-title">{recording.title}</span>
        <span className="rec-meta">{recording.date}</span>
        <span className="rec-open">OK 播放</span>
      </span>
    </button>
  )
}
