import { useMemo } from 'react'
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
}

/** 诗题 + 作者 + 逐句拼音点读 + 整首朗读 */
export function PoemPanel({ poem, showPinyin, rate, compact }: PoemPanelProps) {
  const all = [poem.title, ...poem.lines].join('，')
  return (
    <section className={`poem-panel${compact ? ' is-compact' : ''}`} data-testid="poem-panel">
      <header className="poem-panel-head">
        <div>
          <strong>{poem.title}</strong>
          <span className="poem-author">{poem.author}</span>
        </div>
        <button
          type="button"
          className="btn ghost small"
          onClick={() => speak(all, { rate })}
          data-testid="poem-read-all"
        >
          🔊 读给我听
        </button>
      </header>
      <div className="poem-lines">
        {poem.lines.map((line) => (
          <PoetryText
            key={line}
            text={line}
            overrides={poem.pinyin}
            showPinyin={showPinyin}
            rate={rate}
            size={compact ? 'sm' : 'md'}
          />
        ))}
      </div>
      {poem.hint ? <p className="poem-hint">{poem.hint}</p> : null}
    </section>
  )
}
