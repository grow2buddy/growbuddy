import { useEffect, useMemo, useState } from 'react'
import type { WorkImage } from '@shared/types'
import PhotoPicker from '../components/PhotoPicker'
import Sheet from '../components/Sheet'
import EmptyState from '../components/EmptyState'
import ConnectionBadge from '../components/ConnectionBadge'
import ChildSwitch from '../components/ChildSwitch'
import { syncEngine, useMobileStore } from '../lib/store'
import { dayLabel, formatTime } from '../lib/format'
import { localImageUrl } from '../lib/image'
import { activityAppliesToChild } from '@shared/activityScope'

interface Props {
  initialActivityId: string | null
  onConsumedInitial: () => void
}

function WorkThumb({
  image,
  variant,
  reloadKey,
  onOpen
}: {
  image: WorkImage
  variant: 'thumb' | 'full'
  reloadKey?: string
  onOpen?: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setUrl(null)
    void (async () => {
      const next = image.path.startsWith('local:')
        ? await localImageUrl(image.path)
        : await syncEngine.mediaUrl(image.path, variant)
      if (alive) setUrl(next)
    })()
    return () => {
      alive = false
    }
  }, [image.path, variant, reloadKey])

  if (!url) return <span className="thumb-placeholder" aria-hidden="true" />
  return (
    <button type="button" className="thumb" onClick={onOpen} aria-label="查看作品大图">
      <img
        src={url}
        alt="作品照片"
        loading="lazy"
        onError={() => {
          // 缓存类型或文件损坏时退回占位，等下一次同步（reloadKey 变化）再拉一次
          setUrl(null)
        }}
      />
    </button>
  )
}

