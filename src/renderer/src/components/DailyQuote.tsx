import { useMemo, useRef, useState } from 'react'
import {
  dailyQuoteIndex,
  nextUnseenQuote,
  quoteOrderForChild,
  quoteSourceLine
} from '@shared/quotes'
import { todayKey } from '../lib/date'

type QuoteVariant = 'study' | 'home'

interface Props {
  childId: string
  /** 同一天里，学习页用 0、首页打卡用 1，保证两处不撞句 */
  slot?: number
  variant?: QuoteVariant
  className?: string
}

/**
 * 每日一句：每个孩子一份固定顺序，按天往前进，一轮之内不重复；
 * 「换一句」优先挑本轮没出现过的句子，实在都看过了才顺延。
 *
 * 这是纯展示组件：不写存档、不发给服务端，避免为了换句话产生同步噪音。
 */
export default function DailyQuote({ childId, slot = 0, variant = 'study', className }: Props) {
  const day = todayKey()
  const order = useMemo(() => quoteOrderForChild(childId), [childId])
  const baseIndex = useMemo(() => dailyQuoteIndex(childId, day, slot), [childId, day, slot])

  const key = `${childId}|${day}|${slot}`
  const [pick, setPick] = useState<{ key: string; index: number } | null>(null)
  const seen = useRef<{ key: string; ids: Set<string> }>({ key: '', ids: new Set() })

  const index = pick && pick.key === key ? pick.index : baseIndex
  const quote = order[index]

  const swap = () => {
    if (!quote) return
    const siblingIndex = dailyQuoteIndex(childId, day, slot === 0 ? 1 : 0)
    if (seen.current.key !== key) {
      seen.current = {
        key,
        ids: new Set([order[baseIndex]?.id, order[siblingIndex]?.id].filter(Boolean) as string[])
      }
    }
    seen.current.ids.add(quote.id)
    const next = nextUnseenQuote(order, index + 1, seen.current.ids)
    seen.current.ids.add(next.quote.id)
    setPick({ key, index: next.index })
  }

  if (!quote) return null

  return (
    <aside
      className={`daily-quote daily-quote--${variant}${className ? ` ${className}` : ''}`}
      aria-label="今日一句"
    >
      <span className="daily-quote-mark" aria-hidden="true">
        “
      </span>
      <div className="daily-quote-main">
        <div className="daily-quote-head">
          <span className="daily-quote-label">今日一句</span>
          <span className="daily-quote-theme">{quote.theme}</span>
          <button
            type="button"
            className="daily-quote-swap"
            onClick={swap}
            title="换一句没看过的"
            aria-label="换一句"
          >
            <span aria-hidden="true">↻</span>
            换一句
          </button>
        </div>
        <p className="daily-quote-text" aria-live="polite">
          {quote.text}
        </p>
        <span className="daily-quote-source">— {quoteSourceLine(quote)}</span>
      </div>
    </aside>
  )
}
