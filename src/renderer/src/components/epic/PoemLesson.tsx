import { useCallback, useEffect, useState } from 'react'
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

/** 诗句故事：每句诗一张水彩场景卡，看图讲诗，支持自动跟读与逐句翻页 */
export function StoryCards({ poem, scenes, lineAudio, showPinyin, rate, onDone }: StoryCardsProps) {
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [autoPlay, setAutoPlay] = useState(true)
  const total = poem.lines.length
  const isLast = index >= total - 1
  const scene = scenes[index]
  const audioUrl = lineAudio?.[index]
  const lineText = poem.lines[index]

  useEffect(() => {
    setIndex(0)
    stopPoetryAudio()
    setPlaying(false)
  }, [poem.title])

  const playLine = useCallback(
    async (url: string | null | undefined, text: string) => {
      setPlaying(true)
      if (url) {
        const ok = await playPoetryAudio(url, { rate })
        if (ok) {
          setPlaying(false)
          return
        }
      }
      await new Promise<void>((resolve) => {
        const ok = speak(text, { rate, onEnd: () => resolve() })
        if (!ok) resolve()
      })
      setPlaying(false)
    },
    [rate]
  )

  useEffect(() => {
    stopPoetryAudio()
    setPlaying(false)
    if (autoPlay && lineText) {
      const timer = window.setTimeout(() => {
        void playLine(audioUrl, lineText)
      }, 180)
      return () => {
        window.clearTimeout(timer)
        stopPoetryAudio()
      }
    }
    return () => stopPoetryAudio()
  }, [index, autoPlay, audioUrl, lineText, playLine])

  async function togglePlayCurrentLine() {
    if (playing) {
      stopPoetryAudio()
      setPlaying(false)
      return
    }
    await playLine(audioUrl, lineText)
  }

  return (
    <div className="poem-story" data-testid="poem-story">
      <div className="poem-story-bar">
        <p className="poem-story-progress">
          第 {index + 1} / {total} 句
        </p>
        <label className="poem-story-auto">
          <input
            type="checkbox"
            checked={autoPlay}
            onChange={(event) => setAutoPlay(event.target.checked)}
          />
          翻页自动读
        </label>
      </div>
      <figure className="poem-story-card" data-testid="story-card">
        {scene ? (
          <img
            key={scene}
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
            text={lineText}
            overrides={poem.pinyin}
            showPinyin={showPinyin}
            rate={rate}
            size="md"
          />
        </figcaption>
      </figure>
      <div className="poem-story-dots" aria-hidden="true">
        {poem.lines.map((line, dot) => (
          <button
            key={`${line}-${dot}`}
            type="button"
            className={`poem-story-dot${dot === index ? ' is-active' : ''}`}
            onClick={() => setIndex(dot)}
            aria-label={`跳到第 ${dot + 1} 句`}
          />
        ))}
      </div>
      <div className="poem-story-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => void togglePlayCurrentLine()}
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
  /** 每句诗的真人领读 MP3，点单卡看提示时顺便读出该句 */
  lineAudio?: (string | null | undefined)[]
  rate?: number
  /** 背出来后进入收星 */
  onDone: () => void
}

/** 脱稿背诵：只给插画提示不给文字，点单张图可偷看并听该句；「全部提示」可整体切换 */
export function RecallBoard({ poem, scenes, lineAudio, rate = 0.9, onDone }: RecallBoardProps) {
  const [showAll, setShowAll] = useState(false)
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set())

  useEffect(() => {
    return () => stopPoetryAudio()
  }, [])

  function toggleCard(index: number) {
    const nextOpen = !revealed.has(index)
    setRevealed((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
    if (nextOpen) {
      const url = lineAudio?.[index]
      if (url) {
        void playPoetryAudio(url, { rate }).then((ok) => {
          if (!ok) speak(poem.lines[index], { rate })
        })
      } else {
        speak(poem.lines[index], { rate })
      }
    }
  }

  return (
    <div className="poem-recall" data-testid="poem-recall">
      <p className="poem-recall-lead">
        看着画面，把《{poem.title}》背给家人听吧！忘词时点一下对应画面就能偷看并听读。
      </p>
      <div className="poem-recall-grid">
        {poem.lines.map((line, index) => {
          const isOpen = showAll || revealed.has(index)
          return (
            <button
              key={`${line}-${index}`}
              type="button"
              className={`poem-recall-card${isOpen ? ' is-revealed' : ''}`}
              onClick={() => toggleCard(index)}
              data-testid={`recall-card-${index}`}
              aria-pressed={isOpen}
            >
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
              {isOpen ? (
                <span className="poem-recall-hint">{line}</span>
              ) : (
                <span className="poem-recall-peek">点此看提示 🔊</span>
              )}
            </button>
          )
        })}
      </div>
      <div className="poem-recall-actions">
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setShowAll((v) => !v)
            setRevealed(new Set())
          }}
          data-testid="recall-hint"
        >
          {showAll ? '💡 收起全部提示' : '💡 看全部提示'}
        </button>
        <button type="button" className="btn primary" onClick={onDone} data-testid="recall-finish">
          我背出来了 ▸
        </button>
      </div>
    </div>
  )
}
