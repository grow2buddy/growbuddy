import type { CareAction, CompanionSpecies } from '@shared/types'

/**
 * 每次打卡给养成物的经验。
 * 注意：打卡经验另受 DAILY_CHECKIN_EXP_CAP 的每日次数上限约束。
 */
export const EXP_PER_CHECKIN = 1
/**
 * 每天通过“打卡”获得养成经验的次数上限（按打卡归属日期统计，补卡计入对应日期）。
 * 超出上限的打卡不再增加宠物经验；照顾经验与次数另算。
 * 设计目标：普通孩子每天约 3~5 次打卡 + 1~3 次照顾，日均约 5~7 点，
 * 宠物约一学期（90 天上下）到达最终形态；打卡项多的孩子也不会在一两周内喂满。
 */
export const DAILY_CHECKIN_EXP_CAP = 6
/** 每只养成物每天可照顾的次数上限 */
export const DAILY_CARE_LIMIT = 3
/** 每次照顾增加的心情 */
export const CARE_MOOD_GAIN = 15
/** 每次照顾增加的经验 */
export const CARE_EXP_GAIN = 1
/** 跨天未照顾时心情自然回落（轻量：每次进入只扣一次） */
export const MOOD_DECAY_PER_DAY = 10
/** 心情上限 */
export const MAX_MOOD = 100
/** 领养初始心情 */
export const INITIAL_MOOD = 80

/** 照顾动作定义 */
export const CARE_ACTIONS: { action: CareAction; label: string; emoji: string }[] = [
  { action: 'feed', label: '喂食', emoji: '🍖' },
  { action: 'water', label: '浇水', emoji: '💧' },
  { action: 'play', label: '玩耍', emoji: '🎾' }
]

/**
 * 同一动作在不同物种上的说法与图标：
 * 宠物是“喝水”，植物是“浇水”“施肥”。
 * 其余动作沿用 CARE_ACTIONS 里的通用叫法。
 */
export function careActionCopy(
  action: CareAction,
  kind: CompanionSpecies['kind']
): { label: string; emoji: string } {
  if (kind === 'plant') {
    if (action === 'feed') return { label: '施肥', emoji: '🌱' }
    if (action === 'water') return { label: '浇水', emoji: '💧' }
  } else if (action === 'water') {
    return { label: '喝水', emoji: '💧' }
  }
  const base = CARE_ACTIONS.find((item) => item.action === action)
  return { label: base?.label ?? '', emoji: base?.emoji ?? '' }
}

/** 只取文案的快捷方式，便于 toast、aria-label 等场景 */
export function careActionLabel(action: CareAction, kind: CompanionSpecies['kind']): string {
  return careActionCopy(action, kind).label
}

/* ------------------------------------------------------------------ */
/* 成长曲线                                                            */
/* ------------------------------------------------------------------ */

/**
 * 宠物 6 个形态的进入阈值（累计经验）。
 * 按日均约 6.5 点估算，约在第 0 / 7 / 20 / 38 / 62 / 92 天进化；
 * 实际随每天打卡与照顾活跃度浮动（约 70~120 天到达最终形态）。
 * 前期进化快（及时正反馈），后期间隔逐渐拉长（长期陪伴）。
 */
const PET_EXP_REQUIRED = [0, 45, 130, 250, 400, 600]
const PET_STAGE_NAMES = ['幼年', '少年', '青年', '成年', '成熟', '羁绊']

/** 植物生命周期比宠物短（作物成熟更快），约 40 天到达成熟 */
const PLANT_EXP_REQUIRED = [0, 40, 120, 260]

function buildPetStages(emoji: string): CompanionSpecies['stages'] {
  return PET_STAGE_NAMES.map((name, index) => ({
    name,
    expRequired: PET_EXP_REQUIRED[index],
    emoji
  }))
}

function buildPlantStages(names: string[], emoji: string): CompanionSpecies['stages'] {
  return names.map((name, index) => ({
    name,
    expRequired: PLANT_EXP_REQUIRED[index],
    emoji
  }))
}

/**
 * 养成物种类 catalog（代码常量，不入库）。
 * 当前视觉由 public/pets2d/{species}-{stage}.webp 位图提供；
 * 阶段名称和经验阈值仍由这里统一维护。
 */
export const COMPANION_SPECIES: CompanionSpecies[] = [
  {
    id: 'cabbage',
    name: '卷心菜',
    kind: 'plant',
    cost: 3,
    stages: buildPlantStages(['幼苗', '莲座期', '结球期', '成熟'], '🥬')
  },
  {
    id: 'carrot',
    name: '胡萝卜',
    kind: 'plant',
    cost: 3,
    stages: buildPlantStages(['幼苗', '发根期', '膨大期', '成熟'], '🥕')
  },
  {
    id: 'wheat',
    name: '小麦',
    kind: 'plant',
    cost: 3,
    stages: buildPlantStages(['幼苗', '分蘖期', '抽穗期', '成熟'], '🌾')
  },
  {
    id: 'cat',
    name: '小猫',
    kind: 'pet',
    cost: 5,
    stages: buildPetStages('🐱')
  },
  {
    id: 'dog',
    name: '小狗',
    kind: 'pet',
    cost: 5,
    stages: buildPetStages('🐶')
  },
  {
    id: 'bunny',
    name: '兔子',
    kind: 'pet',
    cost: 5,
    stages: buildPetStages('🐰')
  },
  {
    id: 'fox',
    name: '小狐狸',
    kind: 'pet',
    cost: 5,
    stages: buildPetStages('🦊')
  }
]

export function getSpecies(id: string): CompanionSpecies | undefined {
  return COMPANION_SPECIES.find((s) => s.id === id)
}

/** 当前累计经验对应的阶段下标（不超过最后一阶） */
export function stageIndexOf(species: CompanionSpecies, exp: number): number {
  let index = 0
  for (let i = 0; i < species.stages.length; i++) {
    if (exp >= species.stages[i].expRequired) index = i
    else break
  }
  return index
}

export function isMaxStage(species: CompanionSpecies, stageIndex: number): boolean {
  return stageIndex >= species.stages.length - 1
}

/** 当前阶段到下一阶段所需经验（满级返回 0） */
export function expToNextStage(species: CompanionSpecies, exp: number): { current: number; needed: number } {
  const idx = stageIndexOf(species, exp)
  if (isMaxStage(species, idx)) {
    const max = species.stages[idx].expRequired
    return { current: exp - max, needed: 0 }
  }
  const cur = species.stages[idx].expRequired
  const next = species.stages[idx + 1].expRequired
  return { current: exp - cur, needed: next - cur }
}
