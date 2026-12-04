import { useEffect, useState } from 'react'
import type { EpicPoem } from '@shared/epic'
import { playPoetryAudio, speak, stopPoetryAudio } from '../../lib/sound'
import { PoetryText } from './PoetryText'

interface StoryCardsProps {
  poem: EpicPoem
  /** 每句诗的水彩场景图，null/undefined 的句子回退 emoji 展示 */
  scenes: (string | null | undefined)[]
  /** 每句诗的真人领读 MP3，缺句回退系统 TTS */
  lineAudio?: (string | null | undefined)[]
  showPinyin: boolean
  rate: number
  /** 翻完最后一句（或点跳过）后进入闯关 */
  onDone: () => void
}

/** 诗句故事：每句诗一张水彩场景卡，看图讲诗，可逐句翻页与听读 */
export function StoryCards({ poem, scenes, lineAudio, showPinyin, rate, onDone }: StoryCardsProps) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const total = poem.lines.length
  const isLast = index >= total - 1
  const scene = scenes[index]
  const audioUrl = lineAudio?.[index]

  useEffect(() => {
    setIndex(0)
    stopPoetryAudio()
    setPlaying(false)
  }, [poem.title])

  useEffect(() => {
    stopPoetryAudio()
    setPlaying(false)
    return () => stopPoetryAudio()
  }, [index])

  async function playCurrentLine() {
    if (playing) {
      stopPoetryAudio()
      setPlaying(false)
      return
    }
    setPlaying(true)
    if (audioUrl) {
      const ok = await playPoetryAudio(audioUrl, { rate })
      if (ok) {
        setPlaying(false)
        return
      }
    }
    await new Promise<void>((resolve) => {
      const ok = speak(poem.lines[index], { rate, onEnd: () => resolve() })
      if (!ok) resolve()
    })
    setPlaying(false)
  }

  return (
    <div className="poem-story" data-testid="poem-story">
      <p className="poem-story-progress">
        第 {index + 1} / {total} 句
      </p>
      <figure className="poem-story-card" data-testid="story-card">
        {scene ? (
          <img
            className="poem-story-image"
            src={scene}
            alt=""
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        ) : (
          <span className="poem-story-fallback" aria-hidden="true">
            ✨
          </span>
        )}
        <figcaption className="poem-story-verse">
          <PoetryText
            text={poem.lines[index]}
            overrides={poem.pinyin}
            showPinyin={showPinyin}
            rate={rate}
            size="md"
          />
        </figcaption>
      </figure>
      <div className="poem-story-dots" aria-hidden="true">
        {poem.lines.map((line, dot) => (
          <span key={`${line}-${dot}`} className={`poem-story-dot${dot === index ? ' is-active' : ''}`} />
        ))}
      </div>
      <div className="poem-story-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => void playCurrentLine()}
          data-testid="story-listen"
        >
          {playing ? '⏹ 停止' : '🔊 听这句'}
        </button>
        {index > 0 ? (
          <button type="button" className="btn ghost" onClick={() => setIndex((v) => v - 1)}>
            ← 上一句
          </button>
        ) : null}
        {isLast ? (
          <button type="button" className="btn primary" onClick={onDone} data-testid="story-finish">
            开始闯关 ▸
          </button>
        ) : (
          <button type="button" className="btn primary" onClick={() => setIndex((v) => v + 1)} data-testid="story-next">
            下一句 ▸
          </button>
        )}
        <button type="button" className="btn btn-ghost small" onClick={onDone} data-testid="story-skip">
          跳过故事
        </button>
      </div>
    </div>
  )
}

interface RecallBoardProps {
  poem: EpicPoem
  scenes: (string | null | undefined)[]
  /** 背出来后进入收星 */
  onDone: () => void
}

/** 脱稿背诵：只给插画提示不给文字，背完自评收星；「看提示」可短暂显示诗句 */
export function RecallBoard({ poem, scenes, onDone }: RecallBoardProps) {
  const [showHint, setShowHint] = useState(false)

  return (
    <div className="poem-recall" data-testid="poem-recall">
      <p className="poem-recall-lead">
        看着画面，把《{poem.title}》背给家人听吧！
      </p>
      <div className="poem-recall-grid">
        {poem.lines.map((line, index) => (
          <div key={`${line}-${index}`} className="poem-recall-card" data-testid={`recall-card-${index}`}>
            <span className="poem-recall-no">{index + 1}</span>
            {scenes[index] ? (
              <img
                className="poem-recall-image"
                src={scenes[index] ?? undefined}
                alt=""
                onError={(event) => {
                  event.currentTarget.style.display = 'none'
                }}
              />
            ) : (
              <span className="poem-recall-fallback" aria-hidden="true">
                ✨
              </span>
            )}
            {showHint ? <span className="poem-recall-hint">{line}</span> : null}
          </div>
        ))}
      </div>
      <div className="poem-recall-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => setShowHint((v) => !v)}
          data-testid="recall-hint"
        >
          {showHint ? '💡 收起提示' : '💡 看提示'}
        </button>
        <button type="button" className="btn primary" onClick={onDone} data-testid="recall-finish">
          我背出来了 ▸
        </button>
      </div>
    </div>
  )
}
