import { describe, expect, it } from 'vitest'
import type { AppData, Checkin, Pet } from '@shared/types'
import {
  DAILY_CARE_LIMIT,
  DAILY_CHECKIN_EXP_CAP,
  getSpecies,
  isMaxStage,
  stageIndexOf
} from './catalog'
import {
  applyCare,
  applyCheckinGrowth,
  canCareToday,
  migrateLegacyPetExp,
  migrateLegacyPetsGrowth,
  settlePetMood
} from './growth'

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

function makeCheckins(childId: string, date: string, count: number): Checkin[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `chk-${date}-${i}`,
    childId,
    activityId: `act-${i}`,
    date,
    at: `${date}T08:00:00.000Z`,
    by: 'child'
  })) as unknown as Checkin[]
}

function makeData(pets: Pet[], checkins: Checkin[] = []): AppData {
  return { pets, checkins } as unknown as AppData
}

describe('stageIndexOf', () => {
  const cabbage = getSpecies('cabbage')!

  it('exp 为 0 时在第一阶段', () => {
    expect(stageIndexOf(cabbage, 0)).toBe(0)
  })

  it('达到新曲线阈值时升级到对应阶段', () => {
    expect(stageIndexOf(cabbage, 40)).toBe(1)
    expect(stageIndexOf(cabbage, 120)).toBe(2)
    expect(stageIndexOf(cabbage, 260)).toBe(3)
  })

  it('超过最大阈值时停在最后一阶段', () => {
    expect(stageIndexOf(cabbage, 9999)).toBe(cabbage.stages.length - 1)
    expect(isMaxStage(cabbage, cabbage.stages.length - 1)).toBe(true)
  })

  it('宠物有 6 个成长形态', () => {
    const fox = getSpecies('fox')!
    expect(fox.stages).toHaveLength(6)
    expect(fox.stages.map((s) => s.name)).toEqual([
      '幼年',
      '少年',
      '青年',
      '成年',
      '成熟',
      '羁绊'
    ])
  })
})

describe('applyCheckinGrowth', () => {
  it('给指定孩子的宠物加经验并在跨越阈值时升级（不传日期不做日上限拦截）', () => {
    const pet = makePet({ exp: 39 }) // 下一阶段阈值 40
    const result = applyCheckinGrowth(makeData([pet]), 'c1', 1)
    expect(result.data.pets?.[0].exp).toBe(40)
    expect(result.data.pets?.[0].stageIndex).toBe(1)
    expect(result.leveledUp).toHaveLength(1)
  })

  it('满级宠物不再获得经验', () => {
    const cabbage = getSpecies('cabbage')!
    const pet = makePet({ exp: 260, stageIndex: cabbage.stages.length - 1 })
    const result = applyCheckinGrowth(makeData([pet]), 'c1', 1)
    expect(result.data.pets?.[0].exp).toBe(260)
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

  it('当日打卡次数未超上限时正常获得经验', () => {
    const pet = makePet({ exp: 0 })
    // data 中已包含本次打卡，共 DAILY_CHECKIN_EXP_CAP 条（本次是第 CAP 条）
    const checkins = makeCheckins('c1', today, DAILY_CHECKIN_EXP_CAP)
    const result = applyCheckinGrowth(makeData([pet], checkins), 'c1', 1, today)
    expect(result.data.pets?.[0].exp).toBe(1)
  })

  it('当日打卡超过上限后不再获得经验', () => {
    const pet = makePet({ exp: 10 })
    const checkins = makeCheckins('c1', today, DAILY_CHECKIN_EXP_CAP + 1)
    const result = applyCheckinGrowth(makeData([pet], checkins), 'c1', 1, today)
    expect(result.data.pets?.[0].exp).toBe(10)
    expect(result.leveledUp).toHaveLength(0)
  })

  it('日上限按打卡归属日期与孩子分别统计（补卡不占用今天额度）', () => {
    const pet = makePet({ exp: 0 })
    // 今天只有 1 条；另有 10 条是补历史日期、10 条属于其他孩子
    const checkins = [
      ...makeCheckins('c1', today, 1),
      ...makeCheckins('c1', '2026-10-01', 10),
      ...makeCheckins('c2', today, 10)
    ]
    const result = applyCheckinGrowth(makeData([pet], checkins), 'c1', 1, today)
    expect(result.data.pets?.[0].exp).toBe(1)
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
      exp: 39,
      mood: 50,
      careToday: 0,
      lastCareDate: today
    })
    const { pet: next, leveledUp } = applyCare(pet, 'play', today)
    expect(next.exp).toBe(40)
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

describe('migrateLegacyPetExp', () => {
  const fox = getSpecies('fox')!
  const cabbage = getSpecies('cabbage')!

  it('宠物旧锚点映射到对应的新阶段阈值', () => {
    expect(migrateLegacyPetExp(fox, 0)).toBe(0)
    expect(migrateLegacyPetExp(fox, 8)).toBe(45) // 旧少年 → 新少年
    expect(migrateLegacyPetExp(fox, 20)).toBe(250) // 旧成年 → 新成年（不直接到最终形态）
  })

  it('宠物旧阶段内进度按比例线性映射', () => {
    // 旧少年区间 [8,20] 的中点 → 新曲线 [45,250] 的中点
    expect(migrateLegacyPetExp(fox, 14)).toBe(148)
  })

  it('植物旧四阶段与新阈值一一对齐', () => {
    expect(migrateLegacyPetExp(cabbage, 0)).toBe(0)
    expect(migrateLegacyPetExp(cabbage, 5)).toBe(40)
    expect(migrateLegacyPetExp(cabbage, 15)).toBe(120)
    expect(migrateLegacyPetExp(cabbage, 30)).toBe(260)
    expect(migrateLegacyPetExp(cabbage, 10)).toBe(80)
  })

  it('批量迁移后重算阶段下标，已成年宠物不降级', () => {
    const oldAdultFox = makePet({ speciesId: 'fox', exp: 20, stageIndex: 2 })
    const [next] = migrateLegacyPetsGrowth([oldAdultFox])
    expect(next.exp).toBe(250)
    expect(next.stageIndex).toBe(3) // 新曲线“成年”
  })

  it('未知种类原样保留', () => {
    const pet = makePet({ speciesId: 'unknown', exp: 7 })
    const [next] = migrateLegacyPetsGrowth([pet])
    expect(next).toBe(pet)
  })
})
