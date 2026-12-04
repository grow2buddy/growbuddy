import { describe, expect, it } from 'vitest'
import {
  QUOTES,
  QUOTE_SLOTS,
  dailyQuote,
  dailyQuoteIndex,
  dayNumber,
  nextUnseenQuote,
  quoteOrderForChild,
  quoteSourceLine,
  surfaceQuote
} from '@shared/quotes'

const dayKeysFrom = (start: string, count: number): string[] => {
  const base = dayNumber(start)
  return Array.from({ length: count }, (_, i) => {
    const stamp = new Date((base + i) * 86400000)
    return stamp.toISOString().slice(0, 10)
  })
}

describe('名句库', () => {
  it('id、文案都不重复，字段完整', () => {
    const ids = new Set<string>()
    const texts = new Set<string>()
    for (const quote of QUOTES) {
      expect(quote.id).toMatch(/^q\d{3}$/)
      expect(ids.has(quote.id)).toBe(false)
      expect(texts.has(quote.text)).toBe(false)
      expect(quote.text.length).toBeGreaterThan(3)
      expect(quote.author.length).toBeGreaterThan(0)
      ids.add(quote.id)
      texts.add(quote.text)
    }
    expect(QUOTES.length).toBeGreaterThan(120)
  })

  it('出处行把古籍作者拼成书名号', () => {
    expect(quoteSourceLine({ id: 'a', text: 't', author: '孔子', source: '论语·学而', theme: '勤学' })).toBe(
      '孔子 · 论语·学而'
    )
    expect(quoteSourceLine({ id: 'b', text: 't', author: '《礼记》', source: '学记', theme: '勤学' })).toBe(
      '《礼记·学记》'
    )
    expect(quoteSourceLine({ id: 'c', text: 't', author: '民间谚语', theme: '坚持' })).toBe('民间谚语')
  })
})

describe('每日一句的轮转', () => {
  it('同一孩子同一天，句子固定不变', () => {
    const first = dailyQuote('child-a', '2026-12-04', 0)
    const second = dailyQuote('child-a', '2026-12-04', 0)
    expect(first.id).toBe(second.id)
    expect(dailyQuoteIndex('child-a', '2026-12-04', 0)).toBe(
      dailyQuoteIndex('child-a', '2026-12-04', 0)
    )
  })

  it('学习页与首页同一天不撞句', () => {
    expect(dailyQuote('child-a', '2026-12-04', 0).id).not.toBe(
      dailyQuote('child-a', '2026-12-04', 1).id
    )
  })

  it('连续 60 天里，同一孩子看到的句子不重复', () => {
    const keys = dayKeysFrom('2026-12-04', 60)
    const seen = new Set<string>()
    for (const day of keys) {
      for (let slot = 0; slot < QUOTE_SLOTS; slot += 1) {
        const quote = dailyQuote('child-a', day, slot)
        expect(seen.has(quote.id)).toBe(false)
        seen.add(quote.id)
      }
    }
    expect(seen.size).toBe(60 * QUOTE_SLOTS)
  })

  it('不同孩子拿到不同顺序，避免兄弟俩总撞同一句', () => {
    const orders = [quoteOrderForChild('kid-1'), quoteOrderForChild('kid-2')]
    expect(orders[0].map((q) => q.id)).not.toEqual(orders[1].map((q) => q.id))
    expect(orders[0].slice(0, 10).map((q) => q.id)).not.toEqual(orders[1].slice(0, 10).map((q) => q.id))
  })

  it('顺序自带全量句子，不丢句', () => {
    const order = quoteOrderForChild('kid-1')
    expect(order.length).toBe(QUOTES.length)
    expect(new Set(order.map((q) => q.id)).size).toBe(QUOTES.length)
  })

  it('「换一句」优先给没出现过的，整轮看过才顺延', () => {
    const order = quoteOrderForChild('kid-1')
    const seen = new Set([order[3].id])
    const next = nextUnseenQuote(order, 3, seen)
    expect(next.index).not.toBe(3)
    expect(seen.has(next.quote.id)).toBe(false)

    const allSeen = new Set(order.map((q) => q.id))
    const wrapped = nextUnseenQuote(order, 5, allSeen)
    expect(wrapped.index).toBe(6)
  })
})

describe('大屏 / 投屏的今日一句', () => {
  it('同一天里，大屏和电视都不与学习页、首页撞句', () => {
    const day = '2026-12-04'
    const study = surfaceQuote('kid-1', day, 'study').id
    const home = surfaceQuote('kid-1', day, 'home').id
    expect(study).toBe(dailyQuote('kid-1', day, 0).id)
    expect(home).toBe(dailyQuote('kid-1', day, 1).id)
    for (const surface of ['board', 'tv'] as const) {
      const big = surfaceQuote('kid-1', day, surface).id
      expect(big).not.toBe(study)
      expect(big).not.toBe(home)
    }
  })

  it('大屏同一天固定，连续 30 天不重复', () => {
    const keys = dayKeysFrom('2026-12-04', 30)
    expect(surfaceQuote('kid-1', '2026-12-04', 'board').id).toBe(
      surfaceQuote('kid-1', '2026-12-04', 'board').id
    )
    const seen = new Set<string>()
    for (const day of keys) {
      const quote = surfaceQuote('kid-1', day, 'board')
      expect(seen.has(quote.id)).toBe(false)
      seen.add(quote.id)
    }
    expect(seen.size).toBe(30)
  })

  it('电视（family）与孩子个人顺序互不影响', () => {
    const day = '2026-12-04'
    expect(surfaceQuote('family', day, 'tv').id).not.toBe(
      surfaceQuote('kid-1', day, 'tv').id
    )
  })
})
