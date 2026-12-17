import type { DrawContext, DrawResult, FragmentDef, FragmentState } from './types'
import { fragmentsOf } from './catalog'

export const OPEN_COST = 5
export const DAILY_ENERGY_CAP = 5
export const GENERIC_REDEEM_COST = 10
/** 前 6 张走保障期，必得不重复 */
export const GUARANTEE_COUNT = 6
export const TRIAL_UNLOCK_AT = 6
export const TRIAL_MS = 24 * 60 * 60 * 1000
export const TRIAL_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000
/** 家长验证 PIN 后可试看 5 分钟，够看完三个页面又不至于变成长期免单 */
export const PARENT_PREVIEW_MS = 5 * 60 * 1000
export const DEFAULT_RARE_RATE = 0.3
export const DEFAULT_PITY = 8
/** 集齐后每次开箱返还的通用碎片 */
export const COMPLETE_REWARD = 2

/** 本地日期键，与业务其它模块保持一致（不使用 UTC，避免零点错位） */
export function todayKey(date: Date = new Date()): string {
  const y = date.getFullYear()
  const m = `${date.getMonth() + 1}`.padStart(2, '0')
  const d = `${date.getDate()}`.padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 完成率：分母为 0 时视为 0，避免除零 */
export function completionRate(done: number, total: number): number {
  if (!Number.isFinite(done) || !Number.isFinite(total) || total <= 0) return 0
  return Math.max(0, Math.min(1, done / total))
}

/**
 * 当日能量：按完成率结算，不按打卡条数。
 * 这样孩子无法靠"只完成最容易的一项"刷能量。
 * 档位：≥60% 满 5，≥40% 得 3，≥20% 得 1，其余 0。
 */
export function dailyEnergy(rate: number): number {
  if (rate >= 0.6) return 5
  if (rate >= 0.4) return 3
  if (rate >= 0.2) return 1
  return 0
}

export function createFragmentState(childId: string, today: string): FragmentState {
  return {
    childId,
    owned: {},
    energyDate: today,
    energyEarned: 0,
    energySpent: 0,
    pity: {},
    generic: 0,
    themeId: 'default'
  }
}

/** 跨日清零：只清能量，不动碎片与保底 */
export function rollDay(state: FragmentState, today: string): FragmentState {
  if (state.energyDate === today) return state
  return { ...state, energyDate: today, energyEarned: 0, energySpent: 0 }
}

/** 上一个本地日期键，处理跨月与跨年 */
export function previousDayKey(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return todayKey(new Date(y, m - 1, d - 1))
}

/** 结算所需的最小打卡字段；补签（repair）只修连续天数，不算真实打卡 */
export interface DailyCheckinRef {
  childId: string
  activityId: string
  date: string
  repair?: boolean
}

/**
 * 按「昨天」的真实打卡结算今天的能量（矿能 / 阳光）。
 * - 依据：结算日前一天该孩子的去重活动完成率，档位见 dailyEnergy；
 * - 补签不计入：repair=true 沿用「只修连续天数、不算真实打卡」的全库口径；
 * - 今天及更晚的打卡不计入当天，留到次日结算；
 * - 昨天无记录（含新装）→ 完成率 0、能量 0；
 * - 跨日由 rollDay 清零，同一天重复结算只取较大值，不会叠加发放。
 */
export function settleDailyEnergy(input: {
  state: FragmentState
  today: string
  checkins: readonly DailyCheckinRef[]
  activities: readonly { id: string }[]
}): FragmentState {
  const { state, today, checkins, activities } = input
  const yesterday = previousDayKey(today)
  const doneIds = new Set(
    checkins
      .filter((c) => c.childId === state.childId && c.date === yesterday && !c.repair)
      .map((c) => c.activityId)
  )
  const rate = completionRate(
    activities.filter((a) => doneIds.has(a.id)).length,
    activities.length
  )
  const earned = dailyEnergy(rate)
  const day = rollDay(state, today)
  return earned > day.energyEarned ? { ...day, energyEarned: earned } : day
}

export function ownedIds(state: FragmentState, themeId: string): string[] {
  const list = state.owned?.[themeId]
  return Array.isArray(list) ? list : []
}

export function ownedCount(state: FragmentState, themeId: string): number {
  return new Set(ownedIds(state, themeId)).size
}

export function remainingDefs(defs: FragmentDef[], owned: string[]): FragmentDef[] {
  const set = new Set(owned)
  return defs.filter((def) => !set.has(def.id))
}

export function energyLeft(state: FragmentState, today: string): number {
  const day = rollDay(state, today)
  const earned = Math.min(DAILY_ENERGY_CAP, Math.max(0, day.energyEarned))
  return Math.max(0, earned - Math.max(0, day.energySpent))
}

export function canOpen(state: FragmentState, today: string): boolean {
  return energyLeft(state, today) >= OPEN_COST
}

/** 今日是否已开过箱（用于 UI 文案） */
export function openedToday(state: FragmentState, today: string): boolean {
  const day = rollDay(state, today)
  return day.energySpent >= OPEN_COST
}

/**
 * 开箱。纯函数：不修改入参，返回新的 state 与结果。
 * 规则：
 * - 能量不足 → blocked，不扣能量
 * - 未满 6 张 → 必得一张未拥有（保障期）
 * - 6-8 张 → 30% 命中未拥有，未命中给 1 个通用碎片并累加保底
 * - 连续 8 次未命中后，第 9 次必出
 * - 已集齐 → 每次返还 2 个通用碎片
 */
export function drawFragment(ctx: DrawContext): { state: FragmentState; result: DrawResult } {
  const { themeId, defs, today, rng } = ctx
  const day = rollDay(ctx.state, today)

  if (!defs.length) return { state: day, result: { kind: 'blocked', reason: 'unknown-theme' } }
  if (energyLeft(day, today) < OPEN_COST) {
    return { state: day, result: { kind: 'blocked', reason: 'no-energy' } }
  }

  const state: FragmentState = { ...day, energySpent: day.energySpent + OPEN_COST }
  const owned = ownedIds(state, themeId)
  const remaining = remainingDefs(defs, owned)
  const pity = state.pity?.[themeId] ?? 0

  const addOwned = (def: FragmentDef): FragmentState => ({
    ...state,
    owned: { ...state.owned, [themeId]: [...owned, def.id] },
    pity: { ...state.pity, [themeId]: 0 }
  })

  // 已集齐：只返还通用碎片
  if (remaining.length === 0) {
    return {
      state: { ...state, generic: state.generic + COMPLETE_REWARD },
      result: { kind: 'generic', amount: COMPLETE_REWARD, pity: 0 }
    }
  }

  // 保障期：直接给未拥有
  if (ownedCount(state, themeId) < GUARANTEE_COUNT) {
    const pool = remaining.filter((def) => def.stage === 'guarantee')
    const candidates = pool.length ? pool : remaining
    const def = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]
    return {
      state: addOwned(def),
      result: { kind: 'fragment', fragmentId: def.id, index: def.index, pity: 0 }
    }
  }

  // 稀有期
  const rate = DEFAULT_RARE_RATE
  const pityLimit = DEFAULT_PITY
  const forced = pity >= pityLimit
  const hit = forced || rng() < rate

  if (hit) {
    const pool = remaining.filter((def) => def.stage === 'rare')
    const candidates = pool.length ? pool : remaining
    const def = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))]
    return {
      state: addOwned(def),
      result: { kind: 'fragment', fragmentId: def.id, index: def.index, pity: 0 }
    }
  }

  return {
    state: { ...state, generic: state.generic + 1, pity: { ...state.pity, [themeId]: pity + 1 } },
    result: { kind: 'generic', amount: 1, pity: pity + 1 }
  }
}

