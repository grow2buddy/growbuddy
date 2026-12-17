import { SPROUT_LINES, type LineScene } from '../sprout/lines'
import { EASTER_LINES } from './easter'
import { normalizeVoiceText } from './hash'
import { SPECIES_VOICE_LINES } from './pets'
import { PET_ROLES, PLANT_ROLES, type VoiceRole, type VoiceVariant } from './profiles'
import { THEATER_EPISODES } from './theater'

/**
 * 台词清单：烘焙脚本与覆盖度检查共用的一份「应该有哪些音频」。
 *
 * 小芽直接引用 `SPROUT_LINES`，一个字都不另抄——文案改了就自动变成待重烘条目，
 * 不会出现"文档里写着、音频里没有"的两套词。
 */

export interface VoiceLineDef {
  /** 稳定 ID，只用于统计与排错，不参与查找 */
  id: string
  role: VoiceRole
  text: string
  variant?: VoiceVariant
}

/**
 * 哪些场景值得开口。
 * 拖拽、倾听、思考、安静、作品、勋章、奖励、学习、睡觉这些只出气泡：
 * 一天几十次会变成噪音，孩子三天就烦。
 */
export const SPOKEN_SCENES: LineScene[] = [
  'greeting.morning',
  'greeting.back',
  'tap',
  'tapMany',
  'wake',
  'celebrate.checkin',
  'celebrate.goal',
  'celebrate.badge',
  'celebrate.petStage',
  'celebrate.epic',
  'deny.medals',
  'deny.window',
  'deny.soldOut',
  'remaining'
]

/** 「还剩 N 项」预烘到多少为止；超过就只出气泡，不为一个数字去联网合成 */
export const REMAINING_BAKE_MAX = 12

export function isSpokenScene(scene: LineScene): boolean {
  return SPOKEN_SCENES.includes(scene)
}

/** 成长变声覆盖哪些事件：照顾动作最常听到，先给这三句换嗓子 */
const VARIANT_CARE_ROLES: VoiceRole[] = [...PET_ROLES, ...PLANT_ROLES]

function sproutLines(): VoiceLineDef[] {
  const out: VoiceLineDef[] = []
  for (const scene of SPOKEN_SCENES) {
    SPROUT_LINES[scene].forEach((text, index) => {
      out.push({ id: `sprout.${scene}.${index}`, role: 'sprout', text })
    })
  }
  // 「还剩 N 项」：模板里的 {n} 直接展开成 1..12，运行时按实际条数命中
  const templates = SPROUT_LINES.remaining
  for (let count = 1; count <= REMAINING_BAKE_MAX; count += 1) {
    templates.forEach((template, index) => {
      out.push({
        id: `sprout.remaining.${count}.${index}`,
        role: 'sprout',
        text: template.replace('{n}', String(count))
      })
    })
  }
  // 彩蛋：一年只响几天的那几句，同样要预先烘好
  for (const line of EASTER_LINES) {
    out.push({ id: line.id, role: 'sprout', text: line.text })
  }
  return out
}

function speciesLines(role: Exclude<VoiceRole, 'sprout'>): VoiceLineDef[] {
  const lines = SPECIES_VOICE_LINES[role]
  const out: VoiceLineDef[] = []
  const push = (key: string, text: string, variant?: VoiceVariant) => {
    out.push({
      id: `pet.${role}.${key}${variant ? `@${variant}` : ''}`,
      role,
      text,
      variant
    })
  }

  lines.adopt.forEach((text, index) => push(`adopt.${index}`, text))
  for (const action of ['feed', 'water', 'play'] as const) {
    lines.care[action].forEach((text, index) => {
      push(`care.${action}.${index}`, text)
      // 成长变声：同一句再烘"幼年 / 成年"两个语速版本
      if (VARIANT_CARE_ROLES.includes(role)) {
        push(`care.${action}.${index}`, text, 'young')
        push(`care.${action}.${index}`, text, 'grown')
      }
      // 情绪变声：心情低的时候同一句说得蔫一点
      push(`care.${action}.${index}`, text, 'low')
    })
  }
  lines.evolve.forEach((text, index) => push(`evolve.${index}`, text))
  lines.max.forEach((text, index) => push(`max.${index}`, text))
  lines.moodLow.forEach((text, index) => push(`mood.${index}`, text))
  lines.trick.forEach((text, index) => push(`trick.${index}`, text))
  lines.pet.forEach((text, index) => push(`pet.${index}`, text))
  return out
}

function theaterCatalogLines(): VoiceLineDef[] {
  const out: VoiceLineDef[] = []
  const partnerRoles: Exclude<VoiceRole, 'sprout'>[] = [...PET_ROLES, ...PLANT_ROLES] as Exclude<
    VoiceRole,
    'sprout'
  >[]
  for (const episode of THEATER_EPISODES) {
    episode.turns.forEach((turn, index) => {
      if (turn.who === 'sprout') {
        out.push({ id: `${episode.id}.sprout.${index}`, role: 'sprout', text: turn.text })
        return
      }
      // 伙伴的台词七种音色都要有：孩子养的是哪只，就用哪只的声音演
      for (const role of partnerRoles) {
        out.push({ id: `${episode.id}.${role}.${index}`, role, text: turn.text })
      }
    })
  }
  return out
}

/** 全量台词：烘焙脚本用它排队合成，`voice:check` 用它算覆盖率 */
export function voiceCatalog(): VoiceLineDef[] {
  const all = [
    ...sproutLines(),
    ...PET_ROLES.flatMap((role) => speciesLines(role as Exclude<VoiceRole, 'sprout'>)),
    ...PLANT_ROLES.flatMap((role) => speciesLines(role as Exclude<VoiceRole, 'sprout'>)),
    ...theaterCatalogLines()
  ]
  // 不同场景可能撞同一句话（比如「我在呢。」既是 tap 也是 greeting）：
  // 同一个角色 + 同一句话只烘一份，查找本来也只看文本，不必留两份音频。
  const seen = new Set<string>()
  const unique: VoiceLineDef[] = []
  for (const line of all) {
    const key = `${line.role}|${normalizeVoiceText(line.text)}|${line.variant ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    unique.push(line)
  }
  return unique
}
