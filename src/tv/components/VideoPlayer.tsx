import { useEffect, useRef, useState } from 'react'
import type { TvGalleryRecording } from '@shared/tv'
import { useBack } from '../spatialNav'

interface Props {
  recordings: TvGalleryRecording[]
  startIndex: number
  onClose: () => void
}

function timeLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
}

export function VideoPlayer({ recordings, startIndex, onClose }: Props) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(startIndex, Math.max(0, recordings.length - 1)))
  )
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [error, setError] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)

  useBack(() => {
    onClose()
    return true
  })

  const recording = recordings[index]

  useEffect(() => {
    setTime(0)
    setDuration(0)
    setError('')
    setPlaying(true)
  }, [index])

  useEffect(() => {
    const video = videoRef.current
    if (!video) return
    if (playing) {
      const result = video.play()
      if (result && typeof result.catch === 'function') {
        result.catch(() => setPlaying(false))
      }
    } else {
      video.pause()
    }
  }, [playing, index])

  if (!recording) return null

  const seek = (delta: number): void => {
    const video = videoRef.current
    if (!video) return
    const total = Number.isFinite(video.duration) ? video.duration : duration
    const next = Math.max(0, Math.min(total || 0, video.currentTime + delta))
    video.currentTime = next
    setTime(next)
  }

  const playNext = (): void => {
    if (recordings.length > 1) {
      setIndex((current) => (current + 1) % recordings.length)
      setPlaying(true)
    } else {
      setPlaying(false)
    }
  }

  const percent = duration > 0 ? Math.min(100, (time / duration) * 100) : 0

  return (
    <div className="video-overlay" data-focus-scope>
      <div className="video-player">
        <div className="video-title">
          {recording.title} · {recording.date} · 第 {index + 1}/{recordings.length} 段
        </div>
        <div className="video-frame">
          <video
            ref={videoRef}
            className="video-el"
            src={recording.video}
            playsInline
            autoPlay
            onLoadedMetadata={(event) => {
              const video = event.currentTarget
              setDuration(Number.isFinite(video.duration) ? video.duration : recording.durationSec)
            }}
            onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={playNext}
            onError={() =>
              setError('这段录屏暂时无法播放，可能是文件还在生成，请稍后再试')
            }
          />
          {error ? (
            <div className="video-error">
              <div>{error}</div>
            </div>
          ) : null}
        </div>
        <div className="video-progress">
          <div className="video-fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="video-controls">
          <span className="video-time">
            {timeLabel(time)} / {timeLabel(duration || recording.durationSec)}
          </span>
          {recordings.length > 1 ? (
            <button
              type="button"
              data-focusable
              className="video-btn"
              onClick={() => {
                setIndex((current) => (current - 1 + recordings.length) % recordings.length)
                setPlaying(true)
              }}
            >
              上一段
            </button>
          ) : null}
          <button type="button" data-focusable className="video-btn" onClick={() => seek(-10)}>
            快退 10 秒
          </button>
          <button
            type="button"
            data-focusable
            data-autofocus
            className="video-btn is-primary"
            onClick={() => setPlaying((current) => !current)}
          >
            {playing ? '暂停' : '播放'}
          </button>
          <button type="button" data-focusable className="video-btn" onClick={() => seek(10)}>
            快进 10 秒
          </button>
          {recordings.length > 1 ? (
            <button type="button" data-focusable className="video-btn" onClick={playNext}>
              下一段
            </button>
          ) : null}
          <button type="button" data-focusable className="video-btn" onClick={onClose}>
            返回展厅
          </button>
        </div>
      </div>
    </div>
  )
}
