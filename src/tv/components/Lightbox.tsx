import { useEffect, useState } from 'react'
import { useBack } from '../spatialNav'

export interface LightboxSlide {
  url: string
  title: string
  date: string
  note?: string
}

interface Props {
  slides: LightboxSlide[]
  startIndex: number
  onClose: () => void
}

const AUTO_PLAY_MS = 8000

export function Lightbox({ slides, startIndex, onClose }: Props) {
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(startIndex, Math.max(0, slides.length - 1)))
  )
  const [playing, setPlaying] = useState(true)

  useBack(() => {
    onClose()
    return true
  })

  const go = (delta: number): void => {
    setIndex((current) => (current + delta + slides.length) % slides.length)
  }

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented) return
      if (event.key === 'ArrowLeft') {
        event.preventDefault()
        go(-1)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        go(1)
      } else if (event.key === 'Enter') {
        event.preventDefault()
        setPlaying((current) => !current)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [slides.length])

  // 自动轮播：翻页或暂停时重新计时
  useEffect(() => {
    if (!playing || slides.length < 2) return
    const timer = window.setTimeout(() => go(1), AUTO_PLAY_MS)
    return () => window.clearTimeout(timer)
  }, [index, playing, slides.length])

  const slide = slides[index]
  if (!slide) return null

  return (
    <div className="lightbox" data-focus-scope>
      <div className="lightbox-stage">
        <img className="lightbox-image" src={slide.url} alt={slide.title} />
      </div>
      <div className="lightbox-caption">
        <div>
          <div className="lightbox-title">{slide.title}</div>
          <div className="lightbox-meta">{slide.date}</div>
          {slide.note ? <div className="lightbox-note">{slide.note}</div> : null}
        </div>
        <div className="lightbox-actions">
          <span className="lightbox-counter">
            {index + 1}/{slides.length}
          </span>
          <span className={`lightbox-btn${playing ? ' is-active' : ''}`}>
            {playing ? '自动播放中' : '已暂停'}
          </span>
        </div>
      </div>
      <div className="lightbox-hint">← → 翻页　OK 暂停/继续　返回 关闭</div>
    </div>
  )
}
