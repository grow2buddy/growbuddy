import { describe, expect, it } from 'vitest'
import type { AppData, Checkin, LedgerEntry, MobileOp, MobileSnapshot } from '@shared/types'
import { DEFAULT_SETTINGS } from '../seed'
import { mergeSnapshot } from './merge'

const NOW = '2026-11-25T09:00:00.000Z'
const CHILD_ID = 'child_1'

function makeCheckin(overrides: Partial<Checkin> = {}): Checkin {
  return {
    id: 'chk_1',
    childId: CHILD_ID,
    activityId: 'act_draw',
    date: '2026-11-25',
    at: NOW,
    by: 'child',
    ...overrides
  }
}

function makeLedger(overrides: Partial<LedgerEntry> = {}): LedgerEntry {
  return {
    id: 'led_1',
    childId: CHILD_ID,
    date: '2026-11-25',
    direction: 'income',
    amount: 500,
    note: '整理书桌',
    at: NOW,
    by: 'parent',
    ...overrides
  }
}

function makeData(overrides: Partial<AppData> = {}): AppData {
  return {
    schemaVersion: 1,
    children: [{ id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: NOW }],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    settings: { ...DEFAULT_SETTINGS, parentPin: '1234' },
    activeChildId: CHILD_ID,
    ...overrides
  }
}

function makeSnapshot(overrides: Partial<MobileSnapshot> = {}): MobileSnapshot {
  const { parentPin, ...settings } = { ...DEFAULT_SETTINGS, parentPin: '1234' }
  return {
    rev: 'rev_1',
    serverTime: NOW,
    children: [{ id: CHILD_ID, name: '电脑上的小满', avatar: '🐻', color: 'sky', createdAt: NOW }],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    ledgerAllowances: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    medalAdjustments: [],
    settings,
    hasParentPin: Boolean(parentPin),
    activeChildId: CHILD_ID,
    ...overrides
  }
}

describe('mergeSnapshot', () => {
  it('共享配置以电脑为准，同时保留手机上的家长 PIN', () => {
    const local = makeData({ settings: { ...DEFAULT_SETTINGS, parentPin: '8899' } })
    const merged = mergeSnapshot(local, makeSnapshot(), [])
    expect(merged.children[0].name).toBe('电脑上的小满')
    expect(merged.settings.parentPin).toBe('8899')
  })

  it('打卡与账目按 id 取并集，重复 id 以电脑为准', () => {
    const local = makeData({
      checkins: [
        makeCheckin({ id: 'chk_1', note: '手机版本' }),
        makeCheckin({ id: 'chk_local', note: '只在手机' })
      ],
      ledger: [makeLedger({ id: 'led_host', note: '电脑账目' })]
    })
    const snapshot = makeSnapshot({
      checkins: [makeCheckin({ id: 'chk_1', note: '电脑版本' })],
      ledger: [makeLedger({ id: 'led_host' }), makeLedger({ id: 'led_phone' })]
    })
    const merged = mergeSnapshot(local, snapshot, [])
    expect(merged.checkins.map((item) => item.id).sort()).toEqual(['chk_1', 'chk_local'])
    expect(merged.checkins.find((item) => item.id === 'chk_1')?.note).toBe('电脑版本')
    expect(merged.ledger.map((item) => item.id).sort()).toEqual(['led_host', 'led_phone'])
  })

  it('待同步的打卡新增会重放回本地，界面不会丢记录', () => {
    const pending: MobileOp[] = [
      { id: 'op_1', kind: 'checkin.create', payload: makeCheckin({ id: 'chk_pending' }) }
    ]
    const merged = mergeSnapshot(makeData(), makeSnapshot(), pending)
    expect(merged.checkins.map((item) => item.id)).toEqual(['chk_pending'])
  })

  it('待同步的删除会移除电脑快照里的同一条记录', () => {
    const pending: MobileOp[] = [{ id: 'op_2', kind: 'checkin.delete', payload: { id: 'chk_1' } }]
    const merged = mergeSnapshot(makeData(), makeSnapshot({ checkins: [makeCheckin()] }), pending)
    expect(merged.checkins).toHaveLength(0)
  })

  it('重复重放已有 id 不会产生重复记录', () => {
    const record = makeCheckin({ id: 'chk_dup' })
    const pending: MobileOp[] = [
      { id: 'op_3', kind: 'checkin.create', payload: record },
      { id: 'op_4', kind: 'checkin.create', payload: record }
    ]
    const merged = mergeSnapshot(makeData(), makeSnapshot({ checkins: [record] }), pending)
    expect(merged.checkins.filter((item) => item.id === 'chk_dup')).toHaveLength(1)
  })

  it('电脑快照覆盖记录时保留已同步照片的标记', () => {
    const image = { path: 'a.jpg', width: 800, height: 600, size: 1024, mime: 'image/jpeg' }
    const local = makeData({
      checkins: [makeCheckin({ images: [{ ...image, syncedAt: NOW }] })]
    })
    const snapshot = makeSnapshot({ checkins: [makeCheckin({ images: [image] })] })
    const merged = mergeSnapshot(local, snapshot, [])
    expect(merged.checkins[0].images?.[0].syncedAt).toBe(NOW)
  })

  it('已同步但未删除时保留手机上的图片路径，方便之后清理', () => {
    const local = makeData({
      checkins: [
        makeCheckin({
          images: [{ path: 'local.jpg', width: 800, height: 600, size: 1024, mime: 'image/jpeg', syncedAt: NOW }]
        })
      ]
    })
    const snapshot = makeSnapshot({
      checkins: [
        makeCheckin({
          images: [{ path: 'host-region.jpg', width: 800, height: 600, size: 1024, mime: 'image/jpeg' }]
        })
      ]
    })
    const merged = mergeSnapshot(local, snapshot, [])
    expect(merged.checkins[0].images?.[0].path).toBe('local.jpg')
    expect(merged.checkins[0].images?.[0].syncedAt).toBe(NOW)
  })

  it('电脑没有激活孩子时沿用手机的选择', () => {
    const merged = mergeSnapshot(makeData(), makeSnapshot({ activeChildId: null }), [])
    expect(merged.activeChildId).toBe(CHILD_ID)
  })

  it('电脑切到别的孩子时不改变本机当前选择', () => {
    const snapshot = makeSnapshot({
      children: [
        { id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: NOW },
        { id: 'child_2', name: '小芽', avatar: '🐰', color: 'peach', createdAt: NOW }
      ],
      activeChildId: 'child_2'
    })
    const merged = mergeSnapshot(makeData(), snapshot, [])
    expect(merged.activeChildId).toBe(CHILD_ID)
  })

  it('本机选中的孩子在电脑档案里已不存在时改用电脑的选择', () => {
    const local = makeData({ activeChildId: 'child_removed' })
    const snapshot = makeSnapshot({
      children: [{ id: 'child_2', name: '小芽', avatar: '🐰', color: 'peach', createdAt: NOW }],
      activeChildId: 'child_2'
    })
    const merged = mergeSnapshot(local, snapshot, [])
    expect(merged.activeChildId).toBe('child_2')
  })
})
