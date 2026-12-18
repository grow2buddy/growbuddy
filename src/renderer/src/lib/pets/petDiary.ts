/**
 * 养成第一期：进化纪念、图鉴解锁、探险明信片的纯逻辑。
 *
 * 设计原则：
 * - 不直接读写存储 / 不依赖 React，所有时间、id、随机源由调用方注入，便于单测；
 * - 进化纪念与图鉴按“阶段只增不减”幂等写入；
 * - 探险里程只统计当天真实打卡（排除补签 repair），跨天不补历史，避免一次爆多张；
 * - 明信片是收集型惊喜，第一期不接入货币 / 抽卡，避免影响既有经济系统。
 */
import type {
  AppData,
  Checkin,
  Pet,
  PetAdventureState,
  PetDexEntry,
  PetMemory
} from '@shared/types'
import { getSpecies, stageIndexOf } from './catalog'
import { resolvePetEvolveStage } from '@shared/sync/applyPetOp'

/** 每累计多少探险里程寄回一张明信片（约 3~5 天一张，常量可后续按反馈调整） */
export const POSTCARD_EVERY = 15
/** 每天计入探险里程的打卡上限，与打卡经验日上限对齐，防止补卡/刷打卡冲明信片 */
export const DAILY_ADVENTURE_CHECKIN_CAP = 6

/* ------------------------------------------------------------------ */
/* 随机与文案                                                          */
/* ------------------------------------------------------------------ */

/** 可复现的伪随机源（测试 / 按日期生成时使用） */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

interface PostcardPlace {
  id: string
  name: string
  stamp: string
}

/** 探险地点，呼应「萌宠花园」主题世界的九宫格场景 */
export const POSTCARD_PLACES: PostcardPlace[] = [
  { id: 'cabin', name: '花园木屋', stamp: '🏡' },
  { id: 'sunflower', name: '向日葵小径', stamp: '🌻' },
  { id: 'hydrangea', name: '绣球花圃', stamp: '💐' },
  { id: 'wheat', name: '金色麦浪坡', stamp: '🌾' },
  { id: 'carrot', name: '胡萝卜菜园', stamp: '🥕' },
  { id: 'cabbage', name: '卷心菜园', stamp: '🥬' },
  { id: 'fence', name: '栅栏小院', stamp: '🪵' },
  { id: 'tree', name: '老橡树下', stamp: '🌳' },
  { id: 'path', name: '石头小路', stamp: '🪨' }
]

const PET_POSTCARD_LINES = [
  '今天你认真做事的时候，我在{place}晒着太阳等你，风里都是花香。',
  '我沿着小路走了很远，把你今天的努力都悄悄记在心里啦。',
  '路过{place}时我捡了片最漂亮的叶子，想带回来送给你。',
  '和你一起长大的每一天，都像花园里的晴天一样暖和。',
  '我在{place}打了个小盹，梦里你又学会了新本领，真为你骄傲。',
  '这张明信片盖了{place}的邮戳，寄给我最喜欢的你。'
]

const PLANT_POSTCARD_LINES = [
  '你认真生活的时候，我在{place}悄悄长出了新的叶子。',
  '今天的阳光和水都刚刚好，我把这份舒服写进明信片寄给你。',
  '我在{place}扎根、晒太阳，也在陪着你一点点变棒。',
  '风从{place}吹过来，带着花开的味道，像你今天的好心情。',
  '等你来看我的时候，我又会比昨天更精神一点哦。'
]

/** 进化 / 成熟时的鼓励语 */
export function evolutionCopy(
  speciesName: string,
  stageName: string,
  kind: 'pet' | 'plant'
): string {
  if (kind === 'plant') {
    return `${speciesName}进入了「${stageName}」。每一次浇水和等待都没有白费，它正用新的生长回应你的耐心。`
  }
  return `${speciesName}成长到「${stageName}」啦。这些天的陪伴、打卡和照顾，都变成了它长大的力量。`
}

