import { useEffect, useRef, useState } from 'react'

const BASE = (import.meta.env.BASE_URL || './').replace(/\/+$/, '')

interface AudioEntry {
  volumeId?: string
  file: string
  seconds: number
  title: string
}

let indexPromise: Promise<Record<string, AudioEntry>> | null = null

function loadAudioIndex(): Promise<Record<string, AudioEntry>> {
  if (!indexPromise) {
    indexPromise = fetch(`${BASE}/moon/audio/index.json`)
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}))
  }
  return indexPromise
}

interface MoonVolumeAudioProps {
  /** 册的 id（volumes.json 里的 id） */
  volumeId: string
  className?: string
}

/** 「听这一册」：45–66 秒的卷首朗读，念定场句和本册两格讲什么。 */
export function MoonVolumeAudio({ volumeId, className = '' }: MoonVolumeAudioProps) {
  const [entry, setEntry] = useState<AudioEntry | null>(null)
  const [playing, setPlaying] = useState(false)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    let alive = true
    loadAudioIndex().then((index) => {
      if (!alive) return
      const found = Object.values(index).find((item) => item.volumeId === volumeId)
      setEntry(found ?? null)
    })
    return () => {
      alive = false
    }
  }, [volumeId])

  // 换册即停，避免上一册的声音跟着翻页
  useEffect(() => {
    return () => {
      audioRef.current?.pause()
      audioRef.current = null
    }
  }, [volumeId])

  function toggle() {
    if (!entry) return
    if (!audioRef.current) {
      const audio = new Audio(`${BASE}/moon/audio/${entry.file}`)
      audio.preload = 'auto'
      audio.onended = () => setPlaying(false)
      audio.onpause = () => setPlaying(false)
      audio.onplay = () => setPlaying(true)
      audioRef.current = audio
    }
    if (playing) audioRef.current.pause()
    else void audioRef.current.play()
  }

  if (!entry) return null

  return (
    <button
      type="button"
      className={`moon-audio-btn${playing ? ' is-playing' : ''} ${className}`.trim()}
      onClick={toggle}
      aria-label={playing ? '暂停朗读' : '听这一册'}
      data-testid="moon-audio-toggle"
    >
      <span aria-hidden="true">{playing ? '⏸' : '🔊'}</span>
      {playing ? '朗读中' : `听这一册 · ${entry.seconds} 秒`}
    </button>
  )
}