/** 通用碎片指定兑换；已拥有或余额不足返回 null */
export function redeemGeneric(
  state: FragmentState,
  def: FragmentDef,
  cost = GENERIC_REDEEM_COST
): FragmentState | null {
  const owned = ownedIds(state, def.themeId)
  if (owned.includes(def.id)) return null
  if (state.generic < cost) return null
  return {
    ...state,
    generic: state.generic - cost,
    owned: { ...state.owned, [def.themeId]: [...owned, def.id] },
    pity: { ...state.pity, [def.themeId]: 0 }
  }
}

export function isThemeComplete(state: FragmentState, themeId: string, total = 9): boolean {
  return ownedCount(state, themeId) >= total
}

export function canStartTrial(state: FragmentState, themeId: string, now: number): boolean {
  if (isThemeComplete(state, themeId)) return false
  if (ownedCount(state, themeId) < TRIAL_UNLOCK_AT) return false
  if (state.trialUntil && state.trialUntil > now) return false
  if (state.trialCooldownUntil && state.trialCooldownUntil > now) return false
  return true
}

export function startTrial(state: FragmentState, themeId: string, now: number): FragmentState | null {
  if (!canStartTrial(state, themeId, now)) return null
  return {
    ...state,
    trialThemeId: themeId,
    trialUntil: now + TRIAL_MS,
    trialCooldownUntil: now + TRIAL_MS + TRIAL_COOLDOWN_MS
  }
}

export function trialRemainingMs(state: FragmentState, now: number): number {
  if (!state.trialThemeId || !state.trialUntil) return 0
  return Math.max(0, state.trialUntil - now)
}

