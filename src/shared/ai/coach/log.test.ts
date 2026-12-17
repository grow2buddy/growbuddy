import { describe, expect, it } from 'vitest'
import { buildCoachLogFields } from './log'

describe('教练日志白名单', () => {
  it('coach.evaluate 是日志事件，保留 slot/cards/suppressedDownranked', () => {
    const fields = buildCoachLogFields('coach.evaluate', {
      date: '2026-12-17',
      slot: '07:30',
      cards: 1,
      suppressedDownranked: 'inactive_3d'
    })
    expect(fields).toEqual({
      date: '2026-12-17',
      slot: '07:30',
      cards: 1,
      suppressedDownranked: 'inactive_3d'
    })
  })

  it('coach:evaluate 是 IPC 频道，不作为日志事件', () => {
    expect(buildCoachLogFields('coach:evaluate', { date: '2026-12-17' })).toBeNull()
  })

  it('白名单外的字段被丢弃', () => {
    const fields = buildCoachLogFields('coach.card.created', {
      trigger: 'inactive_3d',
      childName: '小满',
      message: 'x'.repeat(200)
    })
    expect(fields).toEqual({ trigger: 'inactive_3d' })
  })

  it('打开/曝光日志可带 via 拆分来源', () => {
    expect(
      buildCoachLogFields('coach.card.opened', {
        trigger: 'inactive_3d',
        childId: 'c1',
        via: 'notification'
      })
    ).toEqual({ trigger: 'inactive_3d', childId: 'c1', via: 'notification' })
  })
})