function fillLine(template: string, placeName: string): string {
  // 手机端构建目标是 Chrome 80 WebView，不能用 String.prototype.replaceAll
  return template.split('{place}').join(placeName)
}

export interface PostcardContent {
  locationId: string
  locationName: string
  stamp: string
  title: string
  text: string
}

/**
 * 生成一张明信片文案。
 * @param index 这是该孩子的第几张（从 0 开始），用于轮换文案
 * @param kind 宠物 / 植物，选择不同语料
 * @param rng 随机源（默认 Math.random）
 * @param avoidLocationId 尽量避免与上一张地点重复
 */
export function buildPostcardContent(
  index: number,
  kind: 'pet' | 'plant',
  rng: () => number = Math.random,
  avoidLocationId?: string
): PostcardContent {
  const lines = kind === 'plant' ? PLANT_POSTCARD_LINES : PET_POSTCARD_LINES

  // 先选地点（尽量避开上一张），再把地点填进文案
  let place = POSTCARD_PLACES[Math.floor(rng() * POSTCARD_PLACES.length)]
  if (avoidLocationId && POSTCARD_PLACES.length > 1) {
    let guard = 0
    while (place.id === avoidLocationId && guard < 6) {
      place = POSTCARD_PLACES[Math.floor(rng() * POSTCARD_PLACES.length)]
      guard += 1
    }
  }
  const text = fillLine(lines[index % lines.length], place.name)

  return {
    locationId: place.id,
    locationName: place.name,
    stamp: place.stamp,
    title: `来自${place.name}的明信片`,
    text
  }
}

/* ------------------------------------------------------------------ */
/* 旧存档初始化（schema < 29）                                          */
/* ------------------------------------------------------------------ */

/** 旧宠物不补播历史进化：把已庆祝阶段初始化为当前阶段 */
export function withCelebratedStage(pets: Pet[]): Pet[] {
  return pets.map((pet) =>
    typeof pet.celebratedStage === 'number' ? pet : { ...pet, celebratedStage: pet.stageIndex }
  )
}

/** 由当前宠物聚合图鉴初始进度（历史最高阶段） */
export function buildInitialPetDex(pets: Pet[]): PetDexEntry[] {
  const map = new Map<string, PetDexEntry>()
  for (const pet of pets) {
    const species = getSpecies(pet.speciesId)
    const maxStage = species ? stageIndexOf(species, pet.exp) : pet.stageIndex
    const key = `${pet.childId}::${pet.speciesId}`
    const prev = map.get(key)
    if (!prev || maxStage > prev.maxStage) {
      map.set(key, { childId: pet.childId, speciesId: pet.speciesId, maxStage })
    }
  }
  return Array.from(map.values())
}

/** 合并数据库图鉴与由当前宠物推导出的兜底图鉴，历史最高阶段只增不减。 */
export function mergePetDex(...groups: PetDexEntry[][]): PetDexEntry[] {
  const map = new Map<string, PetDexEntry>()
  for (const group of groups) {
    for (const entry of group) {
      const key = `${entry.childId}::${entry.speciesId}`
      const prev = map.get(key)
      if (!prev || entry.maxStage > prev.maxStage) map.set(key, { ...entry })
    }
  }
  return Array.from(map.values())
}

/* ------------------------------------------------------------------ */
/* 进化确认（幂等）                                                     */
/* ------------------------------------------------------------------ */

export interface ConfirmEvolutionInput {
  petId: string
  stageIndex: number
  at: string
  makeId: () => string
}

/**
 * 关闭/确认进化仪式时调用：
 * - 按当前经验可达阶段夹紧后再落库（非法阶段原样返回，不写库）；
 * - 抬高 pet.celebratedStage；
 * - upsert 图鉴最高阶段（只增不减）；
 * - 追加一条进化纪念（同宠物同阶段已存在、或阶段低于已庆祝阶段时不重复写）。
 */
