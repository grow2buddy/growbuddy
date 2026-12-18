/**
 * 手机 / 平板发起的养成操作：三端共用同一套校验与结算规则。
 *
 * - 手机端入队前先用 `petAdoptBlockReason` / `petCareBlockReason` 预检，避免白等一次同步；
 * - 电脑端收到 `pet.adopt` / `pet.care` 后用这里的函数做最终裁决：
 *   孩子、物种、勋章余额、每日照顾次数全部以电脑端数据为准，客户端传来的名称 / 价格一律不信；
 * - 手机本地缓存重放未提交操作时也走同一份规则，保证离线期间看到的状态与电脑端一致。
 *
 * 幂等：
 * - 领养靠手机生成的 `pet.id` 与 `redemption.id` 去重；
 * - 照顾靠 `pet.careOpIds` 记录最近已应用的 op id（有界集合），
 *   网络重试与乱序重放（A→B→A）都不会重复加次数 / 经验 / 心情。
 */
import type {
  BadgeAward,
  CareAction,
  MedalAdjustment,
  Pet,
  Redemption
} from '../types'
import { medalBalanceOf } from '../habits'
import { INITIAL_MOOD, getSpecies, stageIndexOf } from '../pets/catalog'
import { applyCare, canCareToday, settlePetMood } from '../pets/growth'

/**
 * 每只养成物保留的已应用照顾 op id 数量。
 *
 * 16 条约覆盖 5 天以上的照顾操作（每日上限 3 次），足以覆盖响应丢失后的整批重放。
 * 边界（产品已接受）：同一只养成物在 16 个不同 op 之后又重放最早那条时，
 * 它已被淘汰出集合，会被当作新 op 再结算一次；由于每日最多 3 次，重复只会
 * 提前耗尽当天次数，不会无限增长，且该场景需要跨越 5 天以上的乱序重放才会出现。
 */
export const CARE_OP_HISTORY = 16

/** 养成校验只依赖这些字段，桌面端 AppData 与手机端同步分区都能直接传进来 */
export interface PetOpContext {
  children: readonly { id: string }[]
  pets: readonly Pet[]
  redemptions: readonly Redemption[]
  awards: readonly BadgeAward[]
  medalAdjustments: readonly MedalAdjustment[]
}

export interface PetOpOptions {
  /** 本地日期 YYYY-MM-DD，用于跨天重置照顾次数 */
  today: string
  /** 落库时间（ISO） */
  nowISO: string
  /** 照顾操作的幂等键（手机端的 op.id） */
  opId?: string
}

export interface PetAdoptPayload {
  petId: string
  redemptionId: string
  childId: string
  speciesId: string
}

export interface PetCarePayload {
  petId: string
  action: CareAction
}

const CARE_ACTIONS: CareAction[] = ['feed', 'water', 'play']

export function isCareAction(value: unknown): value is CareAction {
  return typeof value === 'string' && CARE_ACTIONS.includes(value as CareAction)
}

/** 返回不能领养的原因；null 表示可以领养 */
export function petAdoptBlockReason(
  ctx: PetOpContext,
  childId: string,
  speciesId: string
): string | null {
  if (!childId || !ctx.children.some((child) => child.id === childId)) {
    return '找不到对应的孩子'
  }
  const species = getSpecies(speciesId)
  if (!species) return '这个养成物不存在啦'
  const balance = medalBalanceOf(ctx.awards, ctx.medalAdjustments, ctx.redemptions, childId)
  if (species.cost > balance) {
    return `勋章不够啦，还差 ${species.cost - balance} 枚`
  }
  return null
}

export type PetAdoptResult =
  | { ok: true; duplicate: true }
  | { ok: true; duplicate: false; pet: Pet; redemption: Redemption }
  | { ok: false; error: string }

