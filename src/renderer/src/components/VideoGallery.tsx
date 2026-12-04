import { useMemo, useState } from 'react'
import { formatRecordingDuration, recordingKindLabel } from '@shared/recordings'
import type { Recording } from '@shared/types'
import { useApp } from '../store'
import { formatCN, timeLabel } from '../lib/date'
import { recordingSrc } from '../lib/recorder'
import Modal from './Modal'
import { confirm } from '../lib/confirm'

export default function VideoGallery({ mode }: { mode: 'child' | 'parent' }) {
  const { data, activeChild, actions } = useApp()
  const [selectedId, setSelectedId] = useState<string | null>(null)

  const recordings = useMemo(() => {
    if (!data || !activeChild) return []
    return (data.recordings ?? [])
      .filter((item) => item.childId === activeChild.id)
      .sort((a, b) => (a.at < b.at ? 1 : -1))
  }, [data, activeChild])

  if (!data || !activeChild) return null

  const selected = selectedId ? recordings.find((item) => item.id === selectedId) ?? null : null

  const remove = async (recording: Recording) => {
    const ok = await confirm({
      title: '删除这段视频？',
      message: '视频文件会一起清理。',
      confirmText: '删除视频',
      tone: 'danger',
      icon: '🎬'
    })
    if (!ok) return
    actions.deleteRecording(recording.id)
    setSelectedId(null)
  }

  if (recordings.length === 0) {
    return (
      <div className="empty-card">
        {mode === 'parent'
          ? `${activeChild.name}还没有录屏。可以让孩子在作品打卡或史诗关卡里点「录制」，记录下创作和闯关的过程。`
          : '还没有视频。点右下角的「🎥 录屏」，或者在做作品、闯关时点「录制」，就能把过程留下来啦！'}
      </div>
    )
  }

  return (
    <div className="video-gallery">
      <div className="video-grid">
        {recordings.map((recording) => (
          <button
            key={recording.id}
            type="button"
            className="video-card"
            onClick={() => setSelectedId(recording.id)}
          >
            <div className="video-cover">
              {recording.thumb ? (
                <img src={recordingSrc({ path: recording.thumb })} alt={recording.title} loading="lazy" />
              ) : (
                <span className="video-cover-fallback">🎬</span>
              )}
              <span className="video-duration">{formatRecordingDuration(recording.durationSec)}</span>
              {recording.shared && <span className="video-shared-tag">已展示</span>}
            </div>
            <div className="video-card-body">
              <strong>{recording.title}</strong>
              <span>
                {formatCN(recording.date)} · {recordingKindLabel(recording.kind)}
              </span>
            </div>
          </button>
        ))}
      </div>

      {selected && (
        <Modal
          title={selected.title}
          wide
          onClose={() => setSelectedId(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setSelectedId(null)}>
                关闭
              </button>
              {!selected.shared && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => actions.shareRecording(selected.id)}
                >
                  🌟 展示给家人
                </button>
              )}
              {mode === 'parent' && (
                <button type="button" className="btn btn-danger" onClick={() => remove(selected)}>
                  删除视频
                </button>
              )}
            </>
          }
        >
          <div className="video-detail">
            <video
              className="video-player"
              src={recordingSrc(selected)}
              controls
              autoPlay
              playsInline
              poster={selected.thumb ? recordingSrc({ path: selected.thumb }) : undefined}
            />
            <div className="work-detail-meta">
              <span>
                {formatCN(selected.date)} {timeLabel(selected.at)}
              </span>
              <span>{recordingKindLabel(selected.kind)}</span>
              <span>{formatRecordingDuration(selected.durationSec)}</span>
              <span>{Math.max(1, Math.round(selected.size / 1024 / 1024))} MB</span>
              {selected.shared && <span className="shared">已展示给家人</span>}
            </div>
            <p className="form-hint">视频只保存在这台电脑上，不会上传网络。</p>
          </div>
        </Modal>
      )}
    </div>
  )
}
