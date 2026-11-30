import { describe, expect, it } from 'vitest'
import type { Checkin, LedgerEntry, MobileOp, Timer } from '../types'
import { applyParts, emptyParts } from './merge'
import type { SyncParts } from './types'

function baseParts(): SyncParts {
  const parts = emptyParts()
  parts.meta.children = [
    { id: 'c1', name: '小芽', avatar: '🌱', color: '#ffb020', createdAt: '2026-01-01T00:00:00.000Z' }
  ]
  parts.meta.activeChildId = 'c1'
  return parts
}

function checkin(id: string, date = '2026-11-28'): Checkin {
  return {
    id,
    childId: 'c1',
    activityId: 'a1',
    date,
    at: `${date}T10:00:00.000Z`,
    by: 'child'
  }
}

function ledger(id: string): LedgerEntry {
  return {
    id,
    childId: 'c1',
    direction: 'income',
    amount: 500,
    note: '零花钱',
    date: '2026-11-28',
    at: '2026-11-28T10:00:00.000Z',
    by: 'child'
  }
}

function timer(id: string): Timer {
  return {
    id,
    childId: 'c1',
    title: '玩平板',
    emoji: '📱',
    minutes: 15,
    startedAt: '2026-11-28T10:00:00.000Z',
    endsAt: '2026-11-28T10:15:00.000Z',
    status: 'running',
    source: 'reward',
    createdBy: 'parent',
    action: 'none',
    device: '平板'
  }
}

describe('applyParts', () => {
  it('用电脑分区整体替换本地，桌面删除会传播到手机', () => {
    const current = baseParts()
    current.checkins = [checkin('a'), checkin('b')]
    const next = { ...current, checkins: [checkin('a')] }
    const merged = applyParts(current, { checkins: next.checkins })
    expect(merged.checkins.map((item) => item.id)).toEqual(['a'])
  })

  it('重放尚未提交的打卡与账目', () => {
    const current = baseParts()
    current.checkins = [checkin('host')]
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'checkin.create', payload: checkin('local') },
      { id: 'op2', kind: 'ledger.create', payload: ledger('l1') }
    ]
    const merged = applyParts(current, { checkins: [checkin('host')] }, pending)
    expect(merged.checkins.map((item) => item.id)).toEqual(['host', 'local'])
    expect(merged.ledger.entries.map((item) => item.id)).toEqual(['l1'])
  })

  it('重放删除操作，避免已删除记录被快照复活', () => {
    const current = baseParts()
    current.checkins = [checkin('host'), checkin('local')]
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'checkin.delete', payload: { id: 'local' } }
    ]
    const merged = applyParts(current, { checkins: [checkin('host'), checkin('local')] }, pending)
    expect(merged.checkins.map((item) => item.id)).toEqual(['host'])
  })

  it('未提供的分区保持原样', () => {
    const current = baseParts()
    current.awards = [
      {
        id: 'aw1',
        childId: 'c1',
        ruleId: 'r1',
        date: '2026-11-01',
        at: '2026-11-01T00:00:00.000Z',
        medals: 1
      }
    ]
    const merged = applyParts(current, { checkins: [checkin('x')] })
    expect(merged.awards).toHaveLength(1)
    expect(merged.meta.children).toHaveLength(1)
  })

  it('timers 分区整体替换，未提供时保留本地计时', () => {
    const current = baseParts()
    current.timers = [timer('t1')]

    const merged = applyParts(current, { timers: [timer('t2')] })
    expect(merged.timers.map((item) => item.id)).toEqual(['t2'])

    const kept = applyParts(current, {})
    expect(kept.timers.map((item) => item.id)).toEqual(['t1'])
  })
})
