import { isQuiet } from '@shared/sprout/policy'
import {
  pickVoiceVariant,
  roleOfSpecies,
  type VoicePriority,
  type VoiceRole,
  type VoiceVariant
} from '@shared/voice'
import type { SproutSettings } from '@shared/types'
import { voicePlayer, type SpeakOptions, type VoiceSpeakResult } from './player'

export { voicePlayer } from './player'
export { markVoiceHeard, setVoiceHeardSink } from './heard'
export type { SpeakOptions, VoiceSpeakResult } from './player'

/**
 * 组件层的入口：把「设置 + 当前状态」翻译成播放器要的闸门参数。
 * 判断规则本身在 `@shared/voice/gates`，这里只做取值，别在组件里散着写。
 */

export interface VoiceGateFlags {
  enabled: boolean
  muted: boolean
  quiet: boolean
  busy: boolean
  volume: number
}

export function sproutVoiceGate(
  settings: SproutSettings | undefined,
  busy: boolean,
  now = Date.now()
): VoiceGateFlags {
  return {
    enabled: settings?.voiceRoles?.sprout !== false,
    muted: Boolean(settings?.muted),
    quiet: settings ? isQuiet(settings, now) : false,
    busy,
    volume: typeof settings?.voiceVolume === 'number' ? settings.voiceVolume : 0.9
  }
}

export function companionVoiceGate(
  settings: SproutSettings | undefined,
  kind: 'pet' | 'plant',
  busy = false,
  now = Date.now()
): VoiceGateFlags {
  const roleFlag = kind === 'plant' ? settings?.voiceRoles?.plant : settings?.voiceRoles?.pet
  return {
    enabled: roleFlag !== false,
    muted: Boolean(settings?.muted),
    quiet: settings ? isQuiet(settings, now) : false,
    busy,
    volume: typeof settings?.voiceVolume === 'number' ? settings.voiceVolume : 0.9
  }
}

export interface CompanionSpeakInput {
  speciesId: string
  stageIndex: number
  stageCount: number
  text: string
  /** 用来去重的稳定 ID */
  id: string
  kind: 'pet' | 'plant'
  settings: SproutSettings | undefined
  priority?: VoicePriority
  busy?: boolean
  /** 事件语音与音效错开，避免两条声音同时响 */
  delayMs?: number
  /** 当前心情；低于阈值时改用「蔫」的那版声音 */
  mood?: number
}

/** 养成物说一句：心情低用蔫版，否则按阶段变声（幼年 / 成年） */
export function speakCompanionLine(input: CompanionSpeakInput) {
  const variant: VoiceVariant | undefined = pickVoiceVariant(
    input.stageIndex,
    input.stageCount,
    input.mood
  )
  const gate = companionVoiceGate(input.settings, input.kind, input.busy ?? false)
  return voicePlayer.speak(input.text, {
    role: roleOfSpecies(input.speciesId),
    variant,
    id: input.id,
    priority: input.priority ?? 2,
    delayMs: input.delayMs ?? 240,
    ...gate
  })
}

/** 家长端试听：不受静音与免打扰影响，也不占每日额度 */
export function previewLine(text: string, role: VoiceRole, volume = 0.9) {
  return voicePlayer.speak(text, { role, preview: true, volume })
}

/**
 * 按种子挑一句台词：同一天、同一只养成物不会每次都换词，
 * 换天之后自然轮换，孩子听得出"它今天说的是另一句"。
 */
export function pickVoiceLine<T extends string>(lines: readonly T[], seed: string): T {
  let value = 0
  for (let index = 0; index < seed.length; index += 1) {
    value = (value * 31 + seed.charCodeAt(index)) >>> 0
  }
  return lines[value % lines.length] ?? lines[0]
}

export interface SequenceLine {
  role: VoiceRole
  text: string
  variant?: VoiceVariant
  /** 这一句说完额外停顿多久 */
  gapMs?: number
}

export interface SequenceOptions extends Omit<SpeakOptions, 'role' | 'variant' | 'id' | 'delayMs'> {
  id: string
  gapMs?: number
}

let sequenceToken = 0

function sleep(ms: number): Promise<void> {
  return new Promise((done) => {
    window.setTimeout(done, ms)
  })
}

/** 打断正在播的连续剧；切页、切宠物、再点一次都调它 */
export function stopSequence(): void {
  sequenceToken += 1
  voicePlayer.stop()
}

/**
 * 连续播放（小剧场）：整体只过一次闸门，之后每句按自身时长排队。
 *
 * 用"播放器 epoch 有没有变"来判断用户是否中途点了别的声音——变了就立刻收手，
 * 免得孩子切到别的页面还在后台念台词。
 */
export async function speakSequence(
  lines: SequenceLine[],
  options: SequenceOptions
): Promise<VoiceSpeakResult> {
  const token = (sequenceToken += 1)
  let started = false
  for (let index = 0; index < lines.length; index += 1) {
    if (token !== sequenceToken) return 'blocked'
    const line = lines[index]
    const plan = await voicePlayer.plan(line.text, line.role, line.variant)
    if (!plan) continue
    const result = await voicePlayer.speak(line.text, {
      ...options,
      role: line.role,
      variant: line.variant,
      id: `${options.id}:${index}`,
      delayMs: 0,
      // 第一句走正常闸门（静音 / 免打扰 / 角色开关照旧生效），后续句不再逐句卡重复
      bypass: started
    })
    if (token !== sequenceToken) return 'blocked'
    if (result !== 'played') {
      if (!started) return result
      continue
    }
    started = true
    const epoch = voicePlayer.currentEpoch
    await sleep(Math.max(320, (plan.ms ?? 1500) + (line.gapMs ?? options.gapMs ?? 300)))
    if (token !== sequenceToken || voicePlayer.currentEpoch !== epoch) return 'blocked'
  }
  return started ? 'played' : 'missing'
}
