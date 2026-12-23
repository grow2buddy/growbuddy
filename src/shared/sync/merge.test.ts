import { describe, expect, it } from 'vitest'
import type { Checkin, LedgerEntry, MobileOp, StarEnergyLog, StarEnergyState, Timer } from '../types'
import type { StudyHomework } from '../study'
import { applyParts, emptyParts } from './merge'
import type { SyncParts, SyncStarEnergyPart } from './types'
import { nowISO, todayKey } from '../date'
import { buildHabitObservation } from '../habits'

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

describe('applyParts · 养成与声音', () => {
  it('离线重放照顾操作，同一 op 只加一次', () => {
    const current = baseParts()
    current.pets.pets = [
      {
        id: 'pet1',
        childId: 'c1',
        speciesId: 'cat',
        name: '小猫',
        stageIndex: 0,
        exp: 0,
        mood: 80,
        careToday: 0,
        lastCareDate: todayKey(),
        createdAt: nowISO()
      }
    ]
    const pending: MobileOp[] = [
      { id: 'care-op', kind: 'pet.care', payload: { petId: 'pet1', action: 'feed' } }
    ]
    const once = applyParts(current, {}, pending)
    expect(once.pets.pets[0].careToday).toBe(1)
    expect(once.pets.pets[0].exp).toBe(1)
    const twice = applyParts(once, {}, pending)
    expect(twice.pets.pets[0].careToday).toBe(1)
    expect(twice.pets.pets[0].exp).toBe(1)
  })

  it('离线重放越界进化阶段时按经验夹紧，不抬高图鉴', () => {
    const current = baseParts()
    current.pets.pets = [
      {
        id: 'pet1',
        childId: 'c1',
        speciesId: 'cat',
        name: '小猫',
        stageIndex: 0,
        exp: 0,
        mood: 80,
        careToday: 0,
        lastCareDate: todayKey(),
        createdAt: nowISO(),
        celebratedStage: 0
      }
    ]
    const pending: MobileOp[] = [
      { id: 'evolve-op', kind: 'pet.evolve', payload: { petId: 'pet1', stageIndex: 5 } }
    ]
    const next = applyParts(current, {}, pending)
    expect(next.pets.pets[0].celebratedStage).toBe(0)
    expect(next.pets.petDex).toHaveLength(0)
  })

  it('离线重放非法进化阶段时整条 op 丢弃', () => {
    const current = baseParts()
    current.pets.pets = [
      {
        id: 'pet1',
        childId: 'c1',
        speciesId: 'cat',
        name: '小猫',
        stageIndex: 0,
        exp: 0,
        mood: 80,
        careToday: 0,
        lastCareDate: todayKey(),
        createdAt: nowISO(),
        celebratedStage: 0
      }
    ]
    const pending: MobileOp[] = [
      { id: 'evolve-op', kind: 'pet.evolve', payload: { petId: 'pet1', stageIndex: -1 } }
    ]
    const next = applyParts(current, {}, pending)
    expect(next.pets.pets[0].celebratedStage).toBe(0)
    expect(next.pets.petDex).toHaveLength(0)
  })

  it('离线重放领养，重复点击不会生成第二只', () => {
    const current = baseParts()
    current.awards = [
      { id: 'a1', childId: 'c1', ruleId: 'r1', date: todayKey(), at: nowISO(), medals: 5 }
    ]
    const pending: MobileOp[] = [
      {
        id: 'adopt-op',
        kind: 'pet.adopt',
        payload: { petId: 'pet1', redemptionId: 'red1', childId: 'c1', speciesId: 'cat' }
      }
    ]
    const once = applyParts(current, {}, pending)
    expect(once.pets.pets).toHaveLength(1)
    expect(once.redemptions).toHaveLength(1)
    const twice = applyParts(once, {}, pending)
    expect(twice.pets.pets).toHaveLength(1)
    expect(twice.redemptions).toHaveLength(1)
  })

  it('声音已听取并集，重复键不重复写入', () => {
    const current = baseParts()
    current.voice.heard = [{ childId: 'c1', keys: ['sprout|aaa'] }]
    const pending: MobileOp[] = [
      {
        id: 'voice-op',
        kind: 'voice.heard',
        payload: { childId: 'c1', keys: ['sprout|aaa', 'cat|bbb'] }
      }
    ]
    const once = applyParts(current, {}, pending)
    expect(once.voice.heard[0].keys).toEqual(['sprout|aaa', 'cat|bbb'])
    const twice = applyParts(once, {}, pending)
    expect(twice.voice.heard[0].keys).toEqual(['sprout|aaa', 'cat|bbb'])
  })
})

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

function homeworkRecord(id: string, updatedAt: string): StudyHomework {
  return {
    id,
    childId: 'c1',
    stage: 'lower',
    subject: '数学',
    title: '口算',
    date: '2026-12-01',
    status: 'assigned',
    knowledgePoints: [],
    at: '2026-12-01T08:00:00.000Z',
    by: 'child',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt
  }
}

describe('习惯提醒同步', () => {
  const habit = (id: string, batchId?: string) =>
    buildHabitObservation({
      id,
      childId: 'c1',
      title: '袜子乱丢',
      expectedAction: '放进脏衣篮',
      weight: 1,
      at: nowISO(),
      batchId
    })

  it('重放整批撤销：同批次多孩子记录一起变已撤销', () => {
    const current = baseParts()
    current.habits.observations = [habit('h1', 'b1'), habit('h2', 'b1'), habit('h3')]
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'habit.revoke', payload: { batchId: 'b1', at: nowISO() } }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.habits.observations.map((item) => item.status)).toEqual([
      'revoked',
      'revoked',
      'pending_repair'
    ])
  })

  it('重放免除：只改这一条，重复推送保持幂等', () => {
    const current = baseParts()
    current.habits.observations = [habit('h1'), habit('h2')]
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'habit.excuse', payload: { id: 'h1', at: nowISO() } },
      { id: 'op2', kind: 'habit.excuse', payload: { id: 'h1', at: nowISO() } }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.habits.observations.map((item) => item.status)).toEqual([
      'excused',
      'pending_repair'
    ])
  })
})

