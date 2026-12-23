import type { FragmentDef, FragmentState } from './types'
import { fragmentsOf } from './catalog'
import { DEFAULT_THEME_ID, themeAvailabilityOf } from '../theme/registry'

/** 家长验证 PIN 后可试看 5 分钟，够看完三个页面又不至于变成长期免单 */
export const PARENT_PREVIEW_MS = 5 * 60 * 1000
/** 整套兑换一个可收集主题所需星能（方案 §6.3） */
export const THEME_WHOLE_COST = 30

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

export function createFragmentState(childId: string, today: string): FragmentState {
  return {
    childId,
    owned: {},
    energyDate: today,
    energyEarned: 0,
    energySpent: 0,
    pity: {},
    generic: 0,
    themeId: DEFAULT_THEME_ID
  }
}

export function ownedIds(state: FragmentState, themeId: string): string[] {
  const list = state.owned?.[themeId]
  return Array.isArray(list) ? list : []
}

export function ownedCount(state: FragmentState, themeId: string): number {
  return new Set(ownedIds(state, themeId)).size
}

export function isThemeComplete(state: FragmentState, themeId: string, total = 9): boolean {
  return ownedCount(state, themeId) >= total
}

/**
 * 整套解锁一个主题：把该主题全部碎片 id 写入 owned。
 * 已集齐时原样返回（幂等）；已有部分碎片保留，不折价、不补偿。
 */
export function unlockWholeTheme(
  state: FragmentState,
  themeId: string,
  defs: FragmentDef[]
): FragmentState {
  const ids = defs.map((d) => d.id)
  if (isThemeComplete(state, themeId, ids.length)) return state
  return { ...state, owned: { ...state.owned, [themeId]: ids } }
}

/** 实际生效的主题：家长试穿优先于装备，到期后回退到已装备主题 */
export function effectiveThemeId(state: FragmentState, now: number): string {
  if (state.parentPreviewThemeId && state.parentPreviewUntil && state.parentPreviewUntil > now) {
    return state.parentPreviewThemeId
  }
  if (state.trialThemeId && state.trialUntil && state.trialUntil > now) return state.trialThemeId
  const equipped = state.themeId || DEFAULT_THEME_ID
  // 免费主题恒可装备生效，不进入碎片集齐检查；收集主题仍需集齐，
  // 导入存档 / 恢复备份 / 云端回写都可能直接写 themeId，这里再复核一道。
  if (themeAvailabilityOf(equipped) === 'free') return equipped
  const total = fragmentsOf(equipped).length || 9
  return isThemeComplete(state, equipped, total) ? equipped : DEFAULT_THEME_ID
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
  return {
    childId,
    owned,
    // 旧能量 / 保底 / 通用碎片已在 v32 迁移清零；这里仅兼容旧存档读取，业务路径不再写入
    energyDate: today,
    energyEarned: 0,
    energySpent: 0,
    pity: {},
    generic: 0,
    themeId: typeof input.themeId === 'string' && input.themeId ? input.themeId : DEFAULT_THEME_ID,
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
