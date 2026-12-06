import { useEffect, useMemo, useState } from 'react'
import type { GrowthMeasurement, GrowthMoment } from '@shared/types'
import { useApp } from '../store'
import {
  allMetrics,
  GROWTH_CATEGORIES,
  GROWTH_CATEGORY_ORDER,
  GROWTH_MOMENT_KINDS,
  buildGrowthTimeline,
  latestMeasurement,
  measurementDelta,
  measurementsOf,
  metricById,
  type GrowthCategory,
  type GrowthTimelineItem
} from '../lib/growth'
import { formatCN, todayKey } from '../lib/date'
import { workImageSrc } from '../lib/image'
import { buildChildProfile } from '@shared/profile'
import GrowthChart from './GrowthChart'
import GrowthMeasurementModal from './GrowthMeasurementModal'
import GrowthMomentModal from './GrowthMomentModal'
import GrowthScanModal from './GrowthScanModal'
import ProfilePanel from './ProfilePanel'
import Modal from './Modal'
import { confirm } from '../lib/confirm'

const RECENT_LIMIT = 5

function formatDelta(delta: number | undefined, unit: string): string {
  if (delta === undefined) return '还没有对比数据'
  const rounded = Math.round(delta * 10) / 10
  if (rounded === 0) return `和上次一样`
  return `${rounded > 0 ? '↑' : '↓'} ${Math.abs(rounded)}${unit}`
}

