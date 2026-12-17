import type { CompanionSpecies } from '@shared/types'
import { petSpriteFile } from './sprites'

/**
 * 调皮术法：随机切换“已解锁形态”的外观。
 *
 * 只影响展示，不写回 exp / stageIndex / 图鉴；按立绘去重，
 * 避免复用同一张关键形态的相邻阶段被抽中却看不出变化。
 */
export interface TrickForm {
  /** 该立绘对应的最低阶段下标，用于传给 PetArt2D 的 stageOverride */
  stageIndex: number
  spriteUrl: string
  /** 共享同一立绘的阶段名，如“幼年·少年” */
  label: string
}

/** 当前已解锁形态（去重后），按成长顺序排列 */
export function unlockedTrickForms(species: CompanionSpecies, maxStage: number): TrickForm[] {
  const last = Math.min(Math.max(0, Math.floor(maxStage)), species.stages.length - 1)
  const groups = new Map<string, number[]>()

  for (let i = 0; i <= last; i += 1) {
    const spriteUrl = petSpriteFile(species.id, i)
    if (!spriteUrl) continue
    const group = groups.get(spriteUrl)
    if (group) group.push(i)
    else groups.set(spriteUrl, [i])
  }

  return Array.from(groups, ([spriteUrl, indexes]) => ({
    stageIndex: indexes[0],
    spriteUrl,
    label: indexes.map((index) => species.stages[index]?.name ?? '').filter(Boolean).join('·')
  }))
}

/**
 * 随机挑一个“和当前立绘不同”的已解锁形态。
 *
 * 必须按立绘 URL 判断，而不是阶段下标：宠物相邻阶段共用同一张图，
 * 若当前是「成年」（第 3 阶）而候选是「青年·成年」组（第 2 阶），
 * 下标不同但画面完全一样，孩子会觉得术法失灵。
 */
export function pickTrickForm(
  forms: TrickForm[],
  currentSpriteUrl: string,
  rng: () => number = Math.random
): TrickForm | null {
  if (forms.length === 0) return null

  const candidates = forms.filter((form) => form.spriteUrl !== currentSpriteUrl)
  const pool = candidates.length > 0 ? candidates : forms
  const index = Math.min(pool.length - 1, Math.max(0, Math.floor(rng() * pool.length)))
  return pool[index]
}
