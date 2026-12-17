import { voiceTextHash } from './hash'
import type { VoiceRole, VoiceVariant } from './profiles'
import { moodVariant } from './profiles'

/**
 * 语音包的索引结构。
 *
 * `index.json` 由 `scripts/voice-bake.mjs` 生成，运行时只读：查表命中就播本地文件，
 * 没命中就只出气泡。hash 的是「归一化后的文本」，所以文案一改，旧音频自动失效，
 * 不需要人工维护映射表。
 */

export interface VoicePackFormat {
  codec: 'mp3'
  bitrate: number
  sampleRate: number
  channels: number
}

export interface VoicePackEntry {
  id: string
  role: VoiceRole
  text: string
  textHash: string
  /** 相对 `public/voice/` 的路径，例如 `sprout/403000-9f2c1a7b3d40.mp3` */
  file: string
  variant?: VoiceVariant
  ms?: number
  bytes?: number
  sha256?: string
}

export interface VoicePackIndex {
  version: number
  generatedAt: string
  format: VoicePackFormat
  voices: Partial<Record<VoiceRole, { voiceType: number; speed: number }>>
  entries: VoicePackEntry[]
}

export interface VoiceLookupKey {
  role: VoiceRole
  text: string
  variant?: VoiceVariant
}

/** 索引文件版本；结构变了就加一，旧包会被当成"没有"而不是读出半截 */
export const VOICE_PACK_VERSION = 1

function isRole(value: unknown): value is VoiceRole {
  return (
    value === 'sprout' ||
    value === 'cat' ||
    value === 'dog' ||
    value === 'bunny' ||
    value === 'fox' ||
    value === 'cabbage' ||
    value === 'carrot' ||
    value === 'wheat'
  )
}

function isEntry(value: unknown): value is VoicePackEntry {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.id === 'string' &&
    isRole(item.role) &&
    typeof item.text === 'string' &&
    typeof item.textHash === 'string' &&
    /^[0-9a-f]{12}$/.test(item.textHash) &&
    typeof item.file === 'string' &&
    item.file.length > 0
  )
}

/** 读索引：结构不认识就返回 null，调用方静默降级成"只出气泡" */
export function parseVoicePack(raw: unknown): VoicePackIndex | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (value.version !== VOICE_PACK_VERSION) return null
  if (!Array.isArray(value.entries)) return null
  const entries = value.entries.filter(isEntry)
  if (entries.length === 0) return null
  const format = (value.format ?? {}) as Record<string, unknown>
  return {
    version: VOICE_PACK_VERSION,
    generatedAt: typeof value.generatedAt === 'string' ? value.generatedAt : '',
    format: {
      codec: 'mp3',
      bitrate: typeof format.bitrate === 'number' ? format.bitrate : 48000,
      sampleRate: typeof format.sampleRate === 'number' ? format.sampleRate : 24000,
      channels: typeof format.channels === 'number' ? format.channels : 1
    },
    voices: (value.voices ?? {}) as VoicePackIndex['voices'],
    entries
  }
}

function lookupKey(role: VoiceRole, textHash: string, variant?: VoiceVariant): string {
  return `${role}|${textHash}|${variant ?? ''}`
}

/** 建表：一次 O(n)，之后每句话 O(1) */
export function buildVoiceLookup(index: VoicePackIndex): Map<string, VoicePackEntry> {
  const map = new Map<string, VoicePackEntry>()
  for (const entry of index.entries) {
    map.set(lookupKey(entry.role, entry.textHash, entry.variant), entry)
  }
  return map
}

/**
 * 查一条：先找同阶段的变体（成长变声），再退回基础版本。
 * 传 lookup 可复用已建好的表，避免每句话重新遍历。
 */
export function findVoiceEntry(
  index: VoicePackIndex,
  key: VoiceLookupKey,
  lookup?: Map<string, VoicePackEntry>
): VoicePackEntry | null {
  const table = lookup ?? buildVoiceLookup(index)
  const hash = voiceTextHash(key.text)
  if (key.variant) {
    const variant = table.get(lookupKey(key.role, hash, key.variant))
    if (variant) return variant
  }
  return table.get(lookupKey(key.role, hash)) ?? null
}

/** 条目 → 可播放的相对路径（桌面 file:// 与手机 https 同一套规则，见 pets2d 的用法） */
export function voiceEntryPath(entry: VoicePackEntry): string {
  return `voice/${entry.file.replace(/^\/+/, '')}`
}

/**
 * 阶段 → 变声档位。
 * 宠物 6 阶、植物 4 阶，各自前三分之一用幼年声、末阶用成年声，中间用基础版本。
 */
export function stageVariant(stageIndex: number, stageCount: number): VoiceVariant | undefined {
  if (!Number.isFinite(stageIndex) || stageCount <= 1) return undefined
  const last = stageCount - 1
  if (stageIndex <= 0) return 'young'
  if (stageIndex >= last) return 'grown'
  return undefined
}

/**
 * 一句台词该用哪个变体：心情低优先（孩子能听出"它今天不太高兴"），
 * 其次才按成长阶段换嗓子；都没有就返回 undefined 用基础版本。
 */
export function pickVoiceVariant(
  stageIndex: number,
  stageCount: number,
  mood?: number
): VoiceVariant | undefined {
  return moodVariant(mood) ?? stageVariant(stageIndex, stageCount)
}
