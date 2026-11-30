import { useEffect, useMemo, useRef, useState } from 'react'
import type { EpicPoem } from '@shared/epic'
import { annotateLine } from '../../lib/epics/pinyin'
import { speak } from '../../lib/sound'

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
}

/** 诗题 + 作者 + 逐句拼音点读 + 整首跟读（卡拉OK逐句高亮） */
export function PoemPanel({ poem, showPinyin, rate, compact, iconUrl }: PoemPanelProps) {
  const [reading, setReading] = useState<number | null>(null)
  const stopRef = useRef(false)
  const all = [poem.title, ...poem.lines].join('，')

  useEffect(() => {
    return () => {
      stopRef.current = true
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel()
      }
    }
  }, [])

  /** 整首跟读：逐句朗读并高亮当前句，再点一次停止 */
  async function readAlong() {
    if (reading !== null) {
      stopRef.current = true
      if ('speechSynthesis' in window) window.speechSynthesis.cancel()
      setReading(null)
      return
    }
    stopRef.current = false
    for (let index = 0; index < poem.lines.length; index += 1) {
      if (stopRef.current) break
      setReading(index)
      await new Promise<void>((resolve) => {
        const ok = speak(poem.lines[index], { rate, onEnd: () => resolve() })
        if (!ok) resolve()
      })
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
        <button
          type="button"
          className="btn ghost small"
          onClick={() => void readAlong()}
          data-testid="poem-read-all"
        >
          {reading !== null ? '⏹ 停止跟读' : '📖 跟我读'}
        </button>
      </header>
      <div className="poem-lines">
        {poem.lines.map((line, index) => (
          <div key={line} className={`poem-line${reading === index ? ' is-current' : ''}`}>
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
