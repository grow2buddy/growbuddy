import { describe, expect, it } from 'vitest'
import type { BadgeAward, Pet } from '../types'
import {
  CARE_OP_HISTORY,
  applyPetAdoptOp,
  applyPetCareOp,
  petAdoptBlockReason,
  petCareBlockReason,
  resolvePetEvolveStage
} from './applyPetOp'

const TODAY = '2026-12-18'
const NOW = '2026-12-18T08:00:00.000Z'

function award(medals: number): BadgeAward {
  return {
    id: `award-${medals}`,
    childId: 'c1',
    ruleId: 'r1',
    date: TODAY,
    at: NOW,
    medals
  }
}

function pet(patch: Partial<Pet> = {}): Pet {
  return {
    id: 'pet1',
    childId: 'c1',
    speciesId: 'cat',
    name: '小猫',
    stageIndex: 0,
    exp: 0,
    mood: 80,
    careToday: 0,
    lastCareDate: TODAY,
    createdAt: NOW,
    celebratedStage: 0,
    ...patch
  }
}

function adoptCtx(medals = 5) {
  return {
    children: [{ id: 'c1' }],
    pets: [] as Pet[],
    redemptions: [],
    awards: medals > 0 ? [award(medals)] : [],
    medalAdjustments: []
  }
}

describe('petAdoptBlockReason', () => {
  it('勋章不足时说明还差多少', () => {
    expect(petAdoptBlockReason(adoptCtx(3), 'c1', 'cat')).toBe('勋章不够啦，还差 2 枚')
  })

  it('物种不存在时拒绝', () => {
    expect(petAdoptBlockReason(adoptCtx(5), 'c1', 'dragon')).toBe('这个养成物不存在啦')
  })
})

describe('applyPetAdoptOp', () => {
  const payload = {
    petId: 'pet-new',
    redemptionId: 'redeem-new',
    childId: 'c1',
    speciesId: 'cat'
  }

  it('按电脑端价格生成宠物与兑换记录', () => {
    const result = applyPetAdoptOp(adoptCtx(5), payload, { today: TODAY, nowISO: NOW })
    if (!result.ok || result.duplicate) throw new Error('应当领养成功')
    expect(result.pet.exp).toBe(0)
    expect(result.pet.mood).toBe(80)
    expect(result.redemption.cost).toBe(5)
    expect(result.redemption.type).toBe('companion')
    expect(result.redemption.speciesId).toBe('cat')
  })

  it('同一 pet.id 重放只算一次', () => {
    const first = applyPetAdoptOp(adoptCtx(5), payload, { today: TODAY, nowISO: NOW })
    if (!first.ok || first.duplicate) throw new Error('首次应当成功')
    const second = applyPetAdoptOp(
      { ...adoptCtx(5), pets: [first.pet], redemptions: [first.redemption] },
      payload,
      { today: TODAY, nowISO: NOW }
    )
    expect(second).toEqual({ ok: true, duplicate: true })
  })

  it('勋章不足时拒绝', () => {
    const result = applyPetAdoptOp(adoptCtx(3), payload, { today: TODAY, nowISO: NOW })
    expect(result).toEqual({ ok: false, error: '勋章不够啦，还差 2 枚' })
  })
})