export default function WorksScreen({ initialActivityId, onConsumedInitial }: Props) {
  const state = useMobileStore()
  const parts = state.parts
  const childId = state.activeChildId
  const [sheetOpen, setSheetOpen] = useState(false)
  const [activityId, setActivityId] = useState('')
  const [note, setNote] = useState('')
  const [images, setImages] = useState<WorkImage[]>([])
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)

  const workActivities = useMemo(
    () =>
      (parts?.meta.activities ?? []).filter(
        (item) =>
          item.type === 'work' && !item.archived && activityAppliesToChild(item, childId)
      ),
    [parts, childId]
  )

  useEffect(() => {
    if (!initialActivityId) return
    setActivityId(initialActivityId)
    setSheetOpen(true)
    onConsumedInitial()
  }, [initialActivityId, onConsumedInitial])

  const items = useMemo(() => {
    if (!parts || !childId) return []
    return parts.checkins
      .filter((item) => {
        if (item.childId !== childId) return false
        const activity = parts.meta.activities.find((entry) => entry.id === item.activityId)
        return activity?.type === 'work' || Boolean(item.images?.length) || Boolean(item.note)
      })
      .sort((left, right) => right.at.localeCompare(left.at))
      .slice(0, 100)
  }, [parts, childId])

  const grouped = useMemo(() => {
    const map = new Map<string, typeof items>()
    for (const item of items) {
      const list = map.get(item.date) ?? []
      list.push(item)
      map.set(item.date, list)
    }
    return [...map.entries()]
  }, [items])

  const openComposer = () => {
    setActivityId(workActivities[0]?.id ?? '')
    setNote('')
    setImages([])
    setError(null)
    setSheetOpen(true)
  }

  const save = async () => {
    if (!activityId) {
      setError('先选一个作品类型')
      return
    }
    if (!note.trim() && images.length === 0) {
      setError('写一句话或拍一张照片吧')
      return
    }
    const ok = await syncEngine.addWorkCheckin({
      activityId,
      note: note.trim(),
      images: images.length ? images : undefined
    })
    if (!ok) {
      setError('保存失败，请稍后重试')
      return
    }
    setSheetOpen(false)
    setNote('')
    setImages([])
  }

  const openPreview = async (image: WorkImage) => {
    const url = image.path.startsWith('local:')
      ? await localImageUrl(image.path)
      : await syncEngine.mediaUrl(image.path, 'full')
    if (url) setPreview(url)
  }

  if (!parts || !childId) {
    return (
      <div className="screen">
        <EmptyState emoji="⏳" title="正在准备数据" />
      </div>
    )
  }

  return (
    <div className="screen">
      <header className="screen-head">
        <div>
          <p className="screen-kicker">作品集</p>
          <h1 className="screen-title">记录一件小作品</h1>
        </div>
        <ConnectionBadge
          channel={state.channel}
          channelLabel={state.channelLabel}
          syncing={state.syncing}
          pending={state.pending}
          desktopOnline={state.desktopOnline}
        />
      </header>

      <ChildSwitch
        children={parts.meta.children}
        activeId={childId}
        onChange={(id) => void syncEngine.setActiveChild(id)}
      />

      {workActivities.length > 0 && (
        <div className="work-types">
          {workActivities.map((activity) => (
            <button
              key={activity.id}
              type="button"
              className="work-type-chip"
              onClick={() => {
                setActivityId(activity.id)
                setNote('')
                setImages([])
                setError(null)
                setSheetOpen(true)
              }}
            >
              <span aria-hidden="true">{activity.emoji || '🎨'}</span>
              {activity.name}
            </button>
          ))}
        </div>
      )}

      {grouped.length ? (
        grouped.map(([date, list]) => (
          <section key={date} className="section">
            <div className="section-head">
              <h2>
                <span className="section-emoji" aria-hidden="true">
                  🗓️
                </span>
                {dayLabel(date)}
              </h2>
              <span className="section-hint">{list.length} 件</span>
            </div>
            <div className="work-list">
              {list.map((item) => {
                const activity = parts.meta.activities.find((entry) => entry.id === item.activityId)
                return (
                  <article key={item.id} className="work-card card">
                    <header>
                      <span className="work-emoji" aria-hidden="true">
                        {activity?.emoji || '🎨'}
                      </span>
                      <div>
                        <strong>{activity?.name ?? '作品'}</strong>
                        <small>{formatTime(item.at)}</small>
                      </div>
                    </header>
                    {item.note && <p className="work-note">{item.note}</p>}
                    {item.images && item.images.length > 0 && (
                      <div className="work-thumbs">
                        {item.images.map((image) => (
                          <WorkThumb
                            key={image.path}
                            image={image}
                            variant="thumb"
                            reloadKey={state.lastSyncAt ?? undefined}
                            onOpen={() => void openPreview(image)}
                          />
                        ))}
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        ))
      ) : (
        <EmptyState
          emoji="🖼️"
          title="还没有登记作品"
          hint="点右下角的加号，拍一张照片或写一句话"
        />
      )}

      <button type="button" className="fab" onClick={openComposer} aria-label="登记作品">
        +
      </button>

      <Sheet open={sheetOpen} title="登记作品" onClose={() => setSheetOpen(false)}>
        <div className="chip-row">
          {workActivities.map((activity) => (
            <button
              key={activity.id}
              type="button"
              className={`chip ${activityId === activity.id ? 'active' : ''}`}
              onClick={() => setActivityId(activity.id)}
            >
              {activity.emoji || '🎨'} {activity.name}
            </button>
          ))}
        </div>
        {workActivities.length === 0 && (
          <p className="muted">电脑上还没有作品型打卡项目，请家长先添加。</p>
        )}
        <label className="field">
          <span>今天做了什么</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value.slice(0, 100))}
            placeholder="例如：画了一只戴帽子的小猫"
            rows={3}
          />
        </label>
        <PhotoPicker value={images} onChange={setImages} max={3} />
        {error && <p className="field-error">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={() => void save()}>
          保存作品
        </button>
      </Sheet>

      {preview && (
        <div className="lightbox" role="presentation" onClick={() => setPreview(null)}>
          <img src={preview} alt="作品大图" />
          <button type="button" className="lightbox-close" aria-label="关闭">
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
