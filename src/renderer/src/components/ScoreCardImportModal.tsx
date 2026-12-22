import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { ChildStage } from '@shared/epic'
import { STUDY_STAGE_LABELS, type StudyScore } from '@shared/study'
import { useApp } from '../store'
import { nowISO, todayKey, uid } from '../lib/date'
import { prepareImage, type PreparedImage } from '../lib/image'
import { recognizeScoreCard } from '../lib/studyReview'
import { resolveChildStage, subjectEmoji } from '../lib/study'
import CameraCapture from './CameraCapture'
import Modal from './Modal'

interface Row {
  selected: boolean
  subject: string
  score: number
  fullScore: number
  rank?: number
}

interface Props {
  onClose: () => void
  onManual?: () => void
}

export default function ScoreCardImportModal({ onClose, onManual }: Props) {
  const { data, activeChild, actions } = useApp()
  const [preview, setPreview] = useState<PreparedImage | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [examName, setExamName] = useState('期中考试')
  const [date, setDate] = useState(todayKey())
  const [warnings, setWarnings] = useState<string[]>([])
  const stage: ChildStage =
    (activeChild ? resolveChildStage(activeChild, todayKey()).stage : null) ?? 'lower'

  const recognize = async () => {
    if (!data || !preview) return
    setBusy(true)
    setError('')
    const result = await recognizeScoreCard(data, preview)
    setBusy(false)
    if (!result.ok || !result.card) {
      setError(result.error ?? '识别失败，请改用手动录入')
      return
    }
    setRows(
      result.card.items.map((item) => ({
        selected: true,
        subject: item.subject,
        score: item.score,
        fullScore: item.fullScore,
        rank: item.rank
      }))
    )
    if (result.card.examName) setExamName(result.card.examName)
    if (result.card.date) setDate(result.card.date)
    setWarnings(result.card.warnings)
  }

  const submit = () => {
    if (!data || !activeChild || !rows) return
    const chosen = rows.filter((row) => row.selected)
    if (chosen.length === 0) {
      setError('请至少选择一科')
      return
    }
    const at = nowISO()
    let saved = 0
    for (const row of chosen) {
      const record: StudyScore = {
        id: uid('score'),
        childId: activeChild.id,
        stage,
        subject: row.subject.trim().slice(0, 12),
        examName: examName.trim().slice(0, 40) || '考试成绩',
        date,
        score: Math.round(row.score),
        fullScore: Math.round(row.fullScore),
        rank: row.rank,
        at,
        by: 'parent',
        createdAt: at,
        updatedAt: at
      }
      if (actions.saveStudyScore(record)) saved += 1
    }
    if (saved === 0) {
      setError('没有保存成功，请检查成绩与满分')
      return
    }
    onClose()
  }

  const updateRow = (index: number, patch: Partial<Row>) => {
    setRows((current) =>
      current ? current.map((row, i) => (i === index ? { ...row, ...patch } : row)) : current
    )
  }

  return (
    <Modal
      title="拍照识别成绩单"
      subtitle="拍一张整页成绩单，核对后一次导入"
      icon="📷"
      variant="study"
      wide
      onClose={() => {
        if (!busy && !cameraOpen) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          {rows ? (
            <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
              导入 {rows.filter((row) => row.selected).length} 条
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void recognize()}
              disabled={busy || !preview}
            >
              {busy ? '识别中…' : '开始识别'}
            </button>
          )}
        </>
      }
    >
      <div className="study-modal">
        <div className="study-steps" aria-hidden="true">
          <span className={preview ? 'done' : 'active'}>
            <b>1</b>拍照
          </span>
          <i />
          <span className={rows ? 'done' : preview ? 'active' : ''}>
            <b>2</b>识别
          </span>
          <i />
          <span className={rows ? 'active' : ''}>
            <b>3</b>核对导入
          </span>
        </div>

        <div className="study-scan">
          {preview ? (
            <>
              <button
                type="button"
                className="study-scan-zoom"
                title="点击查看大图"
                aria-label="预览成绩单"
                onClick={() => setLightbox(preview.dataUrl)}
              >
                <img src={preview.dataUrl} alt="成绩单预览" />
              </button>
              <span className="study-scan-badge">已选择照片</span>
            </>
          ) : (
            <div className="study-scan-empty">
              <span aria-hidden="true">📄</span>
              <strong>把成绩单拍进框里</strong>
              <p>整页拍清楚，小芽会识别出各科成绩</p>
            </div>
          )}
        </div>
        <div className="study-scan-actions">
          <button
            type="button"
            className="btn btn-secondary small"
            disabled={busy}
            onClick={() => setCameraOpen(true)}
          >
            {preview ? '重新拍照' : '📷 拍照'}
          </button>
          <label className="btn btn-ghost small study-file-label">
            选择图片
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                setBusy(true)
                prepareImage(file)
                  .then((image) => {
                    setPreview(image)
                    setRows(null)
                    setError('')
                  })
                  .catch((err: unknown) =>
                    setError(err instanceof Error ? err.message : '图片处理失败')
                  )
                  .finally(() => setBusy(false))
              }}
            />
          </label>
          {onManual && (
            <button type="button" className="btn btn-ghost small" onClick={onManual} disabled={busy}>
              改用手动录入
            </button>
          )}
        </div>

        {rows && (
          <div className="study-import">
            <div className="study-form-block">
              <div className="study-form-block-head">
                <span className="study-form-block-icon" aria-hidden="true">
                  🗂️
                </span>
                <div>
                  <strong>这次是哪场考试</strong>
                  <span>学段：{STUDY_STAGE_LABELS[stage]}；请核对后导入</span>
                </div>
              </div>
              <div className="study-row">
                <label className="form-field">
                  <span>考试名称</span>
                  <input value={examName} maxLength={40} onChange={(e) => setExamName(e.target.value)} />
                </label>
                <label className="form-field">
                  <span>日期</span>
                  <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </label>
              </div>
            </div>

            <ul className="study-import-list">
              {rows.map((row, index) => (
                <li key={index} className={`study-import-row ${row.selected ? 'selected' : ''}`}>
                  <label className="study-import-check">
                    <input
                      type="checkbox"
                      checked={row.selected}
                      onChange={(e) => updateRow(index, { selected: e.target.checked })}
                      aria-label={`导入${row.subject}`}
                    />
                    <span aria-hidden="true" />
                  </label>
                  <span className="study-import-emoji" aria-hidden="true">
                    {subjectEmoji(row.subject)}
                  </span>
                  <input
                    className="study-import-subject"
                    value={row.subject}
                    maxLength={12}
                    onChange={(e) => updateRow(index, { subject: e.target.value })}
                  />
                  <div className="study-import-scorebox">
                    <input
                      className="study-import-score"
                      value={String(row.score)}
                      inputMode="decimal"
                      onChange={(e) =>
                        updateRow(index, { score: Number(e.target.value) || 0 })
                      }
                    />
                    <em>/</em>
                    <input
                      className="study-import-score"
                      value={String(row.fullScore)}
                      inputMode="decimal"
                      onChange={(e) =>
                        updateRow(index, { fullScore: Number(e.target.value) || 0 })
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {warnings.length > 0 && (
          <ul className="study-warnings">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
        {error && <p className="form-error">{error}</p>}
        {!rows && (
          <p className="study-tip">
            <span aria-hidden="true">🔒</span>
            识别在本机完成，照片不会上传到任何服务器。
          </p>
        )}
      </div>

      {cameraOpen && (
        <CameraCapture
          title="拍下成绩单"
          hint="把成绩单放平、光线均匀，拍清楚再识别"
          guide="document"
          enhance="document"
          onClose={() => setCameraOpen(false)}
          onCapture={async (image) => {
            setPreview(image)
            setRows(null)
            setError('')
            setCameraOpen(false)
          }}
        />
      )}
      {lightbox &&
        createPortal(
          <div className="study-lightbox" onMouseDown={() => setLightbox(null)}>
            <img
              src={lightbox}
              alt="成绩单"
              onMouseDown={(event) => event.stopPropagation()}
            />
            <button
              type="button"
              className="study-lightbox-close"
              onClick={() => setLightbox(null)}
              aria-label="关闭图片"
            >
              ✕
            </button>
          </div>,
          document.body
        )}
    </Modal>
  )
}
