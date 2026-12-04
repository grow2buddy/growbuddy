import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpicPoem } from '@shared/epic'
import { annotateLine } from '../../lib/epics/pinyin'
import { playPoetryAudio, speak, stopPoetryAudio } from '../../lib/sound'

interface PoetryTextProps {
  text: string
  overrides?: Record<string, string>
  showPinyin: boolean
  size?: 'sm' | 'md' | 'lg'
  rate?: number
}

/** 诗句逐字标注拼音，点任意汉字即可发音 */
export function PoetryText({ text, overrides, showPinyin, size = 'md', rate = 0.9 }: PoetryTextProps) {
  const chars = useMemo(() => annotateLine(text, overrides), [text, overrides])
  return (
    <span className={`poetry-text size-${size}`} data-testid="poetry-text">
      {chars.map((item, index) =>
        item.isHan ? (
          <button
            key={`${item.char}-${index}`}
            type="button"
            className="poetry-char"
            title={item.py}
            aria-label={`${item.char}，${item.py}`}
            onClick={() => speak(item.char, { rate })}
          >
            <span className={`poetry-py${showPinyin ? '' : ' is-hidden'}`}>{item.py || '\u00a0'}</span>
            <span className="poetry-hz">{item.char}</span>
          </button>
        ) : (
          <span key={`${item.char}-${index}`} className="poetry-punctuation">
            {item.char}
          </span>
        )
      )}
    </span>
  )
}

interface PoemPanelProps {
  poem: EpicPoem
  showPinyin: boolean
  rate: number
  compact?: boolean
  /** 诗词插画（水墨皮肤用），加载失败自动隐藏 */
  iconUrl?: string
  /** 整首真人朗读 MP3 */
  audioUrl?: string
  /** 按诗句下标对应的逐句领读 MP3 */
  lineAudioUrls?: (string | null | undefined)[]
}

/** 播放单句：优先真人领读 MP3，缺失或失败时自动回退系统 TTS */
async function speakOrPlayLine(
  text: string,
  audioUrl: string | null | undefined,
  rate: number
): Promise<void> {
  if (audioUrl) {
    const ok = await playPoetryAudio(audioUrl, { rate })
    if (ok) return
  }
  await new Promise<void>((resolve) => {
    const ok = speak(text, { rate, onEnd: () => resolve() })
    if (!ok) resolve()
  })
}

/** 诗题 + 作者 + 逐句拼音点读 + 真人逐句跟读（卡拉OK高亮）/ 整首朗读 */
export function PoemPanel({
  poem,
  showPinyin,
  rate,
  compact,
  iconUrl,
  audioUrl,
  lineAudioUrls
}: PoemPanelProps) {
  const [reading, setReading] = useState<number | 'full' | null>(null)
  const stopRef = useRef(false)
  const hasLineAudio = Boolean(lineAudioUrls?.some(Boolean))

  useEffect(() => {
    return () => {
      stopRef.current = true
      stopPoetryAudio()
    }
  }, [])

  function stopCurrent() {
    stopRef.current = true
    stopPoetryAudio()
    setReading(null)
  }

  /** 逐句跟读：优先播放逐句真人领读 MP3（合并句自动去重），缺失时回退 TTS */
  async function readAlong() {
    if (reading !== null) {
      stopCurrent()
      return
    }
    stopRef.current = false
    let lastAudioUrl: string | null | undefined = null
    for (let index = 0; index < poem.lines.length; index += 1) {
      if (stopRef.current) break
      const lineUrl = lineAudioUrls?.[index]
      // 相邻两句共享同一条合并领读音频（如《咏鹅》前两句），不重复播放两遍
      if (lineUrl && lineUrl === lastAudioUrl) {
        continue
      }
      setReading(index)
      lastAudioUrl = lineUrl
      await speakOrPlayLine(poem.lines[index], lineUrl, rate)
    }
    if (!stopRef.current) setReading(null)
  }

  /** 整首连贯朗读：播放真人整首 MP3，失败时回退逐句跟读 */
  async function playFullAudio() {
    if (reading === 'full') {
      stopCurrent()
      return
    }
    if (!audioUrl) {
      await readAlong()
      return
    }
    stopRef.current = false
    setReading('full')
    const ok = await playPoetryAudio(audioUrl, { rate })
    if (stopRef.current) return
    if (!ok) {
      await readAlong()
      return
    }
    setReading(null)
  }

  return (
    <section className={`poem-panel${compact ? ' is-compact' : ''}`} data-testid="poem-panel">
      <header className="poem-panel-head">
        <div className="poem-panel-title">
          {iconUrl ? (
            <img
              className="poem-panel-icon"
              src={iconUrl}
              alt=""
              aria-hidden="true"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          ) : null}
          <div>
            <strong>{poem.title}</strong>
            <span className="poem-author">{poem.author}</span>
          </div>
        </div>
        <div className="poem-panel-controls">
          {audioUrl && hasLineAudio ? (
            <button
              type="button"
              className="btn ghost small"
              onClick={() => void playFullAudio()}
              data-testid="poem-play-full"
            >
              {reading === 'full' ? '⏹ 停止朗读' : '🔊 整首听'}
            </button>
          ) : null}
          <button
            type="button"
            className="btn ghost small"
            onClick={() => void (hasLineAudio || !audioUrl ? readAlong() : playFullAudio())}
            data-testid="poem-read-all"
          >
            {reading !== null && reading !== 'full'
              ? '⏹ 停止跟读'
              : reading === 'full' && !hasLineAudio
                ? '⏹ 停止朗读'
                : '📖 跟我读'}
          </button>
        </div>
      </header>
      <div className="poem-lines">
        {poem.lines.map((line, index) => (
          <div
            key={`${line}-${index}`}
            className={`poem-line${reading === index ? ' is-current' : ''}`}
          >
            <PoetryText
              text={line}
              overrides={poem.pinyin}
              showPinyin={showPinyin}
              rate={rate}
              size={compact ? 'sm' : 'md'}
            />
          </div>
        ))}
      </div>
      {poem.hint ? <p className="poem-hint">{poem.hint}</p> : null}
    </section>
  )
}
