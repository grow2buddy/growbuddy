import { describe, expect, it } from 'vitest'
import type { AppData, MobileOp, Pet, Reward, StarEnergyState } from '@shared/types'
import type { StudyHomework, StudyRating } from '@shared/study'
import { starEnergyBalance } from '@shared/starEnergy'
import { applyIncomingOp } from './incoming'

function makePet(patch: Partial<Pet> = {}): Pet {
  return {
    id: 'pet1',
    childId: 'c1',
    speciesId: 'cat',
    name: '小猫',
    stageIndex: 0,
    exp: 0,
    mood: 80,
    careToday: 0,
    createdAt: '2026-12-18T08:00:00.000Z',
    celebratedStage: 0,
    ...patch
  }
}

function makeData(pets: Pet[], star = 10): AppData {
  const state: StarEnergyState = {
    childId: 'c1',
    starEnergy: star,
    starEnergyDate: '2026-12-18',
    starEnergyEarnedToday: 0,
    starEnergyEarnedByKind: {
      studyHomework: 0,
      studyKnowledge: 0,
      studyScores: 0,
      reciteAttempts: 0
    }
  }
  return {
    children: [{ id: 'c1' }],
    pets,
    petDex: [],
    petMemories: [],
    starEnergyStates: [state]
  } as unknown as AppData
}

describe('applyIncomingOp · pet.evolve', () => {
  it('超出当前经验可达阶段时夹紧，不抬高图鉴、不写纪念', () => {
    const data = makeData([makePet({ exp: 0 })])
    const op: MobileOp = {
      id: 'evolve-1',
      kind: 'pet.evolve',
      payload: { petId: 'pet1', stageIndex: 5 }
    }
    const result = applyIncomingOp(data, op)
    expect(result.data.pets?.[0].celebratedStage).toBe(0)
    expect(result.data.petDex?.[0]?.maxStage ?? 0).toBe(0)
    expect(result.data.petMemories ?? []).toHaveLength(0)
    expect(result.changed).toBe(false)
  })

  it('合法阶段正常写回图鉴与纪念', () => {
    const data = makeData([makePet({ exp: 130, stageIndex: 2 })])
    const op: MobileOp = {
      id: 'evolve-2',
      kind: 'pet.evolve',
      payload: { petId: 'pet1', stageIndex: 2 }
    }
    const result = applyIncomingOp(data, op)
    expect(result.changed).toBe(true)
    expect(result.data.pets?.[0].celebratedStage).toBe(2)
    expect(result.data.petDex?.[0].maxStage).toBe(2)
    expect(result.data.petMemories ?? []).toHaveLength(1)
  })

  it('非法阶段抛错（手机端丢弃这条 op）', () => {
    const data = makeData([makePet({ exp: 130, stageIndex: 2 })])
    expect(() =>
      applyIncomingOp(data, {
        id: 'evolve-3',
        kind: 'pet.evolve',
        payload: { petId: 'pet1', stageIndex: -1 }
      })
    ).toThrow('进化阶段不正确')
  })
})

describe('applyIncomingOp · pet.care 乱序重放', () => {
  it('A→B→A 只结算两次，A 不会二次计数', () => {
    let data = makeData([makePet()])
    const first = applyIncomingOp(data, {
      id: 'op-a',
      kind: 'pet.care',
      payload: { petId: 'pet1', action: 'feed' }
    })
    data = first.data
    const second = applyIncomingOp(data, {
      id: 'op-b',
      kind: 'pet.care',
      payload: { petId: 'pet1', action: 'water' }
    })
    data = second.data
    expect(data.pets?.[0].careToday).toBe(2)
    expect(data.pets?.[0].exp).toBe(2)

    const replay = applyIncomingOp(data, {
      id: 'op-a',
      kind: 'pet.care',
      payload: { petId: 'pet1', action: 'feed' }
    })
    expect(replay.duplicate).toBe(true)
    expect(replay.changed).toBe(false)
    expect(replay.data.pets?.[0].careToday).toBe(2)
    expect(replay.data.pets?.[0].exp).toBe(2)
  })
})

const NOW = '2026-12-18T09:00:00.000Z'

function starOf(data: AppData): number {
  return starEnergyBalance(data.starEnergyStates ?? [], 'c1')
}

function makeHomework(patch: Partial<StudyHomework> = {}): StudyHomework {
  return {
    id: 'hw-1',
    childId: 'c1',
    stage: 'middle',
    subject: '语文',
    title: '读课文',
    date: '2026-12-18',
    status: 'done',
    completedAt: NOW,
    at: NOW,
    by: 'child',
    createdAt: NOW,
    updatedAt: NOW,
    ...patch
  }
}

describe('applyIncomingOp · 学习产出星能', () => {
  it('作业 done 上行发星能，重复推送不重复发', () => {
    const first = applyIncomingOp(makeData([], 0), {
      id: 'op-hw1',
      kind: 'study.homework.upsert',
      payload: makeHomework()
    })
    expect(starOf(first.data)).toBe(1)
    const replay = applyIncomingOp(first.data, {
      id: 'op-hw1b',
      kind: 'study.homework.upsert',
      payload: makeHomework()
    })
    expect(replay.duplicate).toBe(true)
    expect(starOf(replay.data)).toBe(1)
  })

  it('知识点 good 发星能，again 不计', () => {
    const good = applyIncomingOp(makeData([], 0), {
      id: 'op-k1',
      kind: 'study.knowledge.review',
      payload: { childId: 'c1', subject: '数学', name: '分数加减', rating: 'good' as StudyRating, at: NOW }
    })
    expect(starOf(good.data)).toBe(1)
    const again = applyIncomingOp(good.data, {
      id: 'op-k2',
      kind: 'study.knowledge.review',
      payload: {
        childId: 'c1',
        subject: '数学',
        name: '分数加减',
        rating: 'again' as StudyRating,
        at: '2026-12-18T10:00:00.000Z'
      }
    })
    expect(starOf(again.data)).toBe(1)
  })
})

describe('applyIncomingOp · 兑换与照顾星能扣款', () => {
  const starReward: Reward = { id: 'r1', name: '贴纸', emoji: '🌟', type: 'item', cost: 0, starCost: 2 }
  function redeemData(star: number): AppData {
    return {
      ...makeData([], star),
      rewards: [starReward],
      redemptions: [],
      awards: [],
      medalAdjustments: [],
      timers: [],
      settings: {}
    } as unknown as AppData
  }

  it('纯星能兑换扣星能并写成交快照', () => {
    const ok = applyIncomingOp(redeemData(3), {
      id: 'op-r1',
      kind: 'redemption.create',
      payload: { id: 'redeem-1', childId: 'c1', rewardId: 'r1', type: 'item' }
    })
    expect(starOf(ok.data)).toBe(1)
    expect(ok.data.redemptions?.[0].starCost).toBe(2)
  })

  it('星能不足时兑换整体拒绝', () => {
    expect(() =>
      applyIncomingOp(redeemData(1), {
        id: 'op-r2',
        kind: 'redemption.create',
        payload: { id: 'redeem-2', childId: 'c1', rewardId: 'r1', type: 'item' }
      })
    ).toThrow('星能不足')
  })

  it('照顾时星能不足拒绝', () => {
    expect(() =>
      applyIncomingOp(makeData([makePet()], 0), {
        id: 'op-p1',
        kind: 'pet.care',
        payload: { petId: 'pet1', action: 'feed' }
      })
    ).toThrow('星能不够')
  })
})