describe('applyPetCareOp', () => {
  it('第一次照顾加次数、经验与心情', () => {
    const result = applyPetCareOp(
      { pets: [pet()] },
      { petId: 'pet1', action: 'feed' },
      { today: TODAY, nowISO: NOW, opId: 'op-1' }
    )
    if (!result.ok || result.duplicate) throw new Error('应当照顾成功')
    expect(result.cared).toBe(true)
    expect(result.pet.careToday).toBe(1)
    expect(result.pet.exp).toBe(1)
    expect(result.pet.mood).toBe(95)
    expect(result.pet.lastCareOpId).toBe('op-1')
  })

  it('同一 op id 重放不重复计数', () => {
    const first = applyPetCareOp(
      { pets: [pet()] },
      { petId: 'pet1', action: 'feed' },
      { today: TODAY, nowISO: NOW, opId: 'op-1' }
    )
    if (!first.ok || first.duplicate) throw new Error('首次应当成功')
    const second = applyPetCareOp(
      { pets: [first.pet] },
      { petId: 'pet1', action: 'feed' },
      { today: TODAY, nowISO: NOW, opId: 'op-1' }
    )
    expect(second).toEqual({ ok: true, duplicate: true })
  })

  it('乱序重放 A→B→A：A 不会二次结算', () => {
    const first = applyPetCareOp(
      { pets: [pet()] },
      { petId: 'pet1', action: 'feed' },
      { today: TODAY, nowISO: NOW, opId: 'op-a' }
    )
    if (!first.ok || first.duplicate) throw new Error('A 应当成功')
    const second = applyPetCareOp(
      { pets: [first.pet] },
      { petId: 'pet1', action: 'water' },
      { today: TODAY, nowISO: NOW, opId: 'op-b' }
    )
    if (!second.ok || second.duplicate) throw new Error('B 应当成功')
    expect(second.pet.careToday).toBe(2)
    expect(second.pet.exp).toBe(2)
    const replay = applyPetCareOp(
      { pets: [second.pet] },
      { petId: 'pet1', action: 'feed' },
      { today: TODAY, nowISO: NOW, opId: 'op-a' }
    )
    expect(replay).toEqual({ ok: true, duplicate: true })
    expect(second.pet.careToday).toBe(2)
    expect(second.pet.exp).toBe(2)
    expect(second.pet.mood).toBe(100)
  })

  it('已应用 op 集合有界，只保留最近 16 条', () => {
    let current = pet()
    for (let index = 0; index < 20; index += 1) {
      const result = applyPetCareOp(
        { pets: [current] },
        { petId: 'pet1', action: 'feed' },
        { today: TODAY, nowISO: NOW, opId: `op-${index}` }
      )
      if (!result.ok) throw new Error('操作应当被接受')
      if (!result.duplicate) current = result.pet
    }
    expect(current.careOpIds).toHaveLength(CARE_OP_HISTORY)
    expect(current.careOpIds?.at(-1)).toBe('op-19')
    // 最近一条仍在集合里，重放被识别为重复
    expect(
      applyPetCareOp(
        { pets: [current] },
        { petId: 'pet1', action: 'feed' },
        { today: TODAY, nowISO: NOW, opId: 'op-19' }
      )
    ).toEqual({ ok: true, duplicate: true })
  })

  it('每天第 4 次只接受操作、不再加数值', () => {
    const result = applyPetCareOp(
      { pets: [pet({ careToday: 3, exp: 4, mood: 100 })] },
      { petId: 'pet1', action: 'play' },
      { today: TODAY, nowISO: NOW, opId: 'op-4' }
    )
    if (!result.ok || result.duplicate) throw new Error('操作应当被接受')
    expect(result.cared).toBe(false)
    expect(result.pet.careToday).toBe(3)
    expect(result.pet.exp).toBe(4)
    expect(result.pet.lastCareOpId).toBe('op-4')
  })

  it('跨天后先回落心情再结算照顾', () => {
    const result = applyPetCareOp(
      { pets: [pet({ lastCareDate: '2026-12-17', careToday: 3, mood: 50 })] },
      { petId: 'pet1', action: 'water' },
      { today: TODAY, nowISO: NOW, opId: 'op-new-day' }
    )
    if (!result.ok || result.duplicate) throw new Error('跨天应当可以照顾')
    expect(result.pet.mood).toBe(55)
    expect(result.pet.careToday).toBe(1)
  })
})

describe('petCareBlockReason', () => {
  it('当天满 3 次后提示还能照顾 0 次', () => {
    expect(petCareBlockReason({ pets: [pet({ careToday: 3 })] }, 'pet1', TODAY)).toBe(
      '今天还能照顾 0 次'
    )
  })
})

describe('resolvePetEvolveStage', () => {
  it('超出当前经验可达阶段时夹紧到可达阶段', () => {
    expect(resolvePetEvolveStage(pet({ exp: 0 }), 5)).toEqual({ ok: true, stageIndex: 0 })
    expect(resolvePetEvolveStage(pet({ exp: 130 }), 5)).toEqual({ ok: true, stageIndex: 2 })
    expect(resolvePetEvolveStage(pet({ exp: 130 }), 2)).toEqual({ ok: true, stageIndex: 2 })
  })

  it('非法阶段直接拒绝，而不是截断成 0', () => {
    expect(resolvePetEvolveStage(pet(), -1)).toEqual({ ok: false, error: '进化阶段不正确' })
    expect(resolvePetEvolveStage(pet(), 1.5)).toEqual({ ok: false, error: '进化阶段不正确' })
    expect(resolvePetEvolveStage(pet(), Number.NaN)).toEqual({
      ok: false,
      error: '进化阶段不正确'
    })
    expect(resolvePetEvolveStage(pet(), '3' as unknown as number)).toEqual({
      ok: false,
      error: '进化阶段不正确'
    })
  })

  it('物种不存在时拒绝', () => {
    expect(resolvePetEvolveStage(pet({ speciesId: 'dragon' }), 1)).toEqual({
      ok: false,
      error: '这个养成物不存在啦'
    })
  })
})
