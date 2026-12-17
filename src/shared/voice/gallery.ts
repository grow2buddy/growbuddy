import { voiceCatalog } from './catalog'
import { voiceTextHash } from './hash'
import type { VoiceRole } from './profiles'

/**
 * 声音图鉴：孩子"听过"的台词会点亮成一张卡，可以反复回听、攒着收。
 *
 * 只依赖台词表：音频本来就在包里，收集状态只记 `role|hash` 这种弱标识，
 * 不带任何一句话的内容，也不含孩子隐私。
 */

export interface VoiceCard {
  /** `role|textHash`，持久化与去重都用它 */
  key: string
  role: VoiceRole
  text: string
}

export interface VoiceCardGroup {
  role: VoiceRole
  name: string
  emoji: string
  cards: VoiceCard[]
}

const ROLE_META: Record<VoiceRole, { name: string; emoji: string }> = {
  sprout: { name: '小芽', emoji: '🌱' },
  cat: { name: '小猫', emoji: '🐱' },
  dog: { name: '小狗', emoji: '🐶' },
  bunny: { name: '兔子', emoji: '🐰' },
  fox: { name: '小狐狸', emoji: '🦊' },
  cabbage: { name: '卷心菜', emoji: '🥬' },
  carrot: { name: '胡萝卜', emoji: '🥕' },
  wheat: { name: '小麦', emoji: '🌾' }
}

/** 图鉴卡片顺序：小芽打头，宠物次之，植物最后 */
export const VOICE_GALLERY_ORDER: VoiceRole[] = [
  'sprout',
  'cat',
  'dog',
  'bunny',
  'fox',
  'cabbage',
  'carrot',
  'wheat'
]

/** 已听标识：角色 + 归一化文本的指纹，不存原句 */
export function heardKey(role: VoiceRole, text: string): string {
  return `${role}|${voiceTextHash(text)}`
}

/**
 * 全量卡片：同一角色 + 同一句话只留一张（变体不重复收录），
 * 收不收集与当前拥有哪只养成物无关——没领养的物种照样显示成"未点亮"。
 */
export function voiceGallery(): VoiceCardGroup[] {
  const buckets = new Map<VoiceRole, Map<string, VoiceCard>>()
  for (const line of voiceCatalog()) {
    if (line.variant) continue
    const key = heardKey(line.role, line.text)
    const bucket = buckets.get(line.role) ?? new Map<string, VoiceCard>()
    if (!bucket.has(key)) bucket.set(key, { key, role: line.role, text: line.text })
    buckets.set(line.role, bucket)
  }
  return VOICE_GALLERY_ORDER.map((role) => ({
    role,
    name: ROLE_META[role].name,
    emoji: ROLE_META[role].emoji,
    cards: [...(buckets.get(role)?.values() ?? [])]
  })).filter((group) => group.cards.length > 0)
}

/** 图鉴总卡片数（不做遍历，供进度文案用） */
export function voiceGalleryTotal(): number {
  return voiceGallery().reduce((sum, group) => sum + group.cards.length, 0)
}