export function confirmEvolution(data: AppData, input: ConfirmEvolutionInput): AppData {
  const pets = data.pets ?? []
  const target = pets.find((p) => p.id === input.petId)
  if (!target) return data

  const resolved = resolvePetEvolveStage(target, input.stageIndex)
  if (!resolved.ok) return data
  const stageIndex = resolved.stageIndex
  const species = getSpecies(target.speciesId)
  if (!species) return data
  const stageName = species.stages[stageIndex]?.name ?? ''

  const celebrated = Math.max(0, Math.floor(target.celebratedStage ?? 0))
  if (stageIndex <= celebrated) {
    // 乱序重放的低阶段不再写纪念；只有图鉴落后于已庆祝阶段时才顺手修正，
    // 没有图鉴条目时保持原样，避免被一条无效 op 凭空建出记录
    const hasEntry = (data.petDex ?? []).some(
      (entry) => entry.childId === target.childId && entry.speciesId === target.speciesId
    )
    if (!hasEntry) return data
    const repaired = upsertDex(data.petDex ?? [], target.childId, target.speciesId, celebrated)
    return repaired === data.petDex ? data : { ...data, petDex: repaired }
  }

  const nextPets = pets.map((p) =>
    p.id === target.id ? { ...p, celebratedStage: stageIndex } : p
  )
  const dex = upsertDex(data.petDex ?? [], target.childId, target.speciesId, stageIndex)

  const memories = data.petMemories ?? []
  const duplicated = memories.some(
    (m) => m.type === 'evolve' && m.petId === target.id && m.stageIndex === stageIndex
  )
  let nextMemories = memories
  if (!duplicated) {
    const memory: PetMemory = {
      id: input.makeId(),
      childId: target.childId,
      petId: target.id,
      speciesId: target.speciesId,
      type: 'evolve',
      at: input.at,
      stageIndex,
      title: `${target.name} · ${stageName}`,
      text: evolutionCopy(species.name, stageName, species.kind)
    }
    nextMemories = [memory, ...memories]
  }

  return { ...data, pets: nextPets, petDex: dex, petMemories: nextMemories }
}

function upsertDex(
  dex: PetDexEntry[],
  childId: string,
  speciesId: string,
  maxStage: number
): PetDexEntry[] {
  const idx = dex.findIndex((d) => d.childId === childId && d.speciesId === speciesId)
  if (idx < 0) return [...dex, { childId, speciesId, maxStage }]
  if (dex[idx].maxStage >= maxStage) return dex
  const next = dex.slice()
  next[idx] = { ...dex[idx], maxStage }
  return next
}

/* ------------------------------------------------------------------ */
/* 探险明信片                                                          */
/* ------------------------------------------------------------------ */

/** 当天真实打卡条数（排除补签卡） */
export function realCheckinCount(checkins: Checkin[], childId: string, date: string): number {
  return checkins.filter(
    (c) => c.childId === childId && c.date === date && c.repair !== true
  ).length
}

export interface SettleAdventureInput {
  childId: string
  date: string
  /** 当天真实打卡数（已排除补签） */
  todayCount: number
  /** 带回明信片的代表宠物（当前选中或第一只） */
  pet: Pet
  at: string
  makeId: () => string
  rng?: () => number
  /** 尽量避免与上一张明信片相同的地点 */
  avoidLocationId?: string
}

export interface SettleAdventureResult {
  state: PetAdventureState
  postcards: PetMemory[]
}

/**
 * 按当日新增打卡幂等累积探险里程，达到阈值生成明信片。
 * - 跨天：基准重置为当前条数，不补昨天；未兑换里程保留；
 * - 同日：只累计相对已结算基准的新增量，且每日增量封顶；
 * - 一次结算最多产出 1 张明信片，避免极端补录一次刷屏。
 */
