import { describe, expect, it } from 'vitest'
import type { AppData, Checkin, Pet, PetAdventureState } from '@shared/types'
import {
  POSTCARD_EVERY,
  buildInitialPetDex,
  buildPostcardContent,
  confirmEvolution,
  evolutionCopy,
  mergePetDex,
  realCheckinCount,
  settleAdventure,
  settleChildAdventure,
  withCelebratedStage
} from './petDiary'

/* ---------------- 测试夹具 ---------------- */

let seq = 0
const makeId = () => `id-${(seq += 1)}`

function makePet(over: Partial<Pet> = {}): Pet {
  return {
    id: 'pet-1',
    childId: 'child-1',
    speciesId: 'fox',
    name: '小狐',
    exp: 0,
    stageIndex: 0,
    mood: 80,
    lastCareDate: '',
    careToday: 0,
    createdAt: '2026-12-01T00:00:00.000Z',
    ...over
  } as unknown as Pet
}

function makeCheckin(over: Partial<Checkin> = {}): Checkin {
  return {
    id: makeId(),
    childId: 'child-1',
    date: '2026-12-16',
    ...over
  } as unknown as Checkin
}

function makeData(over: Partial<AppData> = {}): AppData {
  return {
    pets: [],
    checkins: [],
    petMemories: [],
    petDex: [],
    petAdventures: [],
    ...over
  } as unknown as AppData
}

function adventure(over: Partial<PetAdventureState> = {}): PetAdventureState {
  return {
    childId: 'child-1',
    progress: 0,
    totalPostcards: 0,
    ...over
  }
}

/* ---------------- 文案与初始化 ---------------- */

describe('evolutionCopy', () => {
  it('植物与宠物使用不同鼓励语', () => {
    expect(evolutionCopy('胡萝卜', '发芽', 'plant')).toContain('胡萝卜')
    expect(evolutionCopy('小狐', '少年狐', 'pet')).toContain('小狐')
  })
})

describe('withCelebratedStage', () => {
  it('缺省已庆祝阶段时初始化为当前阶段，已有值不覆盖', () => {
    const pets = [
      makePet({ id: 'a', stageIndex: 3 }),
      makePet({ id: 'b', stageIndex: 1, celebratedStage: 0 })
    ]
    const result = withCelebratedStage(pets)
    expect(result[0].celebratedStage).toBe(3)
    expect(result[1].celebratedStage).toBe(0)
  })
})

describe('buildInitialPetDex', () => {
  it('按孩子与物种聚合最高阶段', () => {
    // 真实阶段由 exp 推导：宠物阈值 [0,45,130,250,400,600]
    const dex = buildInitialPetDex([
      makePet({ childId: 'c1', speciesId: 'fox', exp: 45, stageIndex: 1 }),
      makePet({ childId: 'c1', speciesId: 'fox', exp: 250, stageIndex: 3 }),
      makePet({ childId: 'c1', speciesId: 'cat', exp: 130, stageIndex: 2 }),
      makePet({ childId: 'c2', speciesId: 'fox', exp: 400, stageIndex: 4 })
    ])
    const foxC1 = dex.find((d) => d.childId === 'c1' && d.speciesId === 'fox')
    const foxC2 = dex.find((d) => d.childId === 'c2' && d.speciesId === 'fox')
    expect(foxC1?.maxStage).toBe(3)
    expect(foxC2?.maxStage).toBe(4)
    expect(dex).toHaveLength(3)
  })

  it('合并数据库图鉴与当前宠物兜底进度时只增不减', () => {
    const dex = mergePetDex(
      [{ childId: 'c1', speciesId: 'fox', maxStage: 4 }],
      [
        { childId: 'c1', speciesId: 'fox', maxStage: 2 },
        { childId: 'c1', speciesId: 'cat', maxStage: 1 }
      ]
    )
    expect(dex).toHaveLength(2)
    expect(dex.find((entry) => entry.speciesId === 'fox')?.maxStage).toBe(4)
    expect(dex.find((entry) => entry.speciesId === 'cat')?.maxStage).toBe(1)
  })
})

/* ---------------- 进化确认 ---------------- */

