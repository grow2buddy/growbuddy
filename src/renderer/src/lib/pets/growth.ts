import type { AppData, CareAction, Pet } from '@shared/types'
import {
  CARE_EXP_GAIN,
  CARE_MOOD_GAIN,
  DAILY_CARE_LIMIT,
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

/** 打卡成功：给该孩子所有未满级养成物加经验，跨越阶段阈值则自动升级 */
export function applyCheckinGrowth(
  data: AppData,
  childId: string,
  expGain: number = EXP_PER_CHECKIN
): GrowthResult {
  const pets = data.pets ?? []
  if (pets.length === 0) return { data, leveledUp: [] }
  const leveledUp: Pet[] = []
  let changed = false
  const nextPets = pets.map((pet) => {
    if (pet.childId !== childId) return pet
    const species = getSpecies(pet.speciesId)
    if (!species) return pet
    const currentStage = stageIndexOf(species, pet.exp)
    if (isMaxStage(species, currentStage)) return pet
    changed = true
    const newExp = pet.exp + expGain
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
