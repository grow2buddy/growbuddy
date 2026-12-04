import { useMemo, useRef, useState } from 'react'
import {
  dailyQuoteIndex,
  nextUnseenQuote,
  quoteOrderForChild,
  quoteSourceLine
} from '@shared/quotes'
import { todayKey } from '../lib/format'

interface Props {
  childId: string
  slot?: number
}

/**
 * 手机端「今日一句」：与桌面共用同一套句库和排序，
 * 同一天同一孩子拿到的句子固定，换一句优先换没见过的。
 */
export default function MobileDailyQuote({ childId, slot = 0 }: Props) {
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
    <section className="mobile-quote" aria-label="今日一句">
      <div className="mobile-quote-head">
        <span className="mobile-quote-label">今日一句 · {quote.theme}</span>
        <button type="button" className="mobile-quote-swap" onClick={swap} aria-label="换一句">
          换一句 ↻
        </button>
      </div>
      <p className="mobile-quote-text">{quote.text}</p>
      <p className="mobile-quote-source">— {quoteSourceLine(quote)}</p>
    </section>
  )
}