describe('confirmEvolution', () => {
  it('抬升已庆祝阶段、更新图鉴并追加纪念', () => {
    const data = makeData({ pets: [makePet({ exp: 130, stageIndex: 2 })] })
    const next = confirmEvolution(data, {
      petId: 'pet-1',
      stageIndex: 2,
      at: '2026-12-16T08:00:00.000Z',
      makeId
    })
    expect(next.pets?.[0].celebratedStage).toBe(2)
    expect(next.petDex?.[0]).toMatchObject({ childId: 'child-1', speciesId: 'fox', maxStage: 2 })
    expect(next.petMemories).toHaveLength(1)
    expect(next.petMemories?.[0]).toMatchObject({
      type: 'evolve',
      petId: 'pet-1',
      stageIndex: 2
    })
  })

  it('同一宠物同一阶段重复确认不重复写纪念', () => {
    let data = makeData({ pets: [makePet({ exp: 130, stageIndex: 2 })] })
    const input = { stageIndex: 2, at: '2026-12-16T08:00:00.000Z', makeId }
    data = confirmEvolution(data, { petId: 'pet-1', ...input })
    data = confirmEvolution(data, { petId: 'pet-1', ...input })
    expect(data.petMemories).toHaveLength(1)
    expect(data.petDex).toHaveLength(1)
  })

  it('进化到更高阶段可再次记录，图鉴只增不减', () => {
    let data = makeData({ pets: [makePet({ exp: 130, stageIndex: 2 })] })
    data = confirmEvolution(data, {
      petId: 'pet-1',
      stageIndex: 2,
      at: '2026-12-16T08:00:00.000Z',
      makeId
    })
    // 经验继续累积到下一阶段（250 起进入 3 阶）
    data = {
      ...data,
      pets: (data.pets ?? []).map((item) => ({ ...item, exp: 250 }))
    }
    data = confirmEvolution(data, {
      petId: 'pet-1',
      stageIndex: 3,
      at: '2026-12-20T08:00:00.000Z',
      makeId
    })
    expect(data.petMemories).toHaveLength(2)
    expect(data.petDex?.[0].maxStage).toBe(3)
  })

  it('客户端传入超出经验可达的阶段时夹紧，不抬高图鉴', () => {
    const data = makeData({ pets: [makePet({ exp: 0, stageIndex: 0 })] })
    const next = confirmEvolution(data, {
      petId: 'pet-1',
      stageIndex: 5,
      at: '2026-12-16T08:00:00.000Z',
      makeId
    })
    expect(next.pets?.[0].celebratedStage ?? 0).toBe(0)
    expect(next.petDex?.[0]?.maxStage ?? 0).toBe(0)
    expect(next.petMemories).toHaveLength(0)
  })

  it('非法阶段（负数 / 非整数）原样返回，不写库', () => {
    const data = makeData({ pets: [makePet({ exp: 130, stageIndex: 2 })] })
    expect(
      confirmEvolution(data, { petId: 'pet-1', stageIndex: -1, at: '', makeId })
    ).toBe(data)
    expect(
      confirmEvolution(data, { petId: 'pet-1', stageIndex: 1.5, at: '', makeId })
    ).toBe(data)
  })

  it('宠物不存在时原样返回', () => {
    const data = makeData()
    expect(
      confirmEvolution(data, { petId: 'missing', stageIndex: 1, at: '', makeId })
    ).toBe(data)
  })
})

/* ---------------- 真实打卡计数 ---------------- */

describe('realCheckinCount', () => {
  it('排除补签、按孩子与日期过滤', () => {
    const checkins = [
      makeCheckin(),
      makeCheckin(),
      makeCheckin({ repair: true }),
      makeCheckin({ childId: 'other' }),
      makeCheckin({ date: '2026-12-15' })
    ]
    expect(realCheckinCount(checkins, 'child-1', '2026-12-16')).toBe(2)
  })
})

/* ---------------- 探险结算 ---------------- */

describe('settleAdventure', () => {
  const pet = makePet()
  const baseInput = {
    childId: 'child-1',
    date: '2026-12-16',
    pet,
    at: '2026-12-16T20:00:00.000Z',
    makeId,
    rng: () => 0.2
  }

  it('首次按当天打卡累积里程并记录基准', () => {
    const { state, postcards } = settleAdventure(undefined, { ...baseInput, todayCount: 3 })
    expect(state.progress).toBe(3)
    expect(state.settledCheckins).toBe(3)
    expect(state.settledDate).toBe('2026-12-16')
    expect(postcards).toHaveLength(0)
  })

  it('同日只结算新增打卡', () => {
    const first = settleAdventure(undefined, { ...baseInput, todayCount: 3 }).state
    const second = settleAdventure(first, { ...baseInput, todayCount: 5 }).state
    expect(second.progress).toBe(5)
    expect(second.settledCheckins).toBe(5)
  })

  it('打卡计数回退不产生负里程，也不回退已结算基准', () => {
    const first = settleAdventure(undefined, { ...baseInput, todayCount: 5 }).state
    const back = settleAdventure(first, { ...baseInput, todayCount: 2 }).state
    expect(back.progress).toBe(5)
    expect(back.settledCheckins).toBe(5)
  })

  it('跨天基准清零、不补昨天，未兑换里程保留', () => {
    const prev = adventure({
      settledDate: '2026-12-15',
      settledCheckins: 6,
      progress: 10
    })
    const next = settleAdventure(prev, { ...baseInput, date: '2026-12-16', todayCount: 4 }).state
    expect(next.progress).toBe(14)
    expect(next.settledDate).toBe('2026-12-16')
    expect(next.settledCheckins).toBe(4)
  })

  it('每日新增里程封顶 6', () => {
    const { state } = settleAdventure(undefined, { ...baseInput, todayCount: 100 })
    expect(state.progress).toBe(6)
    expect(state.settledCheckins).toBe(6)
  })

  it('达到阈值产出一张明信片并扣减里程、累加序号', () => {
    const prev = adventure({
      settledDate: '2026-12-16',
      settledCheckins: 5,
      progress: POSTCARD_EVERY - 1,
      totalPostcards: 2
    })
    const { state, postcards } = settleAdventure(prev, { ...baseInput, todayCount: 6 })
    expect(postcards).toHaveLength(1)
    expect(state.progress).toBe(0)
    expect(state.totalPostcards).toBe(3)
    const card = postcards[0]
    expect(card.type).toBe('postcard')
    expect(card.childId).toBe('child-1')
    expect(card.petId).toBe('pet-1')
    expect(card.locationId).toBeTruthy()
    expect(card.title).toContain('明信片')
    expect(card.text.length).toBeGreaterThan(0)
    expect(card.stageIndex).toBe(0)
  })

  it('一次结算最多产出一张，超出阈值的里程结转', () => {
    const prev = adventure({
      settledDate: '2026-12-16',
      settledCheckins: 0,
      progress: POSTCARD_EVERY - 1,
      totalPostcards: 0
    })
    // 封顶 6：(14 + 6) = 20，只出 1 张，余 5
    const { state, postcards } = settleAdventure(prev, { ...baseInput, todayCount: 6 })
    expect(postcards).toHaveLength(1)
    expect(state.progress).toBe(20 - POSTCARD_EVERY)
  })
})

