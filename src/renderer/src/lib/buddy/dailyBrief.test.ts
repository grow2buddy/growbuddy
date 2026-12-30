import { describe, expect, it } from 'vitest'
import { buildBuddyDailySummary } from '@shared/buddy/summary'
import { buildDailyBriefMessage, dailyBriefMessageId, shouldDeliverDailyBrief } from './dailyBrief'

describe('每日小结投递', () => {
  it('当天还没有那条消息就投', () => {
    expect(shouldDeliverDailyBrief({ childId: 'c1', date: '2026-12-30' })).toBe(true)
    expect(
      shouldDeliverDailyBrief({ childId: 'c1', date: '2026-12-30', hasMessage: false })
    ).toBe(true)
  })

  it('聊天里已经有当天那条时不再补发', () => {
    expect(
      shouldDeliverDailyBrief({
        childId: 'c1',
        date: '2026-12-30',
        hasMessage: true
      })
    ).toBe(false)
  })

  it('没有孩子或没有日期时不投', () => {
    expect(shouldDeliverDailyBrief({ childId: '', date: '2026-12-30' })).toBe(false)
    expect(shouldDeliverDailyBrief({ childId: 'c1', date: '' })).toBe(false)
  })

  it('消息 id 按日期固定，正文用小芽的口吻原样带上小结', () => {
    const summary = buildBuddyDailySummary({
      childId: 'c1',
      today: '2026-12-30',
      activities: [],
      checkins: []
    })
    const message = buildDailyBriefMessage(summary, '2026-12-30T10:00:00.000Z')
    expect(message.id).toBe(dailyBriefMessageId('2026-12-30'))
    expect(message.role).toBe('assistant')
    expect(message.content).toBe(summary.chat)
    expect(message.at).toBe('2026-12-30T10:00:00.000Z')
  })
})
