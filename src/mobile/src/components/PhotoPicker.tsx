import { useEffect, useRef, useState } from 'react'
import type { WorkImage } from '@shared/types'
import { compressImage, deleteLocalImage, localImageUrl, saveLocalImage } from '../lib/image'

interface Props {
  value: WorkImage[]
  onChange: (images: WorkImage[]) => void
  max?: number
}

export default function PhotoPicker({ value, onChange, max = 3 }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [previews, setPreviews] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void (async () => {
      const next: Record<string, string> = {}
      for (const image of value) {
        if (!image.path.startsWith('local:')) continue
        const url = await localImageUrl(image.path)
        if (url) next[image.path] = url
      }
      if (alive) setPreviews(next)
    })()
    return () => {
      alive = false
    }
  }, [value])

  const pick = () => {
    setError(null)
    inputRef.current?.click()
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || !files.length) return
    setBusy(true)
    setError(null)
    try {
      const remaining = max - value.length
      const picked = Array.from(files).slice(0, Math.max(0, remaining))
      const added: WorkImage[] = []
      for (const file of picked) {
        try {
          const compressed = await compressImage(file)
          const path = await saveLocalImage(compressed)
          added.push({
            path,
            width: compressed.width,
            height: compressed.height,
            size: compressed.size,
            mime: compressed.mime
          })
        } catch {
          setError('有图片处理失败，请换一张试试')
        }
      }
      if (added.length) onChange([...value, ...added])
    } finally {
      setBusy(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const remove = (path: string) => {
    if (path.startsWith('local:')) void deleteLocalImage(path)
    onChange(value.filter((image) => image.path !== path))
  }

  return (
    <div className="photo-picker">
      <div className="photo-grid">
        {value.map((image) => (
          <div key={image.path} className="photo-item">
            {previews[image.path] ? (
              <img src={previews[image.path]} alt="作品照片" />
            ) : (
              <span className="photo-loading">…</span>
            )}
            <button
              type="button"
              className="photo-remove"
              onClick={() => remove(image.path)}
              aria-label="移除照片"
            >
              ✕
            </button>
          </div>
        ))}
        {value.length < max && (
          <button type="button" className="photo-add" onClick={pick} disabled={busy}>
            <span aria-hidden="true">📷</span>
            <span>{busy ? '处理中…' : '拍照 / 相册'}</span>
          </button>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(event) => void handleFiles(event.target.files)}
      />
      {error && <p className="field-error">{error}</p>}
    </div>
  )
}
