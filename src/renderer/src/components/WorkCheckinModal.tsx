import { useEffect, useRef, useState } from 'react'
import type { Activity, WorkImage } from '@shared/types'
import { useApp } from '../store'
import { enhanceImage, findSimilarWork, hashImage } from '../lib/imaging'
import { prepareImage, persistWorkImage, workImageSrc, type PreparedImage } from '../lib/image'
import CameraCapture from './CameraCapture'
import Modal from './Modal'
import { requestRecording } from '../lib/recorder'
import { confirm } from '../lib/confirm'

const NOTE_LIMIT = 100
const MAX_IMAGES = 3

export default function WorkCheckinModal({
  activity,
  date,
  by = 'child',
  onClose
}: {
  activity: Activity
  date?: string
  by?: 'child' | 'parent'
  onClose: () => void
}) {
  const { data, activeChild, actions } = useApp()
  const [note, setNote] = useState('')
  const [previews, setPreviews] = useState<PreparedImage[]>([])
  const [rawHashes, setRawHashes] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [phase, setPhase] = useState<'check' | 'save' | ''>('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return
    const remaining = MAX_IMAGES - previews.length
    if (remaining <= 0) {
      setError('每个作品最多放 3 张图片，先移除一张再添加吧')
      return
    }
    const picked = files.slice(0, remaining)
    setBusy(true)
    setError(files.length > remaining ? '每个作品最多 3 张图片，已保留前 3 张' : '')
    try {
      const prepared: PreparedImage[] = []
      const hashes: string[] = []
      for (const file of picked) {
        const source = await prepareImage(file)
        let rawHash = ''
        try {
          rawHash = await hashImage(source)
        } catch {
          // 哈希失败时留空，不影响图片保存
        }
        hashes.push(rawHash)
        prepared.push(await enhanceImage(source, 'artwork'))
      }
      setPreviews((current) => [...current, ...prepared].slice(0, MAX_IMAGES))
      setRawHashes((current) => [...current, ...hashes].slice(0, MAX_IMAGES))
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

  const findDuplicate = async (): Promise<{ date: string } | null> => {
    if (previews.length === 0 || !data || !activeChild) return null
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - 14)
    const cutoff = `${cutoffDate.getFullYear()}-${String(cutoffDate.getMonth() + 1).padStart(2, '0')}-${String(cutoffDate.getDate()).padStart(2, '0')}`
    const workIds = new Set(
      data.activities.filter((item) => item.type === 'work').map((item) => item.id)
    )
    const candidates = [...data.checkins]
      .filter(
        (checkin) =>
          checkin.childId === activeChild.id &&
          workIds.has(checkin.activityId) &&
          checkin.date >= cutoff
      )
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 12)
      .flatMap((checkin) =>
        (checkin.images ?? []).slice(0, 1).map((image) => ({
          url: workImageSrc(image) ?? '',
          date: checkin.date
        }))
      )
      .filter((item) => item.url)
    if (candidates.length === 0) return null
    return findSimilarWork(previews, candidates, rawHashes)
  }

  const submit = async () => {
    if (!note.trim()) {
      setError('先写一句“今天做了什么”吧')
      return
    }
    setBusy(true)
    setPhase('check')
    setError('')
    const saved: WorkImage[] = []
    try {
      const duplicate = await findDuplicate()
      if (duplicate) {
        const again = await confirm({
          title: '这张作品好像提交过了',
          message: `它和 ${duplicate.date} 的作品很像，仍要再提交一次吗？`,
          confirmText: '仍然提交',
          cancelText: '换一张',
          tone: 'warn',
          icon: '🔍'
        })
        if (!again) return
      }
      setPhase('save')
      for (const preview of previews) {
        saved.push(await persistWorkImage(preview))
      }
      const ok = actions.checkinWork({
        activityId: activity.id,
        note,
        images: saved,
        date,
        by
      })
      if (ok) {
        onClose()
        return
      }
      // 打卡失败（例如当天重复）时，把刚写入的图片一并清理
      for (const image of saved) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
    } catch (err) {
      for (const image of saved) {
        if (!image.path.startsWith('data:')) void window.babyAPI?.deleteWorkImage(image.path)
      }
      setError(err instanceof Error ? err.message : '保存失败，请稍后再试')
    } finally {
      setBusy(false)
      setPhase('')
    }
  }

  return (
    <Modal
      title={`记录作品 · ${activity.name}`}
      wide
      onClose={() => {
        if (!busy && !cameraOpen) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void submit()} disabled={busy}>
            {busy
              ? phase === 'check'
                ? '正在检查…'
                : phase === 'save'
                  ? '保存中…'
                  : '处理中…'
              : previews.length > 0
                ? '保存作品'
                : '完成打卡'}
          </button>
        </>
      }
    >
      <div className="work-modal">
        <div className="work-task-tag">
          <span>🛠️ 任务作品</span>
          <em>不计入屏幕时间，也不是消遣娱乐</em>
        </div>

        <div className="form-field">
          <label htmlFor="work-note">今天做了什么？</label>
          <textarea
            id="work-note"
            className="work-note-input"
            value={note}
            maxLength={NOTE_LIMIT}
            rows={3}
            placeholder="用一句话说说你的作品，例如：我画了一只住在云朵上的鲸鱼"
            onChange={(e) => {
              setNote(e.target.value)
              if (error) setError('')
            }}
            autoFocus
          />
          <span className="work-note-count">
            {note.length}/{NOTE_LIMIT}
          </span>
        </div>

        <div className="form-field">
          <label>作品图片（最多 {MAX_IMAGES} 张，可不传）</label>
          <div className="work-previews">
            {previews.map((preview, index) => (
              <div className="work-preview-item" key={`${preview.dataUrl.slice(0, 32)}-${index}`}>
                <img src={preview.dataUrl} alt={`作品图片 ${index + 1}`} />
                <button
                  type="button"
                  className="work-preview-remove"
                  title="移除这张图片"
                  onClick={() => {
                    setPreviews((current) => current.filter((_, i) => i !== index))
                    setRawHashes((current) => current.filter((_, i) => i !== index))
                  }}
                  disabled={busy}
                >
                  ×
                </button>
                <span>
                  {preview.width} × {preview.height} · {Math.max(1, Math.round(preview.size / 1024))} KB
                </span>
              </div>
            ))}
            {previews.length < MAX_IMAGES && (
              <div className="work-add-more">
                <span>📷</span>
                <strong>{busy ? '正在处理…' : previews.length === 0 ? '添加作品图片' : '再添加一张'}</strong>
                <em>{previews.length === 0 ? '支持 jpg / png / webp，单张不超过 10MB' : `还能添加 ${MAX_IMAGES - previews.length} 张`}</em>
                <div className="work-add-actions">
                  <button
                    type="button"
                    className="btn btn-secondary small"
                    onClick={() => setCameraOpen(true)}
                    disabled={busy}
                  >
                    用电脑摄像头拍照
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost small"
                    onClick={() => fileRef.current?.click()}
                    disabled={busy}
                  >
                    选择本地图片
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
          <p className="work-paste-hint-line">
            纸上的画、桌上的手工，可以直接<b>用电脑摄像头拍下来</b>，也可以选本地图片或按 <b>Ctrl+V</b> 粘贴剪贴板里的图片
          </p>
          {previews.length === 0 && (
            <p className="work-soft-hint">
              🌱 配一张作品图片会更有成就感，长大后再看会很有意思（不传也可以）
            </p>
          )}
          <p className="form-hint">大图会自动压缩到合适尺寸；图片只保存在这台电脑上，不会上传网络。</p>
        </div>

        <div className="work-record-row">
          <button
            type="button"
            className="btn btn-secondary small"
            onClick={() =>
              requestRecording({
                kind: 'work',
                activityId: activity.id,
                title: `作品录制 · ${activity.name}`
              })
            }
            disabled={busy}
          >
            🎥 录制制作过程
          </button>
          <em>边做边讲，视频会保存到「我的作品 · 视频」</em>
        </div>

        {error && <p className="form-error">{error}</p>}
      </div>

      {cameraOpen && (
        <CameraCapture
          title="拍下你的作品"
          hint="把作品放正、光线亮一点，拍清楚再保存"
          guide="document"
          enhance="artwork"
          onClose={() => setCameraOpen(false)}
          onCapture={async (image) => {
            let hash = ''
            try {
              hash = await hashImage(image)
            } catch {
              // 哈希失败时只影响去重提示
            }
            setPreviews((current) => [...current, image].slice(0, MAX_IMAGES))
            setRawHashes((current) => [...current, hash].slice(0, MAX_IMAGES))
            setCameraOpen(false)
          }}
        />
      )}
    </Modal>
  )
}
