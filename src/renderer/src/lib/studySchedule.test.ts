import { describe, expect, it } from 'vitest'
import {
  isKnowledgeDue,
  masteryLevel,
  masteryOfCard,
  ratingForScore,
  reviewKnowledgeCard
} from './studySchedule'

const base = { childId: 'c1', subject: '数学', name: '两位数进位' }

function review(rating: 'again' | 'hard' | 'good' | 'easy', at: string, existing?: ReturnType<typeof reviewKnowledgeCard>) {
  return reviewKnowledgeCard({ ...base, rating, at, existing })
}

describe('知识点 FSRS 调度', () => {
  it('新卡片按 good 复习后排到下一次', () => {
    const card = review('good', '2026-01-01T00:00:00.000Z')
    expect(card.reps).toBe(1)
    expect(card.stability).toBeGreaterThan(0)
    expect(Date.parse(card.due)).toBeGreaterThan(Date.parse('2026-01-01T00:00:00.000Z'))
    expect(card.lastReview).toBe('2026-01-01T00:00:00.000Z')
  })

  it('连续 good 会提升稳定度，due 向后推移', () => {
    const first = review('good', '2026-01-01T00:00:00.000Z')
    const second = review('good', '2026-01-05T00:00:00.000Z', first)
    expect(second.stability).toBeGreaterThan(first.stability)
    expect(Date.parse(second.due)).toBeGreaterThan(Date.parse(first.due))
  })

  it('again 会让卡片进入重新学习并累计遗忘次数', () => {
    const first = review('good', '2026-01-01T00:00:00.000Z')
    const second = review('good', '2026-01-10T00:00:00.000Z', first)
    const again = review('again', '2026-02-01T00:00:00.000Z', second)
    expect(again.lapses).toBe(1)
    expect(again.stability).toBeLessThan(second.stability)
    expect(again.state).toBeGreaterThanOrEqual(2)
  })

  it('掌握度按稳定度换算并夹在 0–1', () => {
    expect(masteryOfCard(undefined)).toBe(0)
    expect(masteryOfCard({ ...review('good', '2026-01-01T00:00:00.000Z'), stability: 42 })).toBe(1)
    expect(masteryLevel(0.9)).toBe('solid')
    expect(masteryLevel(0.72)).toBe('ok')
    expect(masteryLevel(0.3)).toBe('weak')
  })

  it('得分率与复习评分对应', () => {
    expect(ratingForScore(95, 100)).toBe('easy')
    expect(ratingForScore(75, 100)).toBe('good')
    expect(ratingForScore(62, 100)).toBe('hard')
    expect(ratingForScore(40, 100)).toBe('again')
  })

  it('due 早于今天视为待复习', () => {
    const card = review('good', '2026-01-01T00:00:00.000Z')
    expect(isKnowledgeDue(card, card.due.slice(0, 10))).toBe(true)
    expect(isKnowledgeDue(card, '2020-01-01')).toBe(false)
  })

  it('到期判断按本地日期，不因 UTC 偏移提前一天', () => {
    // 本地 12-02 07:00 到期；UTC 时间仍是 12-01
    const dueIso = new Date(2026, 11, 2, 7, 0).toISOString()
    const card = { ...review('good', '2026-12-01T00:00:00.000Z'), due: dueIso }
    expect(isKnowledgeDue(card, '2026-12-01')).toBe(false)
    expect(isKnowledgeDue(card, '2026-12-02')).toBe(true)
  })
})