export function settleAdventure(
  prev: PetAdventureState | undefined,
  input: SettleAdventureInput
): SettleAdventureResult {
  const sameDay = prev?.settledDate === input.date
  const baseline = sameDay ? prev?.settledCheckins ?? 0 : 0
  const cappedCount = Math.min(input.todayCount, DAILY_ADVENTURE_CHECKIN_CAP)
  // 打卡记录被删除等导致计数回退时，不产生负里程，也不回退已结算基准
  const delta = Math.max(0, cappedCount - Math.min(baseline, cappedCount))
  const progress = (prev?.progress ?? 0) + delta

  const baseState: PetAdventureState = {
    childId: input.childId,
    settledDate: input.date,
    settledCheckins: Math.max(baseline, cappedCount),
    progress,
    totalPostcards: prev?.totalPostcards ?? 0,
    updatedAt: input.at
  }

  if (progress < POSTCARD_EVERY) {
    return { state: baseState, postcards: [] }
  }

  const index = baseState.totalPostcards
  const species = getSpecies(input.pet.speciesId)
  const kind: 'pet' | 'plant' = species?.kind === 'plant' ? 'plant' : 'pet'
  const content = buildPostcardContent(
    index,
    kind,
    input.rng ?? Math.random,
    input.avoidLocationId
  )

  const postcard: PetMemory = {
    id: input.makeId(),
    childId: input.childId,
    petId: input.pet.id,
    speciesId: input.pet.speciesId,
    type: 'postcard',
    at: input.at,
    title: content.title,
    text: content.text,
    locationId: content.locationId,
    stageIndex: species ? stageIndexOf(species, input.pet.exp) : input.pet.stageIndex,
    source: 'checkin'
  }

  return {
    state: {
      ...baseState,
      progress: progress - POSTCARD_EVERY,
      totalPostcards: index + 1
    },
    postcards: [postcard]
  }
}

/**
 * 对整个 AppData 结算某孩子的探险：更新 adventure 状态并把明信片插入纪念册。
 * 无宠物时原样返回（明信片需要宠物形象，养成页仅在有宠物时调用）。
 */
export function settleChildAdventure(
  data: AppData,
  input: Omit<SettleAdventureInput, 'todayCount' | 'pet'> & { petId?: string }
): { data: AppData; postcards: PetMemory[] } {
  const pets = (data.pets ?? []).filter((p) => p.childId === input.childId)
  if (pets.length === 0) return { data, postcards: [] }
  const pet =
    (input.petId ? pets.find((p) => p.id === input.petId) : undefined) ?? pets[0]

  const todayCount = realCheckinCount(data.checkins ?? [], input.childId, input.date)
  const prev = (data.petAdventures ?? []).find((a) => a.childId === input.childId)

  // 找上一张明信片地点，尽量避免连续重复
  const lastPlace = (data.petMemories ?? []).find(
    (m) => m.type === 'postcard' && m.childId === input.childId
  )?.locationId
  const rng =
    input.rng ??
    mulberry32(hashString(`${input.childId}:${input.date}:${prev?.totalPostcards ?? 0}`))

  const result = settleAdventure(prev, {
    childId: input.childId,
    date: input.date,
    todayCount,
    pet,
    at: input.at,
    makeId: input.makeId,
    rng,
    avoidLocationId: lastPlace
  })

  if (result.postcards.length === 0 && prev?.settledDate === input.date) {
    // 同日且基准无变化：无需写回，避免无意义 commit
    return { data, postcards: [] }
  }

  const adventures = upsertAdventure(data.petAdventures ?? [], result.state)
  const memories = [...result.postcards, ...(data.petMemories ?? [])]
  return {
    data: { ...data, petAdventures: adventures, petMemories: memories },
    postcards: result.postcards
  }
}

function upsertAdventure(
  list: PetAdventureState[],
  next: PetAdventureState
): PetAdventureState[] {
  const idx = list.findIndex((a) => a.childId === next.childId)
  if (idx < 0) return [...list, next]
  const copy = list.slice()
  copy[idx] = next
  return copy
}

function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}
