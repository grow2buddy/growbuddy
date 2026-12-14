import type { CareAction, CompanionSpecies } from '@shared/types'

/** 每次打卡给养成物的经验 */
export const EXP_PER_CHECKIN = 1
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
 * 养成物种类 catalog（代码常量，不入库）。
 * 种类的增删改在此维护；模型资源放在 src/renderer/public/pets/ 下。
 * 植物模型为 Grab3D CC0 作物成长阶段模型（单文件含 stage1..stage4 子对象）；
 * 宠物模型为 Quaternius CC0 低多边形动物（单模型，成长阶段靠缩放 + 解锁动画表现）。
 */
export const COMPANION_SPECIES: CompanionSpecies[] = [
  // ---------- 植物 ----------
  {
    id: 'cabbage',
    name: '卷心菜',
    kind: 'plant',
    cost: 3,
    stages: [
      { name: '幼苗', expRequired: 0, model: '/pets/plants/cabbage/cabbage-crop-stages.glb', meshNames: ['cabbage-crop-stages_stage1'], emoji: '🥬' },
      { name: '莲座期', expRequired: 5, model: '/pets/plants/cabbage/cabbage-crop-stages.glb', meshNames: ['cabbage-crop-stages_stage2'], emoji: '🥬' },
      { name: '结球期', expRequired: 15, model: '/pets/plants/cabbage/cabbage-crop-stages.glb', meshNames: ['cabbage-crop-stages_stage3'], emoji: '🥬' },
      { name: '成熟', expRequired: 30, model: '/pets/plants/cabbage/cabbage-crop-stages.glb', meshNames: ['cabbage-crop-stages_stage4'], emoji: '🥬' }
    ]
  },
  {
    id: 'carrot',
    name: '胡萝卜',
    kind: 'plant',
    cost: 3,
    stages: [
      { name: '幼苗', expRequired: 0, model: '/pets/plants/carrot/carrot-crop-stages.glb', meshNames: ['carrot-crop-stages_stage1'], emoji: '🥕' },
      { name: '发根期', expRequired: 5, model: '/pets/plants/carrot/carrot-crop-stages.glb', meshNames: ['carrot-crop-stages_stage2'], emoji: '🥕' },
      { name: '膨大期', expRequired: 15, model: '/pets/plants/carrot/carrot-crop-stages.glb', meshNames: ['carrot-crop-stages_stage3'], emoji: '🥕' },
      { name: '成熟', expRequired: 30, model: '/pets/plants/carrot/carrot-crop-stages.glb', meshNames: ['carrot-crop-stages_stage4'], emoji: '🥕' }
    ]
  },
  {
    id: 'wheat',
    name: '小麦',
    kind: 'plant',
    cost: 3,
    stages: [
      { name: '幼苗', expRequired: 0, model: '/pets/plants/wheat/wheat-crop-stages.glb', meshNames: ['wheat-crop-stages_stage1'], emoji: '🌾' },
      { name: '分蘖期', expRequired: 5, model: '/pets/plants/wheat/wheat-crop-stages.glb', meshNames: ['wheat-crop-stages_stage2'], emoji: '🌾' },
      { name: '抽穗期', expRequired: 15, model: '/pets/plants/wheat/wheat-crop-stages.glb', meshNames: ['wheat-crop-stages_stage3'], emoji: '🌾' },
      { name: '成熟', expRequired: 30, model: '/pets/plants/wheat/wheat-crop-stages.glb', meshNames: ['wheat-crop-stages_stage4'], emoji: '🌾' }
    ]
  },
  // ---------- 宠物 ----------
  {
    id: 'cat',
    name: '小猫',
    kind: 'pet',
    cost: 5,
    stages: [
      { name: '幼年', expRequired: 0, model: '/pets/pets/cat/animal-cat.glb', emoji: '🐱', animation: 'idle', scale: 0.6, idleAnimations: ['idle', 'headbutt', 'jump_start', 'jump_loop', 'idle_eating'], careAnimations: { feed: 'idle_eating', water: 'jump_start', play: 'headbutt' } },
      { name: '少年', expRequired: 8, model: '/pets/pets/cat/animal-cat.glb', emoji: '🐱', animation: 'walk', scale: 0.8, idleAnimations: ['idle', 'walk', 'run', 'jump_loop', 'headbutt', 'jump_start'], careAnimations: { feed: 'idle_eating', water: 'jump_start', play: 'headbutt' } },
      { name: '成年', expRequired: 20, model: '/pets/pets/cat/animal-cat.glb', emoji: '🐱', animation: 'dance', scale: 1.0, idleAnimations: ['idle', 'run', 'walk', 'jump_loop', 'headbutt'], careAnimations: { feed: 'idle_eating', water: 'jump_start', play: 'headbutt' } }
    ]
  },
  {
    id: 'dog',
    name: '小狗',
    kind: 'pet',
    cost: 5,
    stages: [
      { name: '幼年', expRequired: 0, model: '/pets/pets/dog/animal-dog.glb', emoji: '🐶', animation: 'idle', scale: 0.6, idleAnimations: ['idle', 'idle_2', 'idle_2_headlow', 'jump_toidle', 'idle_hitreact_left', 'idle_hitreact_right'], careAnimations: { feed: 'eating', water: 'jump_toidle', play: 'idle_hitreact_left' } },
      { name: '少年', expRequired: 8, model: '/pets/pets/dog/animal-dog.glb', emoji: '🐶', animation: 'walk', scale: 0.8, idleAnimations: ['idle', 'walk', 'gallop', 'idle_2', 'jump_toidle', 'idle_hitreact_left'], careAnimations: { feed: 'eating', water: 'jump_toidle', play: 'idle_hitreact_left' } },
      { name: '成年', expRequired: 20, model: '/pets/pets/dog/animal-dog.glb', emoji: '🐶', animation: 'dance', scale: 1.0, idleAnimations: ['idle', 'walk', 'gallop', 'gallop_jump', 'idle_2', 'jump_toidle'], careAnimations: { feed: 'eating', water: 'gallop_jump', play: 'idle_hitreact_left' } }
    ]
  },
  {
    id: 'bunny',
    name: '兔子',
    kind: 'pet',
    cost: 5,
    stages: [
      { name: '幼年', expRequired: 0, model: '/pets/pets/bunny/animal-bunny.glb', emoji: '🐰', animation: 'idle', scale: 0.6, discardMeshNames: ['Carrot'], idleAnimations: ['idle', 'wave', 'jump', 'jump_idle', 'duck'], careAnimations: { feed: 'jump', water: 'wave', play: 'wave' } },
      { name: '少年', expRequired: 8, model: '/pets/pets/bunny/animal-bunny.glb', emoji: '🐰', animation: 'walk', scale: 0.8, discardMeshNames: ['Carrot'], idleAnimations: ['idle', 'walk', 'run', 'wave', 'jump', 'jump_idle'], careAnimations: { feed: 'jump', water: 'wave', play: 'wave' } },
      { name: '成年', expRequired: 20, model: '/pets/pets/bunny/animal-bunny.glb', emoji: '🐰', animation: 'dance', scale: 1.0, discardMeshNames: ['Carrot'], idleAnimations: ['idle', 'run', 'walk', 'wave', 'jump', 'yes'], careAnimations: { feed: 'jump', water: 'wave', play: 'wave' } }
    ]
  },
  {
    id: 'fox',
    name: '小狐狸',
    kind: 'pet',
    cost: 5,
    stages: [
      { name: '幼年', expRequired: 0, model: '/pets/pets/fox/animal-fox.glb', emoji: '🦊', animation: 'idle', scale: 0.6, idleAnimations: ['idle', 'idle_2', 'idle_2_headlow', 'jump_toidle', 'idle_hitreact_left', 'idle_hitreact_right'], careAnimations: { feed: 'eating', water: 'jump_toidle', play: 'idle_hitreact_left' }, boneScales: { Head: [1.45, 1.45, 1.45], 'Ear1.L': [1.3, 1.3, 1.3], 'Ear1.R': [1.3, 1.3, 1.3] }, materialTints: { Main: [0.93, 0.68, 0.46], Main_Light: [0.8, 0.76, 0.68] } },
      { name: '少年', expRequired: 8, model: '/pets/pets/fox/animal-fox.glb', emoji: '🦊', animation: 'walk', scale: 0.8, idleAnimations: ['idle', 'walk', 'gallop', 'idle_2', 'jump_toidle', 'idle_hitreact_left'], careAnimations: { feed: 'eating', water: 'jump_toidle', play: 'idle_hitreact_left' }, boneScales: { Head: [1.12, 1.12, 1.12] }, materialTints: { Main: [0.72, 0.4, 0.18], Main_Light: [0.55, 0.52, 0.46] } },
      { name: '成年', expRequired: 20, model: '/pets/pets/fox/animal-fox.glb', emoji: '🦊', animation: 'dance', scale: 1.0, idleAnimations: ['idle', 'walk', 'gallop', 'gallop_jump', 'idle_2', 'jump_toidle'], careAnimations: { feed: 'eating', water: 'gallop_jump', play: 'idle_hitreact_left' }, boneScales: { Tail1: [1.25, 1.25, 1.25] }, materialTints: { Main: [0.5, 0.16, 0.035], Main_Light: [0.3, 0.31, 0.27] } }
    ]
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