/** 实际生效的主题：家长试穿优先于孩子试穿，到期后回退到已装备主题 */
export function effectiveThemeId(state: FragmentState, now: number): string {
  if (state.parentPreviewThemeId && state.parentPreviewUntil && state.parentPreviewUntil > now) {
    return state.parentPreviewThemeId
  }
  if (state.trialThemeId && state.trialUntil && state.trialUntil > now) return state.trialThemeId
  const equipped = state.themeId || 'default'
  if (equipped === 'default') return 'default'
  // 装备状态也要复核：equipTheme 只是其中一道门，导入存档、恢复备份、
  // 云端回写都能直接把 themeId 写进来，不能只看字段就生效。
  const total = fragmentsOf(equipped).length || 9
  return isThemeComplete(state, equipped, total) ? equipped : 'default'
}

/** 家长试穿：验证过 PIN 才调用，不碰孩子自己的 trial 与装备字段 */
export function startParentPreview(state: FragmentState, themeId: string, now: number): FragmentState {
  return {
    ...state,
    parentPreviewThemeId: themeId,
    parentPreviewUntil: now + PARENT_PREVIEW_MS
  }
}

export function stopParentPreview(state: FragmentState): FragmentState {
  if (!state.parentPreviewThemeId && !state.parentPreviewUntil) return state
  return { ...state, parentPreviewThemeId: undefined, parentPreviewUntil: undefined }
}

export function parentPreviewRemainingMs(state: FragmentState, now: number): number {
  if (!state.parentPreviewUntil) return 0
  return Math.max(0, state.parentPreviewUntil - now)
}

/** 到期清字段，避免"上次试穿还剩 0 秒"这种脏数据一直留着 */
export function pruneParentPreview(state: FragmentState, now: number): FragmentState {
  if (!state.parentPreviewUntil || state.parentPreviewUntil > now) return state
  return stopParentPreview(state)
}

/** 清理过期试穿，只把 trial 字段置空，不动已装备主题 */
export function pruneTrial(state: FragmentState, now: number): FragmentState {
  if (!state.trialThemeId || !state.trialUntil) return state
  if (state.trialUntil > now) return state
  return { ...state, trialThemeId: undefined, trialUntil: undefined }
}

/** 老数据迁移：任何字段缺失都补默认值，保证升级后不白屏 */
export function normalizeFragmentState(raw: unknown, childId: string, today: string): FragmentState {
  const base = createFragmentState(childId, today)
  if (!raw || typeof raw !== 'object') return base
  const input = raw as Partial<FragmentState>
  const owned: Record<string, string[]> = {}
  if (input.owned && typeof input.owned === 'object') {
    for (const [themeId, ids] of Object.entries(input.owned)) {
      if (Array.isArray(ids)) owned[themeId] = ids.filter((id): id is string => typeof id === 'string')
    }
  }
  const pity: Record<string, number> = {}
  if (input.pity && typeof input.pity === 'object') {
    for (const [themeId, value] of Object.entries(input.pity)) {
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0) pity[themeId] = value
    }
  }
  return {
    childId,
    owned,
    energyDate: typeof input.energyDate === 'string' && input.energyDate ? input.energyDate : today,
    energyEarned: typeof input.energyEarned === 'number' && input.energyEarned >= 0 ? input.energyEarned : 0,
    energySpent: typeof input.energySpent === 'number' && input.energySpent >= 0 ? input.energySpent : 0,
    pity,
    generic: typeof input.generic === 'number' && input.generic >= 0 ? Math.floor(input.generic) : 0,
    themeId: typeof input.themeId === 'string' && input.themeId ? input.themeId : 'default',
    trialThemeId: typeof input.trialThemeId === 'string' ? input.trialThemeId : undefined,
    trialUntil: typeof input.trialUntil === 'number' ? input.trialUntil : undefined,
    trialCooldownUntil: typeof input.trialCooldownUntil === 'number' ? input.trialCooldownUntil : undefined,
    parentPreviewThemeId:
      typeof input.parentPreviewThemeId === 'string' ? input.parentPreviewThemeId : undefined,
    parentPreviewUntil:
      typeof input.parentPreviewUntil === 'number' ? input.parentPreviewUntil : undefined,
    termMode: input.termMode === 'plain' ? 'plain' : input.termMode === 'theme' ? 'theme' : undefined
  }
}

/** 期望开箱次数（用于调试与文档校验）：6 张保障 + 3 张稀有期带保底 */
export function expectedOpens(rate = DEFAULT_RARE_RATE, pity = DEFAULT_PITY, rareCount = 3): number {
  let expected = 0
  for (let k = 1; k <= pity; k += 1) expected += Math.pow(1 - rate, k - 1)
  return GUARANTEE_COUNT + rareCount * expected
}