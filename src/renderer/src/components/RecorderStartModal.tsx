import { useEffect, useMemo, useState } from 'react'
import { RECORDING_TITLE_LIMIT } from '@shared/recordings'
import type { CaptureSource } from '@shared/types'
import { isAndroid } from '../lib/native'
import type { RecorderPreset } from '../lib/recorder'
import Modal from './Modal'

export default function RecorderStartModal({
  preset,
  busy = false,
  onClose,
  onStart
}: {
  preset: RecorderPreset
  busy?: boolean
  onClose: () => void
  onStart: (sourceId: string, preset: RecorderPreset) => void
}) {
  const [sources, setSources] = useState<CaptureSource[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [title, setTitle] = useState(preset.title)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    if (isAndroid()) {
      setLoading(false)
      setError('Android 平板端暂不支持录屏，请在桌面端使用')
      return
    }
    void (async () => {
      const list = (await window.babyAPI?.recorderListSources()) ?? []
      if (!alive) return
      setSources(list)
      setSelectedId(list[0]?.id ?? null)
      setLoading(false)
      if (list.length === 0) setError('没有找到可录制的屏幕或窗口，请检查系统录屏权限')
    })()
    return () => {
      alive = false
    }
  }, [])

  const screens = useMemo(() => sources.filter((source) => source.kind === 'screen'), [sources])
  const windows = useMemo(() => sources.filter((source) => source.kind === 'window'), [sources])

  const submit = () => {
    if (!selectedId) {
      setError('先选择一个要录制的屏幕或窗口')
      return
    }
    onStart(selectedId, { ...preset, title: title.trim() || preset.title })
  }

  const renderSource = (source: CaptureSource) => (
    <button
      key={source.id}
      type="button"
      className={`recorder-source-card ${selectedId === source.id ? 'active' : ''}`}
      onClick={() => {
        setSelectedId(source.id)
        if (error) setError('')
      }}
      disabled={busy}
    >
      {source.thumbnail ? (
        <img src={source.thumbnail} alt={source.name} />
      ) : (
        <span className="recorder-source-fallback">{source.kind === 'screen' ? '🖥️' : '🪟'}</span>
      )}
      <strong>{source.name}</strong>
      <em>{source.kind === 'screen' ? '整个屏幕' : '应用窗口'}</em>
    </button>
  )

  return (
    <Modal
      title="录一段视频"
      wide
      onClose={() => {
        if (!busy) onClose()
      }}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            取消
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={submit}
            disabled={busy || loading || !selectedId}
          >
            {busy ? '正在开始…' : '开始录制'}
          </button>
        </>
      }
    >
      <div className="recorder-start">
        <p className="recorder-start-hint">
          选择要录制的屏幕或窗口。录制时只采集这一块画面，不会上传网络。
        </p>

        {loading ? (
          <div className="recorder-loading">正在查找可录制的画面…</div>
        ) : (
          <>
            {screens.length > 0 && (
              <div className="recorder-source-group">
                <h4>整个屏幕</h4>
                <div className="recorder-source-grid">{screens.map(renderSource)}</div>
              </div>
            )}
            {windows.length > 0 && (
              <div className="recorder-source-group">
                <h4>应用窗口</h4>
                <div className="recorder-source-grid">{windows.map(renderSource)}</div>
              </div>
            )}
          </>
        )}

        <div className="form-field">
          <label htmlFor="recording-title">视频名字</label>
          <input
            id="recording-title"
            type="text"
            value={title}
            maxLength={RECORDING_TITLE_LIMIT}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="例如：我做的纸飞机"
            disabled={busy}
          />
          <span className="form-hint">
            {title.length}/{RECORDING_TITLE_LIMIT} 字，之后可以在「我的作品 · 视频」里找到
          </span>
        </div>

        {error && <p className="form-error">{error}</p>}
      </div>
    </Modal>
  )
}
