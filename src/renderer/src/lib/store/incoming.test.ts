import { describe, expect, it } from 'vitest'
import type { AppData, MobileOp, Pet } from '@shared/types'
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

function makeData(pets: Pet[]): AppData {
  return {
    children: [{ id: 'c1' }],
    pets,
    petDex: [],
    petMemories: []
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
