import { describe, expect, it } from 'vitest'
import type { AppData, Pet } from '@shared/types'
import {
  DAILY_CARE_LIMIT,
  getSpecies,
  isMaxStage,
  stageIndexOf
} from './catalog'
import { applyCare, applyCheckinGrowth, canCareToday, settlePetMood } from './growth'

const today = '2026-11-27'

function makePet(over: Partial<Pet> = {}): Pet {
  return {
    id: 'pet1',
    childId: 'c1',
    speciesId: 'cabbage',
    name: '包包菜',
    stageIndex: 0,
    exp: 0,
    mood: 80,
    careToday: 0,
    createdAt: '2026-11-20T00:00:00.000Z',
    ...over
  }
}

function makeData(pets: Pet[]): AppData {
  return { pets } as unknown as AppData
}

describe('stageIndexOf', () => {
  const cabbage = getSpecies('cabbage')!

  it('exp 为 0 时在第一阶段', () => {
    expect(stageIndexOf(cabbage, 0)).toBe(0)
  })

  it('达到阈值时升级到对应阶段', () => {
    expect(stageIndexOf(cabbage, 5)).toBe(1)
    expect(stageIndexOf(cabbage, 15)).toBe(2)
    expect(stageIndexOf(cabbage, 30)).toBe(3)
  })

  it('超过最大阈值时停在最后一阶段', () => {
    expect(stageIndexOf(cabbage, 999)).toBe(cabbage.stages.length - 1)
    expect(isMaxStage(cabbage, cabbage.stages.length - 1)).toBe(true)
  })
})

describe('applyCheckinGrowth', () => {
  it('给指定孩子的宠物加经验并在跨越阈值时升级', () => {
    const pet = makePet({ exp: 4 }) // 下一阶段阈值 5
    const result = applyCheckinGrowth(makeData([pet]), 'c1', 1)
    expect(result.data.pets?.[0].exp).toBe(5)
    expect(result.data.pets?.[0].stageIndex).toBe(1)
    expect(result.leveledUp).toHaveLength(1)
  })

  it('满级宠物不再获得经验', () => {
    const cabbage = getSpecies('cabbage')!
    const pet = makePet({ exp: 100, stageIndex: cabbage.stages.length - 1 })
    const result = applyCheckinGrowth(makeData([pet]), 'c1', 1)
    expect(result.data.pets?.[0].exp).toBe(100)
    expect(result.leveledUp).toHaveLength(0)
  })

  it('不影响其他孩子的宠物', () => {
    const p1 = makePet({ id: 'a', childId: 'c1', exp: 0 })
    const p2 = makePet({ id: 'b', childId: 'c2', exp: 0 })
    const result = applyCheckinGrowth(makeData([p1, p2]), 'c1', 1)
    expect(result.data.pets?.find((p) => p.id === 'a')?.exp).toBe(1)
    expect(result.data.pets?.find((p) => p.id === 'b')?.exp).toBe(0)
  })

  it('种类不存在时跳过该宠物', () => {
    const pet = makePet({ speciesId: 'nope' })
    const result = applyCheckinGrowth(makeData([pet]), 'c1', 1)
    expect(result.data.pets?.[0].exp).toBe(0)
  })
})

describe('applyCare', () => {
  it('照顾增加心情与经验、累计次数', () => {
    const pet = makePet({ exp: 0, mood: 50, careToday: 0, lastCareDate: today })
    const { pet: next } = applyCare(pet, 'feed', today)
    expect(next.mood).toBe(65)
    expect(next.exp).toBe(1)
    expect(next.careToday).toBe(1)
  })

  it('达到每日上限后不再增加心情/经验/次数', () => {
    const pet = makePet({
      exp: 0,
      mood: 80,
      careToday: DAILY_CARE_LIMIT,
      lastCareDate: today
    })
    const { pet: next } = applyCare(pet, 'feed', today)
    expect(next.mood).toBe(80)
    expect(next.exp).toBe(0)
    expect(next.careToday).toBe(DAILY_CARE_LIMIT)
  })

  it('跨天重置每日次数', () => {
    const pet = makePet({ careToday: DAILY_CARE_LIMIT, lastCareDate: '2026-11-26' })
    expect(canCareToday(pet, today)).toBe(true)
    const { pet: next } = applyCare(pet, 'water', today)
    expect(next.careToday).toBe(1)
    expect(next.lastCareDate).toBe(today)
  })

  it('照顾也能触发升级', () => {
    const pet = makePet({
      speciesId: 'cabbage',
      exp: 4,
      mood: 50,
      careToday: 0,
      lastCareDate: today
    })
    const { pet: next, leveledUp } = applyCare(pet, 'play', today)
    expect(next.exp).toBe(5)
    expect(next.stageIndex).toBe(1)
    expect(leveledUp).toBe(true)
  })
})

describe('settlePetMood', () => {
  it('跨天进入时回落心情', () => {
    const pet = makePet({ mood: 80, lastCareDate: '2026-11-20' })
    expect(settlePetMood(pet, today).mood).toBe(70)
  })

  it('当天不回落', () => {
    const pet = makePet({ mood: 80, lastCareDate: today })
    expect(settlePetMood(pet, today).mood).toBe(80)
  })

  it('从未照顾过不回落', () => {
    const pet = makePet({ mood: 80, lastCareDate: undefined })
    expect(settlePetMood(pet, today).mood).toBe(80)
  })
})
