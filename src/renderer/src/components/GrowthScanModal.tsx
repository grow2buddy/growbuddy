import { useEffect, useRef, useState } from 'react'
import type { GrowthMeasurement, GrowthMoment, GrowthMomentKind, WorkImage } from '@shared/types'
import { useApp } from '../store'
import { allMetrics, GROWTH_MOMENT_KINDS, GROWTH_MOMENT_KIND_ORDER } from '../lib/growth'
import { recognizeGrowthPhoto, type GrowthRecognition } from '../lib/growthRecognize'
import { autoCropImage, enhanceImage } from '../lib/imaging'
import { prepareImage, persistWorkImage, type PreparedImage } from '../lib/image'
import { nowISO, todayKey, uid } from '../lib/date'
import CameraCapture from './CameraCapture'
import Modal from './Modal'

type Hint = 'auto' | 'measurement' | 'moment'

interface MeasurementRow {
  metricId: string
  value: string
  date: string
  checked: boolean
}

const RANGES: Record<string, [number, number]> = {
  height: [30, 250],
  weight: [1, 200],
  vision_left: [0, 2000],
  vision_right: [0, 2000]
}

const MAX_NOTE = 500

export default function GrowthScanModal({
  childId,
  onClose
}: {
  childId: string
  onClose: () => void
}) {
  const { data, actions } = useApp()
  const [preview, setPreview] = useState<PreparedImage | null>(null)
  const [rawPreview, setRawPreview] = useState<PreparedImage | null>(null)
  const [autoCrop, setAutoCrop] = useState(true)
  const [processing, setProcessing] = useState<'crop' | 'enhance' | ''>('')
  const [cropApplied, setCropApplied] = useState(false)
  const [image, setImage] = useState<WorkImage | null>(null)
  const [result, setResult] = useState<GrowthRecognition | null>(null)
  const [rows, setRows] = useState<MeasurementRow[]>([])
  const [momentEnabled, setMomentEnabled] = useState(false)
  const [kind, setKind] = useState<GrowthMomentKind>('first')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [content, setContent] = useState('')
  const [momentDate, setMomentDate] = useState(todayKey())
  const [hint, setHint] = useState<Hint>('auto')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [saved, setSaved] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const metrics = allMetrics(data?.growthMetrics ?? [])
  const photo = preview?.dataUrl

  const applyResult = (next: GrowthRecognition) => {
    setResult(next)
    setRows(
      next.measurements.map((item) => ({
        metricId: item.metricId,
        value: String(item.value),
        date: next.date || todayKey(),
        checked: true
      }))
    )
    if (next.moment) {
      setMomentEnabled(true)
      setKind(next.moment.kind)
      setTitle(next.moment.title)
      setNote(next.moment.note)
      setContent(next.moment.content)
      setMomentDate(next.date || todayKey())
    } else {
      setMomentEnabled(false)
    }
  }

  const recognize = async (prepared: PreparedImage, nextHint: Hint) => {
    if (!data) return
    setBusy(true)
    setError('')
    if (image) {
      if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      setImage(null)
    }
    const response = await recognizeGrowthPhoto({
      data,
      childId,
      image: prepared,
      hint: nextHint
    })
    setBusy(false)
    if (response.ok && response.result && response.image) {
      setImage(response.image)
      applyResult(response.result)
      return
    }
    setError(response.error ?? '识别失败，可以直接手动填写')
    setResult(null)
    setRows([{ metricId: 'height', value: '', date: todayKey(), checked: false }])
  }

  const processPhoto = async (
    raw: PreparedImage,
    cropEnabled: boolean
  ): Promise<{ image: PreparedImage; cropped: boolean }> => {
    let next = raw
    let cropped = false
    if (cropEnabled) {
      setProcessing('crop')
      const result = await autoCropImage(raw)
      next = result.image
      cropped = result.applied
    }
    setProcessing('enhance')
    next = await enhanceImage(next, 'document')
    setProcessing('')
    return { image: next, cropped }
  }

  const loadPhoto = async (prepared: PreparedImage) => {
    setRawPreview(prepared)
    setCropApplied(false)
    setPreview(prepared)
    setBusy(true)
    const { image: next, cropped } = await processPhoto(prepared, autoCrop)
    setCropApplied(cropped)
    setPreview(next)
    await recognize(next, hint)
  }

  const toggleCrop = async (next: boolean) => {
    setAutoCrop(next)
    if (!rawPreview || busy) return
    // 切换裁边只换保存用的照片，不重新识别；先释放上一张已落盘的图片
    if (image) {
      if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      setImage(null)
    }
    const processed = await processPhoto(rawPreview, next)
    setCropApplied(processed.cropped)
    setPreview(processed.image)
  }

  const pickFiles = async (files: File[]) => {
    const file = files[0]
    if (!file) return
    setBusy(true)
    setError('')
    try {
      const prepared = await prepareImage(file)
      await loadPhoto(prepared)
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : '图片处理失败，请换一张试试')
    }
  }

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items
      if (!items) return
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) {
            event.preventDefault()
            void pickFiles([file])
          }
          return
        }
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const close = () => {
    if (!saved && image && !image.path.startsWith('data:')) {
      void window.babyAPI?.deleteWorkImage(image.path)
    }
    onClose()
  }

  const submit = async () => {
    const selected = rows.filter((row) => row.checked)
    if (selected.length === 0 && !momentEnabled) {
      setError('至少勾选一条身体数据，或记一条成长瞬间')
      return
    }
    if (momentEnabled && !title.trim()) {
      setError('给这条成长瞬间写个标题吧')
      return
    }
    const checkedRows: { row: MeasurementRow; value: number }[] = []
    for (const row of selected) {
      const value = Number(row.value)
      const metric = metrics.find((item) => item.id === row.metricId)
      if (row.value.trim() === '' || !Number.isFinite(value)) {
        setError(`${metric?.label ?? '指标'}的数值没填好`)
        return
      }
      const range = RANGES[row.metricId]
      if (range && (value < range[0] || value > range[1])) {
        setError(`${metric?.label ?? '指标'}请在 ${range[0]}–${range[1]}${metric?.unit ?? ''} 之间`)
        return
      }
      if (!row.date || row.date > todayKey()) {
        setError('日期不能晚于今天')
        return
      }
      checkedRows.push({ row, value })
    }

    setBusy(true)
    setError('')
    let savedImage = image
    let createdImage = false
    try {
      if (!savedImage && preview) {
        savedImage = await persistWorkImage(preview)
        createdImage = true
      }
      const withMoment = momentEnabled
      let usedImage = false
      for (const [index, item] of checkedRows.entries()) {
        const existing = (data?.growthMeasurements ?? []).find(
          (record) =>
            record.childId === childId &&
            record.metricId === item.row.metricId &&
            record.date === item.row.date
        )
        const takePhoto = !withMoment && index === 0 && Boolean(savedImage) && !usedImage
        if (takePhoto) usedImage = true
        const measurement: GrowthMeasurement = {
          id: existing?.id ?? uid('grow_m'),
          childId,
          metricId: item.row.metricId,
          value: item.value,
          date: item.row.date,
          at: existing?.at ?? nowISO(),
          by: 'parent',
          note: existing?.note,
          images: existing?.images ?? (takePhoto ? [savedImage!] : undefined)
        }
        if (!actions.saveGrowthMeasurement(measurement)) {
          throw new Error('身体数据保存失败')
        }
      }

      if (withMoment) {
        const moment: GrowthMoment = {
          id: uid('grow_e'),
          childId,
          kind,
          title: title.trim().slice(0, 40),
          note: note.trim() ? note.trim().slice(0, MAX_NOTE) : undefined,
          content: kind === 'essay' && content.trim() ? content.slice(0, 5000) : undefined,
          date: momentDate || todayKey(),
          at: nowISO(),
          by: 'parent',
          emoji: GROWTH_MOMENT_KINDS[kind].emoji,
          images: savedImage ? [savedImage] : undefined
        }
        if (!actions.saveGrowthMoment(moment)) {
          throw new Error('成长瞬间保存失败')
        }
      }

      setSaved(true)
      onClose()
    } catch (err) {
      if (createdImage && savedImage && !savedImage.path.startsWith('data:')) {
        void window.babyAPI?.deleteWorkImage(savedImage.path)
      }
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试')
    } finally {
      setBusy(false)
    }
  }

  const addRow = () => {
    const used = new Set(rows.map((row) => row.metricId))
    const next = metrics.find((item) => !used.has(item.id)) ?? metrics[0]
    if (!next) return
    setRows((current) => [
      ...current,
      { metricId: next.id, value: '', date: todayKey(), checked: true }
    ])
  }

  return (
    <Modal
      title="拍照识别成长记录"
      wide
      onClose={() => {
        if (!busy && !cameraOpen) close()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={close} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy ? '处理中…' : '确认保存'}
          </button>
        </>
      }
    >
      <div className="growth-scan">
        {!photo && (
          <div className="growth-scan-picker">
            <span>📷</span>
            <strong>拍一张或选一张照片</strong>
            <em>身高尺、体重秤、视力单、奖状、作文、作品都可以</em>
            <div className="work-add-actions">
              <button
                type="button"
                className="btn btn-primary small"
                onClick={() => setCameraOpen(true)}
                disabled={busy}
              >
                拍照
              </button>
              <button
                type="button"
                className="btn btn-ghost small"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
              >
                选择照片
              </button>
            </div>
            <p className="form-hint">
              照片只在本机保存；识别时会临时发送给所选模型厂商，并需要开启「图片上送」。
            </p>
          </div>
        )}

        {photo && (
          <>
            <div className="growth-scan-preview">
              <img src={photo} alt="待识别的成长照片" />
              <div className="growth-scan-tools">
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  换一张
                </button>
                <button
                  type="button"
                  className="btn btn-ghost small"
                  onClick={() => setCameraOpen(true)}
                  disabled={busy}
                >
                  重新拍照
                </button>
              </div>
            </div>

            <div className="growth-crop-row">
              <label className="growth-scan-switch">
                <input
                  type="checkbox"
                  checked={autoCrop}
                  onChange={(e) => void toggleCrop(e.target.checked)}
                  disabled={busy}
                />
                自动裁边
              </label>
              {autoCrop && (
                <span className="growth-crop-note">
                  {cropApplied ? '已裁掉多余背景' : '未检测到明显边缘，保持原图'}
                </span>
              )}
            </div>

            <div className="growth-hint-row">
              {(
                [
                  ['auto', '自动判断'],
                  ['measurement', '只要身体数据'],
                  ['moment', '只要成长瞬间']
                ] as [Hint, string][]
              ).map(([value, text]) => (
                <button
                  key={value}
                  type="button"
                  className={`filter-pill${hint === value ? ' active' : ''}`}
                  onClick={() => {
                    setHint(value)
                    if (preview) void recognize(preview, value)
                  }}
                  disabled={busy}
                >
                  {text}
                </button>
              ))}
            </div>

            {(busy || processing) && (
              <p className="growth-scan-status">
                {processing === 'crop'
                  ? '正在自动裁边…'
                  : processing === 'enhance'
                    ? '正在优化照片…'
                    : '小芽正在看照片…'}
              </p>
            )}
            {error && <p className="form-error">{error}</p>}

            {result && result.confidence < 0.5 && (
              <p className="growth-scan-banner">识别置信度较低，请核对下面的内容</p>
            )}
            {result?.reason && <p className="form-hint">{result.reason}</p>}

            <section className="growth-scan-section">
              <div className="growth-scan-section-head">
                <h4>身体数据</h4>
                <button type="button" className="btn btn-ghost small" onClick={addRow} disabled={busy}>
                  ＋ 添加一行
                </button>
              </div>
              {rows.length === 0 && <p className="form-hint">这次没有识别到身体数据，可以手动添加。</p>}
              {rows.map((row, index) => {
                const metric = metrics.find((item) => item.id === row.metricId)
                return (
                  <div className="growth-scan-row" key={`${row.metricId}-${index}`}>
                    <label className="growth-check">
                      <input
                        type="checkbox"
                        checked={row.checked}
                        onChange={(e) =>
                          setRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, checked: e.target.checked } : item
                            )
                          )
                        }
                      />
                      <select
                        value={row.metricId}
                        onChange={(e) =>
                          setRows((current) =>
                            current.map((item, i) =>
                              i === index ? { ...item, metricId: e.target.value } : item
                            )
                          )
                        }
                        disabled={busy}
                      >
                        {metrics.map((item) => (
                          <option key={item.id} value={item.id}>
                            {item.emoji} {item.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={row.value}
                      placeholder="数值"
                      onChange={(e) =>
                        setRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, value: e.target.value } : item
                          )
                        )
                      }
                      disabled={busy}
                    />
                    <span className="growth-scan-unit">{metric?.unit}</span>
                    <input
                      type="date"
                      value={row.date}
                      max={todayKey()}
                      onChange={(e) =>
                        setRows((current) =>
                          current.map((item, i) =>
                            i === index ? { ...item, date: e.target.value } : item
                          )
                        )
                      }
                      disabled={busy}
                    />
                    <button
                      type="button"
                      className="btn btn-ghost small"
                      onClick={() => setRows((current) => current.filter((_, i) => i !== index))}
                      disabled={busy}
                    >
                      删除
                    </button>
                  </div>
                )
              })}
            </section>

            <section className="growth-scan-section">
              <label className="growth-scan-switch">
                <input
                  type="checkbox"
                  checked={momentEnabled}
                  onChange={(e) => setMomentEnabled(e.target.checked)}
                  disabled={busy}
                />
                同时记一条成长瞬间
              </label>
              {momentEnabled && (
                <div className="growth-modal">
                  <div className="growth-kind-picker">
                    {GROWTH_MOMENT_KIND_ORDER.map((item) => (
                      <button
                        key={item}
                        type="button"
                        className={`filter-pill${kind === item ? ' active' : ''}`}
                        onClick={() => setKind(item)}
                        disabled={busy}
                      >
                        {GROWTH_MOMENT_KINDS[item].emoji} {GROWTH_MOMENT_KINDS[item].label}
                      </button>
                    ))}
                  </div>
                  <div className="growth-form-row">
                    <div className="form-field">
                      <label htmlFor="scan-title">
                        {kind === 'essay' ? '作文题目' : kind === 'award' ? '奖状名称' : '标题'}
                      </label>
                      <input
                        id="scan-title"
                        value={title}
                        maxLength={40}
                        onChange={(e) => setTitle(e.target.value)}
                        disabled={busy}
                      />
                    </div>
                    <div className="form-field">
                      <label htmlFor="scan-date">日期</label>
                      <input
                        id="scan-date"
                        type="date"
                        value={momentDate}
                        max={todayKey()}
                        onChange={(e) => setMomentDate(e.target.value)}
                        disabled={busy}
                      />
                    </div>
                  </div>
                  <div className="form-field">
                    <label htmlFor="scan-note">
                      {kind === 'award' ? '颁发单位 / 奖项级别' : '想说的话'}
                    </label>
                    <textarea
                      id="scan-note"
                      rows={2}
                      value={note}
                      maxLength={MAX_NOTE}
                      onChange={(e) => setNote(e.target.value)}
                      disabled={busy}
                    />
                  </div>
                  {kind === 'essay' && (
                    <div className="form-field">
                      <label htmlFor="scan-content">作文正文</label>
                      <textarea
                        id="scan-content"
                        rows={6}
                        value={content}
                        maxLength={5000}
                        onChange={(e) => setContent(e.target.value)}
                        disabled={busy}
                      />
                    </div>
                  )}
                </div>
              )}
            </section>
          </>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={(e) => {
            void pickFiles(Array.from(e.target.files ?? []))
            e.target.value = ''
          }}
        />
      </div>

      {cameraOpen && (
        <CameraCapture
          title="拍下要记录的成长"
          hint="把身高尺、视力单或奖状放正，光线亮一点"
          guide="document"
          onClose={() => setCameraOpen(false)}
          onCapture={(captured) => {
            setCameraOpen(false)
            void loadPhoto(captured)
          }}
        />
      )}
    </Modal>
  )
}
