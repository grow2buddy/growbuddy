/**
 * 谁用什么声音说话。
 *
 * 音色 ID 是腾讯云「超自然大模型语音合成 2.0」的 VoiceType；语速、音量一起写死在这里，
 * 烘焙时按它合成、运行时只认音频文件——家长换不了，保证所有家庭听到的是同一只小芽。
 */

/** 会出声的角色：小芽 + 七种养成物 */
export type VoiceRole =
  | 'sprout'
  | 'cat'
  | 'dog'
  | 'bunny'
  | 'fox'
  | 'cabbage'
  | 'carrot'
  | 'wheat'

/**
 * 变声档位：
 * - `young` / `grown`：成长变声，同一句按阶段换嗓子；
 * - `low`：情绪变声，心情低的时候同一句说得蔫一点。
 */
export type VoiceVariant = 'young' | 'grown' | 'low'

export interface VoiceProfile {
  /** 腾讯云 2.0 音色 ID */
  voiceType: number
  /** 语速 [-0.5, 1]，正数更快 */
  speed: number
  /** 音量 [-10, 10]，缺省 0 */
  volume?: number
}

export const VOICE_PROFILES: Record<VoiceRole, VoiceProfile> = {
  sprout: { voiceType: 403000, speed: 0.05 },
  cat: { voiceType: 403008, speed: 0.1 },
  dog: { voiceType: 403022, speed: 0.1 },
  bunny: { voiceType: 403008, speed: 0.15 },
  fox: { voiceType: 403022, speed: 0.2 },
  cabbage: { voiceType: 402001, speed: -0.15 },
  carrot: { voiceType: 402001, speed: -0.12 },
  wheat: { voiceType: 402001, speed: -0.18 }
}

/** 变体的语速偏移：幼年更急、成年更稳、心情低的时候更慢更软 */
export const VARIANT_SPEED_DELTA: Record<VoiceVariant, number> = {
  young: 0.12,
  grown: -0.1,
  low: -0.16
}

/** 心情低于这个值就用「蔫」的那版声音（与 PetsPage 的心情低提示阈值一致） */
export const MOOD_LOW_VOICE_THRESHOLD = 35

/** 心情低 → `low` 变体；有声音的角色都适用 */
export function moodVariant(mood: number | undefined): VoiceVariant | undefined {
  if (typeof mood !== 'number' || !Number.isFinite(mood)) return undefined
  return mood < MOOD_LOW_VOICE_THRESHOLD ? 'low' : undefined
}

/** 把语速夹在腾讯云允许的范围内 */
export function variantSpeed(role: VoiceRole, variant?: VoiceVariant): number {
  const base = VOICE_PROFILES[role].speed
  if (!variant) return base
  return Math.min(1, Math.max(-0.5, Number((base + VARIANT_SPEED_DELTA[variant]).toFixed(2))))
}

export const PET_ROLES: VoiceRole[] = ['cat', 'dog', 'bunny', 'fox']
export const PLANT_ROLES: VoiceRole[] = ['cabbage', 'carrot', 'wheat']

export function isPlantRole(role: VoiceRole): boolean {
  return role === 'cabbage' || role === 'carrot' || role === 'wheat'
}

/** 养成物种类 ID（catalog 里的 speciesId）就是角色 ID，不认识的一律当宠物处理 */
export function roleOfSpecies(speciesId: string): VoiceRole {
  const known: VoiceRole[] = ['cat', 'dog', 'bunny', 'fox', 'cabbage', 'carrot', 'wheat']
  return (known.find((role) => role === speciesId) ?? 'cat') as VoiceRole
}
