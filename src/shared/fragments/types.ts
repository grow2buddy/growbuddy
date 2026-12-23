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
  /** @deprecated 旧抽卡能量，v32 迁移后清零；仅兼容旧存档读取，业务路径不再写入 */
  energyDate: string
  /** @deprecated 旧抽卡能量，v32 迁移后清零；仅兼容旧存档读取 */
  energyEarned: number
  /** @deprecated 旧抽卡能量，v32 迁移后清零；仅兼容旧存档读取 */
  energySpent: number
  /** @deprecated 旧抽卡保底次数，v32 迁移后清零；仅兼容旧存档读取 */
  pity: Record<string, number>
  /** @deprecated 旧通用碎片余额，v32 迁移后清零；仅兼容旧存档读取 */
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