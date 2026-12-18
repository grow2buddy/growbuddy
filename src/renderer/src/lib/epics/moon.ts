import type { EpicStageRecord } from '@shared/epic'
import { MOON_GRID, MOON_PEOPLE, normalizeSlotKey, slotStageId, type MoonPerson } from '@shared/moon'

/** 《同一轮月亮下》的纯逻辑：计分、解锁、检索。UI 只负责画。 */

export const MOON_PACK_ID = 'moon'

/** 一格最多可拿的时间粮 */
export const GRAINS_MAX = 3

export interface GuessStep {
  /** 已经揭示了几行谜面（1–3） */
  revealed: number
  /** 已经用掉了几档提示（0–3） */
  hints: number
  /** 猜错了几次 */
  wrongs: number
}

/**
 * 一个人的时间粮：
 * 一次就对、且只听第一行、没要提示 = 3；
 * 靠提示或听满三行 = 2；
 * 猜错过再对 = 1。
 */
export function grainsFor(step: GuessStep): number {
  if (step.wrongs > 0) return 1
  if (step.hints > 0 || step.revealed >= 3) return 2
  return GRAINS_MAX
}

/** 连对四个人且一次没猜错、没要提示，才给金粮 */
export function isGoldRun(grains: number[]): boolean {
  return grains.length >= 4 && grains.every((value) => value === GRAINS_MAX)
}

export interface GuessRunSummary {
  total: number
  gold: boolean
  byTier: { 认得: number; 听过: number; 陌生: number }
  hintsUsed: number
  wrongs: number
}

export function summarizeRun(
  people: MoonPerson[],
  grains: number[],
  hintsUsed: number,
  wrongs: number
): GuessRunSummary {
  const byTier = { 认得: 0, 听过: 0, 陌生: 0 }
  for (const person of people) {
    if (person.tier in byTier) byTier[person.tier as keyof typeof byTier] += 1
  }
  return { total: grains.reduce((sum, value) => sum + value, 0), gold: isGoldRun(grains), byTier, hintsUsed, wrongs }
}

/** 真假三选一 */
export const TRUTH_OPTIONS = ['传说', '存疑', '确有其事'] as const

/** 小年形态 → 收集品 id（X-01 → moon_x01） */
export function xiaonianId(id: string): string {
  return `moon_${id.toLowerCase().replace('-', '')}`
}

export function isTruthRight(pick: string, answer?: string): boolean {
  if (!answer) return true
  return pick === answer
}

export function peopleByIds(ids: string[]): MoonPerson[] {
  return ids
    .map((id) => MOON_PEOPLE.find((person) => person.id === id))
    .filter((person): person is MoonPerson => Boolean(person))
}

/** 一格四人（按格号，如「卷一·A」） */
export function peopleOfCode(code: string): MoonPerson[] {
  const slot = MOON_GRID.find((item) => normalizeSlotKey(item.code) === normalizeSlotKey(code))
  if (!slot) return []
  return slot.four
    .map((name) => MOON_PEOPLE.find((person) => person.name === name))
    .filter((person): person is MoonPerson => Boolean(person))
}

/**
 * 已开过卡的人：只要这一格的关卡有记录（玩过就算），这一格的四个人就算认过。
 * 认人图鉴用「玩过」解锁，不用等家人点亮，避免孩子猜完却翻不开卡。
 */
export function revealedPersonIds(
  records: EpicStageRecord[],
  epicId = MOON_PACK_ID,
  childId?: string
): Set<string> {
  const stageIds = new Set(
    records
      .filter((record) => record.epicId === epicId && (!childId || record.childId === childId))
      .map((record) => record.stageId)
  )
  const ids = new Set<string>()
  for (const slot of MOON_GRID) {
    if (!stageIds.has(slotStageId(slot.code))) continue
    for (const person of peopleOfCode(slot.code)) ids.add(person.id)
  }
  return ids
}

/** 认了几个人 / 一共多少 */
export function revealedCount(ids: Set<string>): { done: number; total: number } {
  return { done: MOON_PEOPLE.filter((person) => ids.has(person.id)).length, total: MOON_PEOPLE.length }
}

export interface PersonFilter {
  tier?: string
  civ?: string
  book?: string
  keyword?: string
}

/** 图鉴筛选：认知档、文明、册、关键词（姓名 / 一句身份 / 文明） */
export function filterPeople(people: MoonPerson[], filter: PersonFilter): MoonPerson[] {
  const keyword = filter.keyword?.trim()
  return people.filter((person) => {
    if (filter.tier && person.tier !== filter.tier) return false
    if (filter.civ && person.civ !== filter.civ) return false
    if (filter.book && `第${person.volume}册` !== filter.book) return false
    if (!keyword) return true
    return [person.name, person.blurb, person.civ, person.life, person.voice].some((field) =>
      field?.includes(keyword)
    )
  })
}

/** 通用的关键词检索：把每条记录拍平成可搜索文本 */
export function searchRows<T>(rows: T[], keyword: string, pick: (row: T) => (string | undefined)[]): T[] {
  const text = keyword.trim()
  if (!text) return rows
  return rows.filter((row) => pick(row).some((field) => field?.includes(text)))
}

/** 一格里四个人的候选顺序：固定种子洗牌，同一关每次顺序一致，重玩不变 */
export function candidateOrder<T>(items: T[], seed = 7): T[] {
  const result = [...items]
  let state = seed
  for (let index = result.length - 1; index > 0; index -= 1) {
    state = (state * 9301 + 49297) % 233280
    const target = Math.floor((state / 233280) * (index + 1))
    ;[result[index], result[target]] = [result[target], result[index]]
  }
  return result
}