/** 应用一条手机推送的领养（幂等：pet.id / redemption.id 任一已存在即视为重复） */
export function applyPetAdoptOp(
  ctx: PetOpContext,
  payload: unknown,
  options: PetOpOptions
): PetAdoptResult {
  const input = payload as Partial<PetAdoptPayload> | null
  if (!input || typeof input.petId !== 'string' || !input.petId) {
    return { ok: false, error: '领养记录缺少编号' }
  }
  if (typeof input.redemptionId !== 'string' || !input.redemptionId) {
    return { ok: false, error: '领养记录缺少兑换编号' }
  }
  const childId = typeof input.childId === 'string' ? input.childId : ''
  const speciesId = typeof input.speciesId === 'string' ? input.speciesId : ''
  if (ctx.pets.some((pet) => pet.id === input.petId)) return { ok: true, duplicate: true }
  if (ctx.redemptions.some((record) => record.id === input.redemptionId)) {
    return { ok: true, duplicate: true }
  }

  const blocked = petAdoptBlockReason(ctx, childId, speciesId)
  if (blocked) return { ok: false, error: blocked }

  const species = getSpecies(speciesId)!
  const pet: Pet = {
    id: input.petId,
    childId,
    speciesId: species.id,
    name: species.name,
    stageIndex: 0,
    exp: 0,
    mood: INITIAL_MOOD,
    careToday: 0,
    createdAt: options.nowISO,
    redemptionId: input.redemptionId,
    celebratedStage: 0
  }
  const redemption: Redemption = {
    id: input.redemptionId,
    childId,
    reward: `领养${species.name}`,
    cost: species.cost,
    date: options.today,
    at: options.nowISO,
    type: 'companion',
    speciesId: species.id,
    used: true,
    usedAt: options.nowISO
  }
  return { ok: true, duplicate: false, pet, redemption }
}

/** 返回不能照顾的原因；null 表示还能照顾 */
export function petCareBlockReason(
  ctx: { pets: readonly Pet[] },
  petId: string,
  today: string
): string | null {
  const pet = ctx.pets.find((item) => item.id === petId)
  if (!pet) return '这只养成物已经不在啦'
  if (!canCareToday(settlePetMood(pet, today), today)) return '今天还能照顾 0 次'
  return null
}

export type PetCareResult =
  | { ok: true; duplicate: true }
  | {
      ok: true
      duplicate: false
      pet: Pet
      leveledUp: boolean
      /** 达到当日上限时为 false：操作已被接受，但不再增加次数 / 经验 / 心情 */
      cared: boolean
    }
  | { ok: false; error: string }

/** 应用一条手机推送的照顾（幂等：同一 op id 只结算一次） */
export function applyPetCareOp(
  ctx: { pets: readonly Pet[] },
  payload: unknown,
  options: PetOpOptions
): PetCareResult {
  const input = payload as Partial<PetCarePayload> | null
  if (!input || typeof input.petId !== 'string' || !input.petId) {
    return { ok: false, error: '照顾记录缺少养成物编号' }
  }
  if (!isCareAction(input.action)) return { ok: false, error: '照顾动作不正确' }
  const opId = options.opId?.trim()
  if (!opId) return { ok: false, error: '照顾记录缺少操作编号' }

  const pet = ctx.pets.find((item) => item.id === input.petId)
  if (!pet) return { ok: false, error: '这只养成物已经不在啦' }
  const applied = Array.isArray(pet.careOpIds) ? pet.careOpIds : []
  // 兼容只有 lastCareOpId 的旧数据；集合里命中说明这条 op 之前已经结算过
  if (pet.lastCareOpId === opId || applied.includes(opId)) return { ok: true, duplicate: true }
  const careOpIds = [...applied, opId].slice(-CARE_OP_HISTORY)

  const settled = settlePetMood(pet, options.today)
  if (!canCareToday(settled, options.today)) {
    // 已到今日上限：接受操作并记下 op id，避免手机端反复重试；不再增加任何数值
    return {
      ok: true,
      duplicate: false,
      pet: { ...settled, lastCareOpId: opId, careOpIds },
      leveledUp: false,
      cared: false
    }
  }
  const { pet: next, leveledUp } = applyCare(settled, input.action, options.today)
  return {
    ok: true,
    duplicate: false,
    pet: { ...next, lastCareOpId: opId, careOpIds },
    leveledUp,
    cared: true
  }
}

export type PetEvolveStageResult =
  | { ok: true; stageIndex: number }
  | { ok: false; error: string }

/**
 * 解析手机推送的 `pet.evolve` 阶段：以当前经验可达的阶段为上限夹紧。
 *
 * - 非整数 / 负数 / 缺字段等非法值直接拒绝，不做“截断成 0 或最大”的兜底；
 * - 超出当前经验可达阶段时夹紧到可达阶段（与离线重放 `merge.ts` 同一份逻辑），
 *   防止旧客户端或数据回档把 `pet_dex.maxStage` 永久抬高。
 */
export function resolvePetEvolveStage(pet: Pet, requested: unknown): PetEvolveStageResult {
  if (
    typeof requested !== 'number' ||
    !Number.isFinite(requested) ||
    !Number.isInteger(requested) ||
    requested < 0
  ) {
    return { ok: false, error: '进化阶段不正确' }
  }
  const species = getSpecies(pet.speciesId)
  if (!species) return { ok: false, error: '这个养成物不存在啦' }
  const reachable = stageIndexOf(species, pet.exp)
  return { ok: true, stageIndex: Math.min(requested, reachable) }
}