export default function GrowthPage() {
  const { data, activeChild, actions } = useApp()
  const [metricId, setMetricId] = useState('height')
  const [filter, setFilter] = useState<'all' | GrowthCategory>('all')
  const [momentDraft, setMomentDraft] = useState<GrowthMoment | 'new' | null>(null)
  const [measurementDraft, setMeasurementDraft] = useState<GrowthMeasurement | 'new' | null>(null)
  const [scanOpen, setScanOpen] = useState(false)
  const [metricManagerOpen, setMetricManagerOpen] = useState(false)
  const [detail, setDetail] = useState<GrowthTimelineItem | null>(null)
  const [zoomSrc, setZoomSrc] = useState<string | null>(null)
  const [recordsOpen, setRecordsOpen] = useState(false)

  const customMetrics = data?.growthMetrics ?? []
  const metrics = allMetrics(customMetrics)
  const childId = activeChild?.id ?? ''

  useEffect(() => {
    if (!metrics.some((metric) => metric.id === metricId)) setMetricId('height')
  }, [metrics, metricId])

  const measurements = data?.growthMeasurements ?? []
  const moments = data?.growthMoments ?? []
  const series = measurementsOf(measurements, childId, metricId)
  const metric = metricById(customMetrics, metricId) ?? metrics[0]
  const chartPoints = series.slice(-12).map((item) => ({ date: item.date, value: item.value }))
  const recent = [...series].reverse().slice(0, RECENT_LIMIT)

  const timeline = useMemo(
    () => (data && childId ? buildGrowthTimeline(data, childId) : []),
    [data, childId]
  )

  const profile = useMemo(
    () => (data && childId ? buildChildProfile(data, childId, todayKey()) : null),
    [data, childId]
  )

  const counts = useMemo(() => {
    const map = new Map<GrowthCategory, number>()
    for (const item of timeline) map.set(item.category, (map.get(item.category) ?? 0) + 1)
    return map
  }, [timeline])

  const filtered = useMemo(
    () => (filter === 'all' ? timeline : timeline.filter((item) => item.category === filter)),
    [timeline, filter]
  )

  const groups = useMemo(() => {
    const map = new Map<string, GrowthTimelineItem[]>()
    for (const item of filtered) {
      const key = item.date.slice(0, 7)
      const list = map.get(key)
      if (list) list.push(item)
      else map.set(key, [item])
    }
    return Array.from(map.entries())
  }, [filtered])

  if (!data || !activeChild || !metric) return null

  const height = latestMeasurement(measurements, childId, 'height')
  const weight = latestMeasurement(measurements, childId, 'weight')
  const visionLeft = latestMeasurement(measurements, childId, 'vision_left')
  const visionRight = latestMeasurement(measurements, childId, 'vision_right')
  const heightDelta = measurementDelta(measurements, childId, 'height')
  const weightDelta = measurementDelta(measurements, childId, 'weight')
  const worksCount = timeline.filter(
    (item) => item.source === 'checkin' || item.source === 'recording'
  ).length
  const manualRecords = timeline.filter(
    (item) => item.source === 'moment' || item.source === 'measurement'
  )

  const detailMoment =
    detail?.source === 'moment' ? moments.find((item) => item.id === detail.refId) : undefined
  const detailMeasurement =
    detail?.source === 'measurement'
      ? measurements.find((item) => item.id === detail.refId)
      : undefined
  const detailTitle = detailMoment?.title ?? detail?.title ?? ''
  const detailNote = detail
    ? detailMoment
      ? detailMoment.note || (detailMoment.content ? '' : detail.note) || ''
      : detail.note || ''
    : ''
  const detailNoteVisible = detailNote && detailNote !== detailTitle ? detailNote : ''

  const deleteItem = async (item: GrowthTimelineItem) => {
    if (item.source === 'moment' && item.refId) {
      const ok = await confirm({
        title: '删除这条成长记录？',
        message: '记录里的照片会一起清理。',
        confirmText: '删除',
        tone: 'danger'
      })
      if (!ok) return
      actions.deleteGrowthMoment(item.refId)
      return
    }
    if (item.source === 'measurement' && item.refId) {
      const ok = await confirm({
        title: '删除这条身体数据？',
        message: '删除后这条记录不会出现在成长曲线里。',
        confirmText: '删除',
        tone: 'danger',
        icon: '📏'
      })
      if (!ok) return
      actions.deleteGrowthMeasurement(item.refId)
    }
  }

  return (
    <div className="panel-section growth-page">
      <header className="growth-head">
        <div>
          <h3>成长档案 · {activeChild.avatar} {activeChild.name}</h3>
          <p>把第一次、身体变化和每一次认真，都留在时间里</p>
        </div>
        <div className="growth-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setScanOpen(true)}>
            ✨ 拍照识别
          </button>
          <button type="button" className="btn btn-primary" onClick={() => setMomentDraft('new')}>
            ＋ 记一笔
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => setMeasurementDraft('new')}>
            ＋ 记数据
          </button>
        </div>
      </header>

      <div className="growth-summary-grid">
        <article className="growth-summary-card">
          <span>📏 身高</span>
          <strong>{height ? `${height.value} cm` : '未记录'}</strong>
          <em className={heightDelta !== undefined && heightDelta > 0 ? 'growth-delta up' : 'growth-delta'}>
            {formatDelta(heightDelta, 'cm')}
          </em>
        </article>
        <article className="growth-summary-card">
          <span>⚖️ 体重</span>
          <strong>{weight ? `${weight.value} kg` : '未记录'}</strong>
          <em className={weightDelta !== undefined && weightDelta > 0 ? 'growth-delta up' : 'growth-delta'}>
            {formatDelta(weightDelta, 'kg')}
          </em>
        </article>
        <article className="growth-summary-card">
          <span>👁️ 视力</span>
          <strong>
            {visionLeft || visionRight
              ? `左 ${visionLeft ? `${visionLeft.value} 度` : '—'} / 右 ${
                  visionRight ? `${visionRight.value} 度` : '—'
                }`
              : '未记录'}
          </strong>
          <em className="growth-delta">度数越低越好</em>
        </article>
        <button
          type="button"
          className="growth-summary-card growth-summary-action"
          onClick={() => setRecordsOpen(true)}
        >
          <span>🌱 成长记录</span>
          <strong>{manualRecords.length} 条</strong>
          <em className="growth-delta">点击查看全部 · 另有 {worksCount} 条作品在时间线</em>
        </button>
      </div>

      {profile && <ProfilePanel profile={profile} />}

      <section className="growth-body">
        <div className="growth-metrics">
          <div className="growth-section-head">
            <h4>身体数据</h4>
            <button
              type="button"
              className="btn btn-ghost small"
              onClick={() => setMetricManagerOpen(true)}
            >
              管理指标
            </button>
          </div>
          <div className="growth-metric-switch">
            {metrics.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`filter-pill${metricId === item.id ? ' active' : ''}`}
                onClick={() => setMetricId(item.id)}
              >
                {item.emoji} {item.label}
              </button>
            ))}
          </div>

          {chartPoints.length > 0 ? (
            <GrowthChart points={chartPoints} metric={metric} />
          ) : (
            <div className="growth-chart-empty">
              <span>{metric.emoji}</span>
              <p>还没有{metric.label}记录，点「＋ 记数据」添加第一条吧</p>
            </div>
          )}

          {recent.length > 0 && (
            <div className="growth-measure-list">
              {recent.map((item) => (
                <div className="growth-measure-row" key={item.id}>
                  <div>
                    <strong>
                      {item.value}
                      {metric.unit}
                    </strong>
                    <span>{formatCN(item.date)}</span>
                    {item.note && <em>{item.note}</em>}
                  </div>
                  <div className="growth-measure-actions">
                    {item.images?.[0] && (
                      <button
                        type="button"
                        className="growth-item-thumb"
                        onClick={() => setZoomSrc(workImageSrc(item.images?.[0]) ?? null)}
                      >
                        <img src={workImageSrc(item.images[0])} alt="来源照片" />
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => setMeasurementDraft(item)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={async () => {
                        const ok = await confirm({
                          title: '删除这条身体数据？',
                          message: '删除后这条记录不会出现在成长曲线里。',
                          confirmText: '删除',
                          tone: 'danger',
                          icon: '📏'
                        })
                        if (ok) {
                          actions.deleteGrowthMeasurement(item.id)
                        }
                      }}
                    >
                      删除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="growth-timeline">
          <div className="growth-section-head">
            <h4>成长时间线</h4>
            <span>{filtered.length} 条</span>
          </div>
          <div className="growth-filter-row">
            <button
              type="button"
              className={`filter-pill${filter === 'all' ? ' active' : ''}`}
              onClick={() => setFilter('all')}
            >
              全部 {timeline.length}
            </button>
            {GROWTH_CATEGORY_ORDER.map((category) => {
              const count = counts.get(category) ?? 0
              if (count === 0) return null
              return (
                <button
                  key={category}
                  type="button"
                  className={`filter-pill${filter === category ? ' active' : ''}`}
                  onClick={() => setFilter(category)}
                >
                  {GROWTH_CATEGORIES[category].emoji} {GROWTH_CATEGORIES[category].label} {count}
                </button>
              )
            })}
          </div>

          {groups.length === 0 && (
            <div className="growth-empty">
              <span>🌱</span>
              <p>还没有记录，先记一笔或拍一张照片吧</p>
            </div>
          )}

          {groups.map(([month, items]) => (
            <div className="growth-month" key={month}>
              <h5>
                {month.slice(0, 4)}年{Number(month.slice(5, 7))}月
              </h5>
              {items.map((item) => {
                const images = item.images ?? []
                return (
                  <article className={`growth-item${item.auto ? ' auto' : ''}`} key={item.id}>
                    <span className="growth-item-emoji">{item.emoji}</span>
                    <div className="growth-item-main">
                      <div className="growth-item-title">
                        <strong>{item.title}</strong>
                        {item.auto && <span className="growth-auto-tag">自动</span>}
                        {!item.auto && (
                          <span className="growth-kind-tag">
                            {item.source === 'measurement'
                              ? '身体数据'
                              : item.source === 'moment'
                                ? '记录'
                                : '记录'}
                          </span>
                        )}
                      </div>
                      {item.note && item.note !== item.title && <p>{item.note}</p>}
                      {images.length > 0 && (
                        <div className="growth-item-images">
                          {images.map((image, index) => (
                            <button
                              type="button"
                              className="growth-item-thumb"
                              key={`${image.path}-${index}`}
                              onClick={() => setZoomSrc(workImageSrc(image) ?? null)}
                            >
                              <img src={workImageSrc(image)} alt={`成长照片 ${index + 1}`} />
                            </button>
                          ))}
                        </div>
                      )}
                      <div className="growth-item-meta">
                        <span>{formatCN(item.date)}</span>
                        {item.value !== undefined && (
                          <span>
                            {item.value}
                            {item.unit}
                          </span>
                        )}
                        {(item.source === 'moment' || item.source === 'measurement') && (
                          <button
                            type="button"
                            className="growth-link"
                            onClick={() => setDetail(item)}
                          >
                            查看详情
                          </button>
                        )}
                        {!item.auto && item.source !== 'measurement' && item.refId && (
                          <button
                            type="button"
                            className="growth-link"
                            onClick={() => {
                              const moment = moments.find((entry) => entry.id === item.refId)
                              if (moment) setMomentDraft(moment)
                            }}
                          >
                            编辑
                          </button>
                        )}
                        {!item.auto && (
                          <button
                            type="button"
                            className="growth-link danger"
                            onClick={() => deleteItem(item)}
                          >
                            删除
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          ))}
        </div>
      </section>

      {momentDraft && (
        <GrowthMomentModal
          childId={childId}
          initial={momentDraft === 'new' ? null : momentDraft}
          onClose={() => setMomentDraft(null)}
        />
      )}

      {measurementDraft && (
        <GrowthMeasurementModal
          childId={childId}
          initial={measurementDraft === 'new' ? null : measurementDraft}
          initialMetricId={measurementDraft === 'new' ? metricId : undefined}
          onClose={() => setMeasurementDraft(null)}
        />
      )}

      {scanOpen && (
        <GrowthScanModal childId={childId} onClose={() => setScanOpen(false)} />
      )}

      {metricManagerOpen && (
        <Modal
          title="管理身体指标"
          onClose={() => setMetricManagerOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setMetricManagerOpen(false)}
              >
                关闭
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setMetricManagerOpen(false)
                  setMeasurementDraft('new')
                }}
              >
                新建指标
              </button>
            </>
          }
        >
          <div className="growth-modal">
            <p className="form-hint">
              内置指标不能删除；删除自定义指标会同时删除该指标下的所有身体数据。
            </p>
            <div className="manage-list">
              {metrics.map((item) => (
                <div className="manage-row" key={item.id}>
                  <div>
                    <strong>
                      {item.emoji} {item.label}
                    </strong>
                    <span>
                      单位 {item.unit}
                      {item.lowerIsBetter ? ' · 越低越好' : ''}
                      {item.sort && item.sort < 10 ? ' · 内置' : ''}
                    </span>
                  </div>
                  {item.sort && item.sort < 10 ? (
                    <span className="growth-auto-tag">内置</span>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `删除指标「${item.label}」？`,
                          message: '这个指标下的所有记录会一起删除。',
                          confirmText: '删除指标',
                          tone: 'danger',
                          icon: '📐'
                        })
                        if (ok) {
                          actions.deleteGrowthMetric(item.id)
                        }
                      }}
                    >
                      删除
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {recordsOpen && (
        <Modal
          title="全部成长记录"
          wide
          onClose={() => setRecordsOpen(false)}
          footer={
            <button type="button" className="btn btn-ghost" onClick={() => setRecordsOpen(false)}>
              关闭
            </button>
          }
        >
          <div className="growth-record-list">
            <p className="form-hint">
              共 {manualRecords.length} 条手工记录，按时间倒序排列，点一条可查看详情。
            </p>
            {manualRecords.length === 0 && (
              <div className="growth-empty">
                <span>🌱</span>
                <p>还没有手工记录，点「＋ 记一笔」或拍一张照片吧</p>
              </div>
            )}
            {manualRecords.map((item) => {
              const moment =
                item.source === 'moment'
                  ? moments.find((entry) => entry.id === item.refId)
                  : undefined
              const label = moment
                ? GROWTH_MOMENT_KINDS[moment.kind].label
                : GROWTH_CATEGORIES[item.category].label
              const thumb = item.images?.[0]
              const note = item.note && item.note !== item.title ? item.note : ''
              return (
                <button
                  type="button"
                  className="growth-record-row"
                  key={item.id}
                  onClick={() => setDetail(item)}
                >
                  <span className="growth-item-emoji">{item.emoji}</span>
                  <span className="growth-record-main">
                    <strong>{item.title}</strong>
                    {note && <em>{note}</em>}
                    <span>
                      {formatCN(item.date)} · {label}
                    </span>
                  </span>
                  {thumb && <img className="growth-record-thumb" src={workImageSrc(thumb)} alt="" />}
                </button>
              )
            })}
          </div>
        </Modal>
      )}

      {detail && (
        <Modal
          title={detailTitle}
          large
          onClose={() => setDetail(null)}
          footer={
            <button type="button" className="btn btn-ghost" onClick={() => setDetail(null)}>
              关闭
            </button>
          }
        >
          <div className="growth-detail">
            <div className="growth-detail-meta">
              <span>{detail.emoji}</span>
              <span>{formatCN(detail.date)}</span>
              {detailMoment && (
                <span className="growth-kind-tag">{GROWTH_MOMENT_KINDS[detailMoment.kind].label}</span>
              )}
              {detailMeasurement && <span className="growth-kind-tag">身体数据</span>}
            </div>
            {detailNoteVisible && <p className="growth-detail-note">{detailNoteVisible}</p>}
            {detailMoment?.content && (
              <div className="growth-essay-full">{detailMoment.content}</div>
            )}
            {(detail.images ?? []).length > 0 && (
              <div className="growth-detail-gallery">
                {(detail.images ?? []).map((image, index) => (
                  <button
                    type="button"
                    className="growth-detail-photo"
                    key={`${image.path}-${index}`}
                    onClick={() => setZoomSrc(workImageSrc(image) ?? null)}
                  >
                    <img src={workImageSrc(image)} alt={`成长照片 ${index + 1}`} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </Modal>
      )}

      {zoomSrc && (
        <div className="growth-zoom" role="dialog" onClick={() => setZoomSrc(null)}>
          <img src={zoomSrc} alt="查看大图" />
          <button type="button" className="growth-zoom-close" onClick={() => setZoomSrc(null)}>
            ×
          </button>
        </div>
      )}
    </div>
  )
}
