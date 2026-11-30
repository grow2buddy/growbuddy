import { useRef, useState } from 'react'
import type { ChildStage } from '@shared/epic'
import { STUDY_STAGE_LABELS, STUDY_SUBJECTS, type StudyScore } from '@shared/study'
import type { WorkImage } from '@shared/types'
import { useApp } from '../store'
import { nowISO, todayKey, uid } from '../lib/date'
import { prepareImage, persistWorkImage, workImageSrc, type PreparedImage } from '../lib/image'
import { ratingForScore } from '../lib/studySchedule'
import { subjectsForStage } from '../lib/study'
import CameraCapture from './CameraCapture'
import Modal from './Modal'

const MAX_IMAGES = 2

interface Props {
  score?: StudyScore
  by?: 'child' | 'parent'
  onClose: () => void
}

export default function StudyScoreModal({ score, by = 'parent', onClose }: Props) {
  const { data, activeChild, actions } = useApp()
  const child = data?.children.find((item) => item.id === score?.childId) ?? activeChild
  const [stage, setStage] = useState<ChildStage>(score?.stage ?? child?.stage ?? 'lower')
  const [subject, setSubject] = useState(score?.subject ?? '')
  const [customSubject, setCustomSubject] = useState('')
  const [examName, setExamName] = useState(score?.examName ?? '')
  const [date, setDate] = useState(score?.date ?? todayKey())
  const [scoreText, setScoreText] = useState(score ? String(score.score) : '')
  const [fullText, setFullText] = useState(score ? String(score.fullScore) : '100')
  const [rankText, setRankText] = useState(score?.rank ? String(score.rank) : '')
  const [classSizeText, setClassSizeText] = useState(
    score?.classSize ? String(score.classSize) : ''
  )
  const [points, setPoints] = useState<string[]>(score?.knowledgePoints ?? [])
  const [pointInput, setPointInput] = useState('')
  const [note, setNote] = useState(score?.note ?? '')
  const [existing, setExisting] = useState<WorkImage[]>(score?.images ?? [])
  const [fresh, setFresh] = useState<PreparedImage[]>([])
  const [cameraOpen, setCameraOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement | null>(null)

  if (!data || !child) return null

  const subjectOptions = subjectsForStage(stage)
  const chosenSubject = subject || subjectOptions[0]?.name || '语文'

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return
    const remaining = MAX_IMAGES - existing.length - fresh.length
    if (remaining <= 0) {
      setError('最多 2 张成绩单照片')
      return
    }
    setBusy(true)
    try {
      const prepared: PreparedImage[] = []
      for (const file of files.slice(0, remaining)) prepared.push(await prepareImage(file))
      setFresh((current) => [...current, ...prepared].slice(0, MAX_IMAGES))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败，请换一张试试')
    } finally {
      setBusy(false)
    }
  }

  const addPoint = () => {
    const name = pointInput.trim().slice(0, 16)
    if (!name) return
    if (points.includes(name)) {
      setPointInput('')
      return
    }
    if (points.length >= 8) {
      setError('知识点最多 8 个')
      return
    }
    setPoints((current) => [...current, name])
    setPointInput('')
  }

  const submit = async () => {
    if (busy) return
    if (!examName.trim()) {
      setError('请填写考试名称')
      return
    }
    const value = Number(scoreText)
    const full = Number(fullText)
    if (!Number.isFinite(value) || !Number.isFinite(full) || full <= 0 || value < 0 || value > full) {
      setError('请检查得分与满分')
      return
    }
    setBusy(true)
    setError('')
    const saved: WorkImage[] = []
    try {
      const allImages = [...existing]
      for (const preview of fresh) {
        const image = await persistWorkImage(preview)
        saved.push(image)
        allImages.push(image)
      }
      const rank = Math.round(Number(rankText))
      const classSize = Math.round(Number(classSizeText))
      const at = nowISO()
      const record: StudyScore = {
        id: score?.id ?? uid('score'),
        childId: score?.childId ?? child.id,
        stage,
        subject: chosenSubject.trim().slice(0, 12),
        examName: examName.trim().slice(0, 40),
        date,
        score: Math.round(value),
        fullScore: Math.round(full),
        rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
        classSize: Number.isFinite(classSize) && classSize > 0 ? classSize : undefined,
        images: allImages.length > 0 ? allImages : undefined,
        knowledgePoints: points,
        note: note.trim().slice(0, 200) || undefined,
        at: score?.at ?? at,
        by,
        createdAt: score?.createdAt ?? at,
        updatedAt: at
      }
      if (!actions.saveStudyScore(record)) {
        for (const image of saved) {
          if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
        }
        setBusy(false)
        return
      }
      const rating = ratingForScore(record.score, record.fullScore)
      for (const point of points) {
        actions.reviewStudyKnowledge({
          childId: record.childId,
          subject: record.subject,
          name: point,
          rating,
          at
        })
      }
      onClose()
    } catch (err) {
      for (const image of saved) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试')
      setBusy(false)
    }
  }

  return (
    <Modal
      title={score ? '编辑成绩' : '手动录入成绩'}
      wide
      onClose={() => {
        if (!busy && !cameraOpen) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void submit()}
            disabled={busy}
          >
            {busy ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="study-modal">
        <div className="study-row">
          <label className="form-field">
            <span>学段</span>
            <select value={stage} onChange={(e) => setStage(e.target.value as ChildStage)}>
              {(Object.keys(STUDY_STAGE_LABELS) as ChildStage[]).map((key) => (
                <option key={key} value={key}>
                  {STUDY_STAGE_LABELS[key]}
                </option>
              ))}
            </select>
          </label>
          <label className="form-field">
            <span>考试名称</span>
            <input
              value={examName}
              maxLength={40}
              placeholder="如 期中考试 / 单元测验"
              onChange={(e) => setExamName(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span>考试日期</span>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>

        <div className="form-field">
          <span>学科</span>
          <div className="study-chips">
            {subjectOptions.map((option) => (
              <button
                key={option.name}
                type="button"
                className={`study-chip ${chosenSubject === option.name ? 'active' : ''}`}
                onClick={() => {
                  setSubject(option.name)
                  setCustomSubject('')
                }}
              >
                {option.emoji} {option.name}
              </button>
            ))}
            {STUDY_SUBJECTS.filter(
              (option) => !subjectOptions.some((item) => item.name === option.name)
            )
              .slice(0, 4)
              .map((option) => (
                <button
                  key={option.name}
                  type="button"
                  className={`study-chip ${chosenSubject === option.name ? 'active' : ''}`}
                  onClick={() => {
                    setSubject(option.name)
                    setCustomSubject('')
                  }}
                >
                  {option.emoji} {option.name}
                </button>
              ))}
          </div>
          <input
            value={customSubject}
            maxLength={12}
            placeholder="其他学科"
            onChange={(e) => {
              setCustomSubject(e.target.value)
              setSubject(e.target.value)
            }}
          />
        </div>

        <div className="study-row">
          <label className="form-field">
            <span>得分</span>
            <input
              value={scoreText}
              inputMode="decimal"
              placeholder="如 95"
              onChange={(e) => setScoreText(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span>满分</span>
            <input
              value={fullText}
              inputMode="decimal"
              placeholder="100"
              onChange={(e) => setFullText(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span>班级排名（可选）</span>
            <input
              value={rankText}
              inputMode="numeric"
              placeholder="如 3"
              onChange={(e) => setRankText(e.target.value)}
            />
          </label>
          <label className="form-field">
            <span>班级人数（可选）</span>
            <input
              value={classSizeText}
              inputMode="numeric"
              placeholder="如 42"
              onChange={(e) => setClassSizeText(e.target.value)}
            />
          </label>
        </div>

        <div className="form-field">
          <span>知识点（最多 8 个）</span>
          <div className="study-chips">
            {points.map((point) => (
              <button
                key={point}
                type="button"
                className="study-chip active"
                onClick={() => setPoints((list) => list.filter((item) => item !== point))}
              >
                {point} ×
              </button>
            ))}
          </div>
          <div className="study-point-add">
            <input
              value={pointInput}
              maxLength={16}
              placeholder="如 分数加减、单词拼写"
              onChange={(e) => setPointInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addPoint()
                }
              }}
            />
            <button type="button" className="btn btn-secondary small" onClick={addPoint}>
              添加
            </button>
          </div>
        </div>

        <label className="form-field">
          <span>备注（可选）</span>
          <input
            value={note}
            maxLength={200}
            placeholder="如 这次作文扣分在结构上"
            onChange={(e) => setNote(e.target.value)}
          />
        </label>

        <div className="form-field">
          <span>成绩单照片（可选，最多 {MAX_IMAGES} 张）</span>
          <div className="study-image-grid">
            {existing.map((image, index) => (
              <div className="study-image-item" key={`exist-${image.path}-${index}`}>
                <img src={workImageSrc(image)} alt="成绩单" />
                <button
                  type="button"
                  className="study-image-remove"
                  title="移除"
                  disabled={busy}
                  onClick={() => setExisting(existing.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
            {fresh.map((preview, index) => (
              <div className="study-image-item" key={`new-${index}`}>
                <img src={preview.dataUrl} alt="待保存的成绩单" />
                <button
                  type="button"
                  className="study-image-remove"
                  title="移除"
                  disabled={busy}
                  onClick={() => setFresh(fresh.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          {existing.length + fresh.length < MAX_IMAGES && (
            <div className="study-image-actions">
              <button
                type="button"
                className="btn btn-secondary small"
                disabled={busy}
                onClick={() => setCameraOpen(true)}
              >
                📷 拍照
              </button>
              <button
                type="button"
                className="btn btn-ghost small"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
              >
                选择图片
              </button>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => {
              void addFiles(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </div>

        <p className="form-hint">
          录入成绩后，相关的知识点会按得分率安排下一次复习。
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>

      {cameraOpen && (
        <CameraCapture
          title="拍下成绩单"
          hint="把成绩单放平、光线均匀，拍清楚再保存"
          guide="document"
          enhance="document"
          onClose={() => setCameraOpen(false)}
          onCapture={async (image) => {
            setFresh((current) => [...current, image].slice(0, MAX_IMAGES))
            setCameraOpen(false)
          }}
        />
      )}
    </Modal>
  )
}
