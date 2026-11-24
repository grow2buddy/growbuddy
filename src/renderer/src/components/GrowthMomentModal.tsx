import { useEffect, useRef, useState } from 'react'
import type { GrowthMoment, GrowthMomentKind, WorkImage } from '@shared/types'
import { useApp } from '../store'
import {
  GROWTH_MOMENT_KINDS,
  GROWTH_MOMENT_KIND_ORDER
} from '../lib/growth'
import { enhanceImage } from '../lib/imaging'
import {
  prepareImage,
  persistWorkImage,
  workImageSrc,
  type PreparedImage
} from '../lib/image'
import { nowISO, todayKey, uid } from '../lib/date'
import CameraCapture from './CameraCapture'
import Modal from './Modal'

const TITLE_LIMIT = 40
const NOTE_LIMIT = 500
const CONTENT_LIMIT = 5000
const TAGS_LIMIT = 6
const MAX_IMAGES = 3

const EMOJI_CHOICES = ['🎉', '✍️', '🏆', '💬', '🌟', '🩺', '📝', '🥇', '📚', '🎨', '🚲', '🦷']

export default function GrowthMomentModal({
  childId,
  initial,
  onClose
}: {
  childId: string
  initial?: GrowthMoment | null
  onClose: () => void
}) {
  const { actions } = useApp()
  const [kind, setKind] = useState<GrowthMomentKind>(initial?.kind ?? 'first')
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.date ?? todayKey())
  const [note, setNote] = useState(initial?.note ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [emoji, setEmoji] = useState(initial?.emoji ?? GROWTH_MOMENT_KINDS.first.emoji)
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join('，'))
  const [existing, setExisting] = useState<WorkImage[]>(initial?.images ?? [])
  const [previews, setPreviews] = useState<PreparedImage[]>([])
  const [removed, setRemoved] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const totalImages = existing.length + previews.length

  const changeKind = (next: GrowthMomentKind) => {
    const previousDefault = GROWTH_MOMENT_KINDS[kind].emoji
    setKind(next)
    if (!emoji || emoji === previousDefault) setEmoji(GROWTH_MOMENT_KINDS[next].emoji)
  }

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return
    const remaining = MAX_IMAGES - totalImages
    if (remaining <= 0) {
      setError('最多放 3 张图片，先移除一张再添加吧')
      return
    }
    setBusy(true)
    setError('')
    try {
      const prepared: PreparedImage[] = []
      for (const file of files.slice(0, remaining)) {
        prepared.push(await enhanceImage(await prepareImage(file), 'photo'))
      }
      setPreviews((current) => [...current, ...prepared].slice(0, MAX_IMAGES - existing.length))
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片处理失败，请换一张试试')
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items
      if (!items) return
      const files: File[] = []
      for (const item of Array.from(items)) {
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile()
          if (file) files.push(file)
        }
      }
      if (files.length > 0) {
        event.preventDefault()
        void addFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  const submit = async () => {
    if (!title.trim()) {
      setError('先写一句标题吧')
      return
    }
    if (!date || date > todayKey()) {
      setError('日期不能晚于今天')
      return
    }
    setBusy(true)
    setError('')
    const savedNew: WorkImage[] = []
    try {
      for (const preview of previews) {
        savedNew.push(await persistWorkImage(preview))
      }
      const tags = Array.from(
        new Set(
          tagsText
            .split(/[,，、\s]+/)
            .map((tag) => tag.trim())
            .filter(Boolean)
        )
      )
        .slice(0, TAGS_LIMIT)
        .map((tag) => tag.slice(0, 12))
      const moment: GrowthMoment = {
        id: initial?.id ?? uid('grow_e'),
        childId: initial?.childId ?? childId,
        kind,
        title: title.trim().slice(0, TITLE_LIMIT),
        note: note.trim() ? note.trim().slice(0, NOTE_LIMIT) : undefined,
        content: kind === 'essay' && content.trim() ? content.slice(0, CONTENT_LIMIT) : undefined,
        date,
        at: initial?.at ?? nowISO(),
        by: 'parent',
        emoji,
        tags: tags.length > 0 ? tags : undefined,
        images: [...existing, ...savedNew].length > 0 ? [...existing, ...savedNew] : undefined
      }
      const ok = actions.saveGrowthMoment(moment)
      if (ok) {
        for (const path of removed) {
          if (!path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(path)
        }
        onClose()
        return
      }
      for (const image of savedNew) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
    } catch (err) {
      for (const image of savedNew) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={initial ? '编辑成长记录' : '记一笔成长'}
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
            disabled={busy || !title.trim()}
          >
            {busy ? '保存中…' : '保存'}
          </button>
        </>
      }
    >
      <div className="growth-modal">
        <div className="form-field">
          <label>是什么类型的成长？</label>
          <div className="growth-kind-picker">
            {GROWTH_MOMENT_KIND_ORDER.map((item) => (
              <button
                key={item}
                type="button"
                className={`filter-pill${kind === item ? ' active' : ''}`}
                onClick={() => changeKind(item)}
                disabled={busy}
              >
                {GROWTH_MOMENT_KINDS[item].emoji} {GROWTH_MOMENT_KINDS[item].label}
              </button>
            ))}
          </div>
        </div>

        <div className="growth-form-row">
          <div className="form-field">
            <label htmlFor="growth-title">
              {kind === 'essay' ? '作文题目' : kind === 'award' ? '奖状名称' : '标题'}
            </label>
            <input
              id="growth-title"
              value={title}
              maxLength={TITLE_LIMIT}
              placeholder={
                kind === 'essay'
                  ? '例如：我的妈妈'
                  : kind === 'award'
                    ? '例如：阅读之星'
                    : '例如：第一次自己系鞋带'
              }
              onChange={(e) => {
                setTitle(e.target.value)
                if (error) setError('')
              }}
              autoFocus
            />
            <span className="growth-count">
              {title.length}/{TITLE_LIMIT}
            </span>
          </div>
          <div className="form-field">
            <label htmlFor="growth-date">日期</label>
            <input
              id="growth-date"
              type="date"
              value={date}
              max={todayKey()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>
        </div>

        <div className="form-field">
          <label>选一个小图标</label>
          <div className="growth-emoji-row">
            {EMOJI_CHOICES.map((item) => (
              <button
                key={item}
                type="button"
                className={`growth-emoji${emoji === item ? ' active' : ''}`}
                onClick={() => setEmoji(item)}
                disabled={busy}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="growth-note">
            {kind === 'award' ? '颁发单位 / 奖项级别' : kind === 'essay' ? '点评或摘要' : '想说的话'}
          </label>
          <textarea
            id="growth-note"
            rows={3}
            value={note}
            maxLength={NOTE_LIMIT}
            placeholder={
              kind === 'award'
                ? '例如：学校 · 三好学生'
                : '记下当时的场景、孩子说的话或你的心情'
            }
            onChange={(e) => setNote(e.target.value)}
          />
          <span className="growth-count">
            {note.length}/{NOTE_LIMIT}
          </span>
        </div>

        {kind === 'essay' && (
          <div className="form-field">
            <label htmlFor="growth-content">作文正文</label>
            <textarea
              id="growth-content"
              rows={10}
              className="growth-essay-input"
              value={content}
              maxLength={CONTENT_LIMIT}
              placeholder="把孩子的作文正文粘贴或敲在这里，长大后再读会很有意义"
              onChange={(e) => setContent(e.target.value)}
            />
            <span className="growth-count">
              {content.length}/{CONTENT_LIMIT}
            </span>
          </div>
        )}

        <div className="form-field">
          <label htmlFor="growth-tags">标签（可选，用逗号分隔，最多 {TAGS_LIMIT} 个）</label>
          <input
            id="growth-tags"
            value={tagsText}
            placeholder="例如：阅读，坚持"
            onChange={(e) => setTagsText(e.target.value)}
          />
        </div>

        <div className="form-field">
          <label>照片（最多 {MAX_IMAGES} 张，可不传）</label>
          <div className="work-previews growth-image-row">
            {existing.map((image, index) => (
              <div className="work-preview-item" key={`existing-${image.path}-${index}`}>
                <img src={workImageSrc(image)} alt={`成长照片 ${index + 1}`} />
                <button
                  type="button"
                  className="work-preview-remove"
                  title="移除这张图片"
                  disabled={busy}
                  onClick={() => {
                    setExisting((current) => current.filter((_, i) => i !== index))
                    setRemoved((current) => [...current, image.path])
                  }}
                >
                  ×
                </button>
              </div>
            ))}
            {previews.map((preview, index) => (
              <div className="work-preview-item" key={`preview-${preview.dataUrl.slice(0, 24)}-${index}`}>
                <img src={preview.dataUrl} alt={`新照片 ${index + 1}`} />
                <button
                  type="button"
                  className="work-preview-remove"
                  title="移除这张图片"
                  disabled={busy}
                  onClick={() => setPreviews((current) => current.filter((_, i) => i !== index))}
                >
                  ×
                </button>
              </div>
            ))}
            {totalImages < MAX_IMAGES && (
              <div className="work-add-more">
                <span>📷</span>
                <strong>{busy ? '正在处理…' : '添加照片'}</strong>
                <div className="work-add-actions">
                  <button
                    type="button"
                    className="btn btn-secondary small"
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
                    选择图片
                  </button>
                </div>
              </div>
            )}
          </div>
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
          <p className="form-hint">图片只保存在这台电脑上，不会上传网络。</p>
        </div>

        {error && <p className="form-error">{error}</p>}
      </div>

      {cameraOpen && (
        <CameraCapture
          title="拍下成长瞬间"
          hint="把奖状、作文或作品放正，光线亮一点再拍"
          guide="document"
          enhance="photo"
          onClose={() => setCameraOpen(false)}
          onCapture={(image) => {
            setPreviews((current) => [...current, image].slice(0, MAX_IMAGES - existing.length))
            setCameraOpen(false)
          }}
        />
      )}
    </Modal>
  )
}
