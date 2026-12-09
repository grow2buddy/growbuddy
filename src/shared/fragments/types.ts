import type { TermMode } from '../theme/terms'

export type FragmentRarity = 'common' | 'uncommon' | 'rare' | 'epic'

/** 保障期：必得未拥有；稀有期：按概率命中，未命中给通用碎片 */
export type FragmentStage = 'guarantee' | 'rare'

export interface FragmentDef {
  id: string
  themeId: string
  index: number
  name: string
  desc: string
  rarity: FragmentRarity
  stage: FragmentStage
  /** 绑定到哪类成长行为，仅用于展示文案 */
  bind: string
}

export interface FragmentState {
  childId: string
  /** themeId -> 已拥有的 fragmentId */
  owned: Record<string, string[]>
  /** 能量结算日（YYYY-MM-DD），跨日自动清零 */
  energyDate: string
  energyEarned: number
  energySpent: number
  /** themeId -> 连续未命中次数 */
  pity: Record<string, number>
  /** 通用碎片余额 */
  generic: number
  /** 当前装备的主题 */
  themeId: string
  trialThemeId?: string
  trialUntil?: number
  trialCooldownUntil?: number
  /**
   * 家长 5 分钟试穿：验证 PIN 后可临时看整套主题，不消耗碎片、不占 24 小时试穿冷却。
   * 优先级高于孩子自己的试穿与装备，到期自动作废。
   */
  parentPreviewThemeId?: string
  parentPreviewUntil?: number
  /** 孩子端术语模式 */
  termMode?: TermMode
}

export type DrawResult =
  | { kind: 'fragment'; fragmentId: string; index: number; pity: number }
  | { kind: 'generic'; amount: number; pity: number }
  | { kind: 'blocked'; reason: 'no-energy' | 'unknown-theme' }

export interface DrawContext {
  state: FragmentState
  themeId: string
  defs: FragmentDef[]
  today: string
  rng: () => number
}