describe('勋章兑换同步', () => {
  it('重放兑换：本地立即出现记录并按奖励库价格扣减库存', () => {
    const current = baseParts()
    current.awards = [
      {
        id: 'aw1',
        childId: 'c1',
        ruleId: 'r1',
        date: todayKey(),
        at: nowISO(),
        medals: 6
      }
    ]
    current.meta.rewards = [
      { id: 'r1', name: '一张贴纸', emoji: '✨', type: 'item', cost: 2, stock: 1 }
    ]
    const pending: MobileOp[] = [
      {
        id: 'op1',
        kind: 'redemption.create',
        payload: {
          id: 'rd1',
          childId: 'c1',
          rewardId: 'r1',
          // 客户端传来的名称和价格不作数，以奖励库为准
          reward: '乱写的',
          cost: 0,
          date: todayKey(),
          at: nowISO(),
          type: 'item'
        }
      }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.redemptions).toHaveLength(1)
    expect(merged.redemptions[0].reward).toBe('一张贴纸')
    expect(merged.redemptions[0].cost).toBe(2)
    expect(merged.meta.rewards[0].stock).toBe(0)
  })

  it('勋章不够时不重放，避免本地余额被扣成负数', () => {
    const current = baseParts()
    current.meta.rewards = [{ id: 'r1', name: '一张贴纸', emoji: '✨', type: 'item', cost: 9 }]
    const pending: MobileOp[] = [
      {
        id: 'op1',
        kind: 'redemption.create',
        payload: {
          id: 'rd1',
          childId: 'c1',
          rewardId: 'r1',
          reward: '一张贴纸',
          cost: 9,
          date: todayKey(),
          at: nowISO(),
          type: 'item'
        }
      }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.redemptions).toHaveLength(0)
  })
})

describe('study 分区同步', () => {
  it('study 分区整体替换，未提供时保留本地学习数据', () => {
    const current = baseParts()
    current.study.homework = [homeworkRecord('hw1', '2026-12-01T08:00:00.000Z')]
    const serverHw = [homeworkRecord('hw2', '2026-12-01T09:00:00.000Z')]

    const merged = applyParts(current, { study: { ...current.study, homework: serverHw } })
    expect(merged.study.homework.map((item) => item.id)).toEqual(['hw2'])

    const kept = applyParts(current, {})
    expect(kept.study.homework.map((item) => item.id)).toEqual(['hw1'])
  })

  it('重放 homework.upsert：新建出现在列表，重复 id 只保留一条', () => {
    const current = baseParts()
    const record = homeworkRecord('hw1', '2026-12-01T08:00:00.000Z')
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'study.homework.upsert', payload: record },
      { id: 'op2', kind: 'study.homework.upsert', payload: record }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.study.homework).toHaveLength(1)
    expect(merged.study.homework[0].id).toBe('hw1')
  })

  it('重放 knowledge.review：创建卡片，同一 at 重放不重复累计 reps', () => {
    const current = baseParts()
    const payload = {
      childId: 'c1',
      subject: '数学',
      name: '乘法',
      rating: 'good' as const,
      at: '2026-12-01T08:00:00.000Z'
    }
    const pending: MobileOp[] = [
      { id: 'op1', kind: 'study.knowledge.review', payload },
      { id: 'op2', kind: 'study.knowledge.review', payload }
    ]
    const merged = applyParts(current, {}, pending)
    expect(merged.study.knowledge).toHaveLength(1)
    expect(merged.study.knowledge[0].reps).toBe(1)
  })
})

describe('starEnergy 分区同步', () => {
  it('emptyParts 提供空星能分区', () => {
    expect(emptyParts().starEnergy).toEqual({ states: [], logs: [] })
  })

  it('电脑分区整体替换本地星能，未提供时保留本地', () => {
    const current = baseParts()
    const state: StarEnergyState = { childId: 'c1', starEnergy: 4, starEnergyDate: '2026-12-20', starEnergyEarnedToday: 2, starEnergyEarnedByKind: { studyHomework: 2, studyKnowledge: 0, studyScores: 0, reciteAttempts: 0 } }
    const oldLog: StarEnergyLog = { id: 'sl-old', childId: 'c1', direction: 'earn', sourceKind: 'studyHomework', sourceId: 'hw1', amount: 1, date: '2026-12-20', at: '2026-12-20T10:00:00.000Z' }
    current.starEnergy = { states: [state], logs: [oldLog] }
    const next: SyncStarEnergyPart = {
      states: [{ childId: 'c1', starEnergy: 7, starEnergyDate: '2026-12-21', starEnergyEarnedToday: 1, starEnergyEarnedByKind: { studyHomework: 1, studyKnowledge: 0, studyScores: 0, reciteAttempts: 0 } }],
      logs: [{ id: 'sl-new', childId: 'c1', direction: 'spend', sourceKind: 'petCare', sourceId: 'pet1', amount: 1, date: '2026-12-21', at: '2026-12-21T09:00:00.000Z' }]
    }
    const merged = applyParts(current, { starEnergy: next })
    expect(merged.starEnergy).toEqual(next)
    const kept = applyParts(current, {})
    expect(kept.starEnergy).toEqual(current.starEnergy)
  })
})