describe('settleChildAdventure', () => {
  it('没有宠物时原样返回', () => {
    const data = makeData()
    const result = settleChildAdventure(data, {
      childId: 'child-1',
      date: '2026-12-16',
      at: '',
      makeId
    })
    expect(result.data).toBe(data)
    expect(result.postcards).toEqual([])
  })

  it('排除补签并把明信片与探险状态写回 data', () => {
    const data = makeData({
      pets: [makePet()],
      checkins: [
        // 已有 14 里程，今天 1 条真实打卡即可出片；补签不计入
        makeCheckin(),
        makeCheckin({ repair: true })
      ],
      petAdventures: [
        adventure({ settledDate: '2026-12-15', settledCheckins: 6, progress: POSTCARD_EVERY - 1 })
      ]
    })
    const result = settleChildAdventure(data, {
      childId: 'child-1',
      date: '2026-12-16',
      at: '2026-12-16T20:00:00.000Z',
      makeId
    })
    expect(result.postcards).toHaveLength(1)
    expect(result.data.petMemories).toHaveLength(1)
    expect(result.data.petAdventures?.[0].settledDate).toBe('2026-12-16')
    expect(result.data.petAdventures?.[0].progress).toBe(0)
  })

  it('同日无新增时不产生无意义写回（返回同一引用）', () => {
    const data = makeData({
      pets: [makePet()],
      checkins: [makeCheckin(), makeCheckin()],
      petAdventures: [
        adventure({ settledDate: '2026-12-16', settledCheckins: 2, progress: 2 })
      ]
    })
    const first = settleChildAdventure(data, {
      childId: 'child-1',
      date: '2026-12-16',
      at: '2026-12-16T20:00:00.000Z',
      makeId
    })
    // 第一次会更新 updatedAt 等状态；用其返回的 data 再结算一次应原样返回
    const second = settleChildAdventure(first.data, {
      childId: 'child-1',
      date: '2026-12-16',
      at: '2026-12-16T20:05:00.000Z',
      makeId
    })
    expect(second.data).toBe(first.data)
    expect(second.postcards).toEqual([])
  })

  it('不同孩子的探险状态与明信片隔离', () => {
    const data = makeData({
      pets: [makePet({ childId: 'c1' }), makePet({ id: 'p2', childId: 'c2' })],
      checkins: [makeCheckin({ childId: 'c2' })],
      petAdventures: [adventure({ childId: 'c2', progress: POSTCARD_EVERY - 1 })]
    })
    const r1 = settleChildAdventure(data, { childId: 'c1', date: '2026-12-16', at: '', makeId })
    expect(r1.postcards).toEqual([])
    const r2 = settleChildAdventure(data, { childId: 'c2', date: '2026-12-16', at: '', makeId })
    expect(r2.postcards).toHaveLength(1)
    expect(r2.postcards[0].childId).toBe('c2')
  })
})

describe('buildPostcardContent', () => {
  it('文案已填入地点且标题非空', () => {
    const content = buildPostcardContent(0, 'pet', () => 0.5)
    expect(content.text).not.toContain('{place}')
    expect(content.locationName.length).toBeGreaterThan(0)
    expect(content.stamp.length).toBeGreaterThan(0)
  })

  it('尽量避开上一张地点', () => {
    // 第一次随机落在索引 0（cabin），随后两次落到其他地点
    const seqRng = (values: number[]) => {
      let i = 0
      return () => values[i++ % values.length]
    }
    const first = buildPostcardContent(0, 'pet', () => 0.01)
    const second = buildPostcardContent(0, 'pet', seqRng([0.01, 0.5]), first.locationId)
    expect(second.locationId).not.toBe(first.locationId)
  })
})
