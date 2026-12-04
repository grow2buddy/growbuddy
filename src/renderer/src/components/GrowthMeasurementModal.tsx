import { useState } from 'react'
import type { GrowthMeasurement, GrowthMetric } from '@shared/types'
import { useApp } from '../store'
import { allMetrics, BUILTIN_METRIC_IDS, metricById } from '../lib/growth'
import { nowISO, todayKey, uid } from '../lib/date'
import Modal from './Modal'
import { confirm } from '../lib/confirm'

const RANGES: Record<string, [number, number]> = {
  height: [30, 250],
  weight: [1, 200],
  vision_left: [0, 2000],
  vision_right: [0, 2000]
}

const NOTE_LIMIT = 100

export default function GrowthMeasurementModal({
  childId,
  initial,
  initialMetricId,
  onClose
}: {
  childId: string
  initial?: GrowthMeasurement | null
  initialMetricId?: string
  onClose: () => void
}) {
  const { data, actions } = useApp()
  const customMetrics = data?.growthMetrics ?? []
  const metrics = allMetrics(customMetrics)

  const [metricId, setMetricId] = useState(initial?.metricId ?? initialMetricId ?? 'height')
  const [value, setValue] = useState(initial ? String(initial.value) : '')
  const [date, setDate] = useState(initial?.date ?? todayKey())
  const [note, setNote] = useState(initial?.note ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [newMetricOpen, setNewMetricOpen] = useState(false)
  const [label, setLabel] = useState('')
  const [unit, setUnit] = useState('')
  const [emoji, setEmoji] = useState('📐')
  const [lowerIsBetter, setLowerIsBetter] = useState(false)

  const metric = metricById(customMetrics, metricId) ?? metrics[0]

  const submit = async () => {
    if (!metric) {
      setError('先选择一个指标')
      return
    }
    if (!date || date > todayKey()) {
      setError('日期不能晚于今天')
      return
    }
    const number = Number(value)
    if (!Number.isFinite(number) || value.trim() === '') {
      setError('请填写有效的数值')
      return
    }
    const range = RANGES[metric.id]
    if (range && (number < range[0] || number > range[1])) {
      setError(`${metric.label}请在 ${range[0]}–${range[1]}${metric.unit} 之间`)
      return
    }
    if (newMetricOpen && (!label.trim() || !unit.trim())) {
      setError('请填写新指标的名称和单位')
      return
    }

    setBusy(true)
    setError('')
    let targetMetricId = metric.id
    if (newMetricOpen) {
      const created: GrowthMetric = {
        id: uid('grow_metric'),
        label: label.trim().slice(0, 20),
        unit: unit.trim().slice(0, 8),
        emoji: emoji || '📐',
        lowerIsBetter,
        sort: 10 + customMetrics.length
      }
      if (!actions.saveGrowthMetric(created)) {
        setBusy(false)
        setError('新指标保存失败')
        return
      }
      targetMetricId = created.id
    }

    const existing =
      initial && initial.metricId === targetMetricId && initial.date === date
        ? initial
        : (data?.growthMeasurements ?? []).find(
            (item) =>
              item.childId === childId && item.metricId === targetMetricId && item.date === date
          )
    if (existing && existing.id !== initial?.id) {
      const overwrite = await confirm({
        title: '覆盖这一天的记录？',
        message: `这一天已经有${metric.label}记录了，要用新数值覆盖吗？`,
        confirmText: '覆盖',
        tone: 'warn',
        icon: '✏️'
      })
      if (!overwrite) {
        setBusy(false)
        return
      }
    }

    const measurement: GrowthMeasurement = {
      id: existing?.id ?? uid('grow_m'),
      childId,
      metricId: targetMetricId,
      value: number,
      date,
      at: existing?.at ?? nowISO(),
      by: 'parent',
      note: note.trim() ? note.trim().slice(0, NOTE_LIMIT) : undefined,
      images: existing?.images
    }
    const ok = actions.saveGrowthMeasurement(measurement)
    setBusy(false)
    if (ok) onClose()
  }

  return (
    <Modal
      title={initial ? '编辑身体数据' : '记一条身体数据'}
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
            {busy ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="growth-modal">
        <div className="form-field">
          <label htmlFor="growth-metric">指标</label>
          <select
            id="growth-metric"
            value={newMetricOpen ? '__new__' : metricId}
            onChange={(e) => {
              if (e.target.value === '__new__') {
                setNewMetricOpen(true)
                return
              }
              setNewMetricOpen(false)
              setMetricId(e.target.value)
            }}
            disabled={busy}
          >
            <optgroup label="内置指标">
              {metrics
                .filter((item) => BUILTIN_METRIC_IDS.has(item.id))
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.emoji} {item.label}（{item.unit}）
                  </option>
                ))}
            </optgroup>
            {metrics.some((item) => !BUILTIN_METRIC_IDS.has(item.id)) && (
              <optgroup label="自定义指标">
                {metrics
                  .filter((item) => !BUILTIN_METRIC_IDS.has(item.id))
                  .map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.emoji} {item.label}（{item.unit}）
                    </option>
                  ))}
              </optgroup>
            )}
            <option value="__new__">＋ 新建指标</option>
          </select>
        </div>

        {newMetricOpen && (
          <div className="growth-new-metric">
            <div className="growth-form-row">
              <div className="form-field">
                <label htmlFor="growth-metric-label">指标名称</label>
                <input
                  id="growth-metric-label"
                  value={label}
                  maxLength={20}
                  placeholder="例如：头围"
                  onChange={(e) => setLabel(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="growth-metric-unit">单位</label>
                <input
                  id="growth-metric-unit"
                  value={unit}
                  maxLength={8}
                  placeholder="例如：cm"
                  onChange={(e) => setUnit(e.target.value)}
                />
              </div>
            </div>
            <div className="growth-form-row">
              <div className="form-field">
                <label htmlFor="growth-metric-emoji">图标</label>
                <input
                  id="growth-metric-emoji"
                  className="emoji-input"
                  value={emoji}
                  maxLength={4}
                  onChange={(e) => setEmoji(e.target.value)}
                />
              </div>
              <label className="growth-check">
                <input
                  type="checkbox"
                  checked={lowerIsBetter}
                  onChange={(e) => setLowerIsBetter(e.target.checked)}
                />
                数值越低越好
              </label>
            </div>
          </div>
        )}

        <div className="growth-form-row">
          <div className="form-field">
            <label htmlFor="growth-value">
              数值{metric ? `（${metric.unit}）` : ''}
            </label>
            <input
              id="growth-value"
              type="number"
              step="0.1"
              value={value}
              placeholder={metric?.id === 'height' ? '例如：133' : '例如：28'}
              onChange={(e) => {
                setValue(e.target.value)
                if (error) setError('')
              }}
              autoFocus
            />
          </div>
          <div className="form-field">
            <label htmlFor="growth-measure-date">日期</label>
            <input
              id="growth-measure-date"
              type="date"
              value={date}
              max={todayKey()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="growth-measure-note">备注（可选）</label>
          <input
            id="growth-measure-note"
            value={note}
            maxLength={NOTE_LIMIT}
            placeholder="例如：学校体检"
            onChange={(e) => setNote(e.target.value)}
          />
        </div>

        <p className="form-hint">
          视力度数填正数，例如近视 200 度填 200；同一天同一指标会覆盖旧记录。
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>
    </Modal>
  )
}
