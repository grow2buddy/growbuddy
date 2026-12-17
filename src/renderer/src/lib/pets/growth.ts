import type { AppData, CareAction, CompanionSpecies, Pet } from '@shared/types'
import {
  CARE_EXP_GAIN,
  CARE_MOOD_GAIN,
  DAILY_CARE_LIMIT,
  DAILY_CHECKIN_EXP_CAP,
  EXP_PER_CHECKIN,
  MAX_MOOD,
  MOOD_DECAY_PER_DAY,
  getSpecies,
  isMaxStage,
  stageIndexOf
} from './catalog'

export interface GrowthResult {
  data: AppData
  /** 本次升级的养成物（便于提示） */
  leveledUp: Pet[]
}

/**
 * 打卡成功：给该孩子所有未满级养成物加经验，跨越阶段阈值则自动升级。
 * 传入 date（打卡归属日期）时启用每日打卡经验上限：data.checkins 需已包含本次打卡记录，
 * 按“当天第几条打卡”判断，超过 DAILY_CHECKIN_EXP_CAP 的部分不再给宠物加经验。
 * 不传 date 时不做上限拦截（保留按次发放的底层能力，主要供测试/批量结算使用）。
 */
export function applyCheckinGrowth(
  data: AppData,
  childId: string,
  expGain: number = EXP_PER_CHECKIN,
  date?: string
): GrowthResult {
  const pets = data.pets ?? []
  if (pets.length === 0) return { data, leveledUp: [] }

  let effectiveGain = expGain
  if (date) {
    const dayCheckinCount = (data.checkins ?? []).filter(
      (checkin) => checkin.childId === childId && checkin.date === date
    ).length
    if (dayCheckinCount > DAILY_CHECKIN_EXP_CAP) effectiveGain = 0
  }
  // 超出每日打卡成长上限：宠物经验不变（打卡记录本身已在外层写入，不受影响）
  if (effectiveGain <= 0) return { data, leveledUp: [] }

  const leveledUp: Pet[] = []
  let changed = false
  const nextPets = pets.map((pet) => {
    if (pet.childId !== childId) return pet
    const species = getSpecies(pet.speciesId)
    if (!species) return pet
    const currentStage = stageIndexOf(species, pet.exp)
    if (isMaxStage(species, currentStage)) return pet
    changed = true
    const newExp = pet.exp + effectiveGain
    const newStage = stageIndexOf(species, newExp)
    const updated: Pet = { ...pet, exp: newExp, stageIndex: newStage }
    if (newStage > currentStage) leveledUp.push(updated)
    return updated
  })
  if (!changed) return { data, leveledUp: [] }
  return { data: { ...data, pets: nextPets }, leveledUp }
}

/** 跨天时结算心情自然回落（打开养成页签时调用，轻量：只扣一次） */
export function settlePetMood(pet: Pet, today: string): Pet {
  if (!pet.lastCareDate || pet.lastCareDate >= today) return pet
  return { ...pet, mood: Math.max(0, pet.mood - MOOD_DECAY_PER_DAY) }
}

/** 今天是否还能照顾 */
export function canCareToday(pet: Pet, today: string): boolean {
  if (pet.lastCareDate !== today) return true
  return pet.careToday < DAILY_CARE_LIMIT
}

function resetCareIfNewDay(pet: Pet, today: string): Pet {
  if (pet.lastCareDate === today) return pet
  return { ...pet, careToday: 0, lastCareDate: today }
}

/** 执行一次照顾；返回新 pet 与是否升级。已达每日上限时不增加次数/心情/经验 */
export function applyCare(
  pet: Pet,
  _action: CareAction,
  today: string
): { pet: Pet; leveledUp: boolean } {
  const reset = resetCareIfNewDay(pet, today)
  if (reset.careToday >= DAILY_CARE_LIMIT) {
    return { pet: reset, leveledUp: false }
  }
  const species = getSpecies(reset.speciesId)
  const currentStage = species ? stageIndexOf(species, reset.exp) : reset.stageIndex
  const maxed = species ? isMaxStage(species, currentStage) : true
  const newExp = maxed ? reset.exp : reset.exp + CARE_EXP_GAIN
  const newStage = species ? stageIndexOf(species, newExp) : currentStage
  const updated: Pet = {
    ...reset,
    careToday: reset.careToday + 1,
    lastCareDate: today,
    mood: Math.min(MAX_MOOD, reset.mood + CARE_MOOD_GAIN),
    exp: newExp,
    stageIndex: newStage
  }
  return { pet: updated, leveledUp: newStage > currentStage }
}

/* ------------------------------------------------------------------ */
/* 旧版成长曲线迁移（schemaVersion < 28）                              */
/* ------------------------------------------------------------------ */

/**
 * 旧曲线阈值（2026-12 前）：宠物 3 段 0/8/20，植物 4 段 0/5/15/30。
 * targetStageIndexes 给出每个旧阶段锚点对应到新阶段数组的下标；
 * 旧阶段内的经验进度按比例线性映射，保证“不降级、不丢阶段身份”。
 * 宠物旧“成年”映射到新曲线的“成年”（index 3），后续成熟/羁绊仍可继续成长。
 */
const LEGACY_GROWTH_CURVE = {
  pet: { oldThresholds: [0, 8, 20], targetStageIndexes: [0, 1, 3] },
  plant: { oldThresholds: [0, 5, 15, 30], targetStageIndexes: [0, 1, 2, 3] }
} as const

/** 把单只旧存档宠物的累计经验映射到新曲线；无法识别种类时返回 0 */
export function migrateLegacyPetExp(species: CompanionSpecies, oldExp: number): number {
  const curve = species.kind === 'pet' ? LEGACY_GROWTH_CURVE.pet : LEGACY_GROWTH_CURVE.plant
  const exp = Math.max(0, Math.floor(oldExp) || 0)
  const newThresholds = curve.targetStageIndexes.map(
    (stageIndex) => species.stages[stageIndex]?.expRequired ?? 0
  )
  const lastIndex = curve.oldThresholds.length - 1
  if (exp >= curve.oldThresholds[lastIndex]) {
    return newThresholds[lastIndex]
  }
  for (let i = 0; i < lastIndex; i++) {
    const oldStart = curve.oldThresholds[i]
    const oldEnd = curve.oldThresholds[i + 1]
    if (exp >= oldStart && exp < oldEnd) {
      const ratio = (exp - oldStart) / (oldEnd - oldStart)
      return Math.round(newThresholds[i] + ratio * (newThresholds[i + 1] - newThresholds[i]))
    }
  }
  return 0
}

/** 批量迁移宠物经验并重算阶段下标（仅旧版本存档调用一次） */
export function migrateLegacyPetsGrowth(pets: Pet[]): Pet[] {
  return pets.map((pet) => {
    const species = getSpecies(pet.speciesId)
    if (!species) return pet
    const exp = migrateLegacyPetExp(species, pet.exp)
    return { ...pet, exp, stageIndex: stageIndexOf(species, exp) }
  })
}
