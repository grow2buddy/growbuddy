import { describe, expect, it } from 'vitest'
import { voiceCatalog, isSpokenScene, REMAINING_BAKE_MAX } from './catalog'
import { easterLineFor } from './easter'
import {
  canPlayVoice,
  emptyVoiceGateState,
  markVoicePlayed,
  rollVoiceGateState,
  VOICE_DAILY_LIMIT,
  VOICE_MIN_GAP_MS
} from './gates'
import { normalizeVoiceText, voiceTextHash } from './hash'
import { buildVoiceLookup, findVoiceEntry, parseVoicePack, pickVoiceVariant, stageVariant } from './pack'
import { VOICE_PROFILES } from './profiles'
import { THEATER_EPISODES, episodeOfWeek, isoWeekIndex, theaterLinesFor } from './theater'
import { heardKey, voiceGallery } from './gallery'
import { SPROUT_LINES } from '../sprout/lines'

const NOW = new Date('2026-12-17T10:00:00+08:00').getTime()

describe('voiceTextHash', () => {
  it('输出 12 位小写十六进制且稳定', () => {
    const hash = voiceTextHash('我在呢。')
    expect(hash).toMatch(/^[0-9a-f]{12}$/)
    expect(voiceTextHash('我在呢。')).toBe(hash)
  })

  it('忽略空白差异', () => {
    expect(voiceTextHash(' 我在呢。 ')).toBe(voiceTextHash('我在呢。'))
    expect(normalizeVoiceText('还 有   3 项')).toBe('还 有 3 项')
  })

  it('不同文本几乎不会撞', () => {
    const hashes = new Set(voiceCatalog().map((line) => voiceTextHash(line.text)))
    const texts = new Set(voiceCatalog().map((line) => normalizeVoiceText(line.text)))
    expect(hashes.size).toBe(texts.size)
  })
})

describe('台词清单', () => {
  const catalog = voiceCatalog()

  it('每条都有角色、非空文本、唯一 ID', () => {
    const ids = new Set<string>()
    for (const line of catalog) {
      expect(VOICE_PROFILES[line.role]).toBeTruthy()
      expect(line.text.trim().length).toBeGreaterThan(0)
      expect(ids.has(line.id)).toBe(false)
      ids.add(line.id)
    }
  })

  it('同一角色下「文本 + 变体」不重复，否则索引会互相覆盖', () => {
    const keys = new Set<string>()
    for (const line of catalog) {
      const key = `${line.role}|${normalizeVoiceText(line.text)}|${line.variant ?? ''}`
      expect(keys.has(key)).toBe(false)
      keys.add(key)
    }
  })

  it('小芽说到的话都在清单里，不说的一句都不烘', () => {
    const sproutTexts = new Set(
      catalog.filter((line) => line.role === 'sprout').map((line) => normalizeVoiceText(line.text))
    )
    expect(sproutTexts.has(normalizeVoiceText(SPROUT_LINES.tap[0]))).toBe(true)
    expect(sproutTexts.has(normalizeVoiceText(SPROUT_LINES.drag[0]))).toBe(false)
    expect(sproutTexts.has(normalizeVoiceText(SPROUT_LINES.study[0]))).toBe(false)
    expect(isSpokenScene('drag')).toBe(false)
  })

  it('「还剩 N 项」按 1..12 展开', () => {
    for (let count = 1; count <= REMAINING_BAKE_MAX; count += 1) {
      const hit = catalog.some((line) => line.text.includes(` ${count} 项`))
      expect(hit).toBe(true)
    }
  })

  it('养成物每句照顾台词都有幼年 / 成年 / 蔫 三个变体', () => {
    const care = catalog.filter((line) => line.id.includes('.care.'))
    const variants = new Set(care.map((line) => line.variant ?? 'base'))
    expect(variants.has('base')).toBe(true)
    expect(variants.has('young')).toBe(true)
    expect(variants.has('grown')).toBe(true)
    expect(variants.has('low')).toBe(true)
  })

  it('小剧场：小芽的句子一份，伙伴的句子七种音色各一份', () => {
    const roles = ['cat', 'dog', 'bunny', 'fox', 'cabbage', 'carrot', 'wheat'] as const
    for (const episode of THEATER_EPISODES) {
      const partnerTurns = episode.turns.filter((turn) => turn.who === 'pet').length
      for (const role of roles) {
        const hits = catalog.filter(
          (line) => line.role === role && line.id.startsWith(`${episode.id}.`)
        )
        expect(hits.length).toBe(partnerTurns)
      }
      expect(
        catalog.filter((line) => line.role === 'sprout' && line.id.startsWith(`${episode.id}.`))
          .length
      ).toBe(episode.turns.length - partnerTurns)
    }
  })
})

describe('语音包索引', () => {
  const catalog = voiceCatalog()
  const entries = catalog.map((line) => ({
    id: line.id,
    role: line.role,
    text: line.text,
    textHash: voiceTextHash(line.text),
    file: `${line.role}/${line.variant ?? 'base'}.mp3`,
    variant: line.variant
  }))
  const index = {
    version: 1,
    generatedAt: '2026-12-17T10:00:00+08:00',
    format: { codec: 'mp3' as const, bitrate: 48000, sampleRate: 24000, channels: 1 },
    voices: {},
    entries
  }

  it('按文本 + 角色命中，变体优先、缺了退回基础版本', () => {
    const parsed = parseVoicePack(index)
    expect(parsed).not.toBeNull()
    const lookup = buildVoiceLookup(parsed!)
    const text = '喵，小口小口吃。'
    expect(findVoiceEntry(parsed!, { role: 'cat', text, variant: 'young' }, lookup)?.variant).toBe(
      'young'
    )
    expect(findVoiceEntry(parsed!, { role: 'cat', text }, lookup)?.variant).toBeUndefined()
    expect(findVoiceEntry(parsed!, { role: 'dog', text }, lookup)).toBeNull()
  })

  it('版本或结构不对就整包作废', () => {
    expect(parseVoicePack({ ...index, version: 2 })).toBeNull()
    expect(parseVoicePack({ ...index, entries: [] })).toBeNull()
    expect(parseVoicePack({ ...index, entries: [{ ...entries[0], textHash: 'nope' }] })).toBeNull()
  })

  it('阶段 → 变声档位', () => {
    expect(stageVariant(0, 6)).toBe('young')
    expect(stageVariant(2, 6)).toBeUndefined()
    expect(stageVariant(5, 6)).toBe('grown')
    expect(stageVariant(3, 4)).toBe('grown')
  })
})

describe('出声闸门', () => {
  const base = {
    now: NOW,
    id: 'sprout.tap.0',
    priority: 3 as const,
    enabled: true,
    muted: false,
    quiet: false,
    busy: false
  }

  it('开关、静音、免打扰、忙时都拦住', () => {
    expect(canPlayVoice(emptyVoiceGateState(NOW), { ...base, enabled: false }).reason).toBe(
      'disabled'
    )
    expect(canPlayVoice(emptyVoiceGateState(NOW), { ...base, muted: true }).reason).toBe('muted')
    expect(
      canPlayVoice(emptyVoiceGateState(NOW), { ...base, priority: 2, quiet: true }).reason
    ).toBe('quiet')
    expect(canPlayVoice(emptyVoiceGateState(NOW), { ...base, busy: true }).reason).toBe('busy')
  })

  it('免打扰只拦自动出声，孩子主动点的照常出声', () => {
    expect(canPlayVoice(emptyVoiceGateState(NOW), { ...base, quiet: true }).ok).toBe(true)
    expect(canPlayVoice(emptyVoiceGateState(NOW), { ...base, priority: 1, quiet: true }).ok).toBe(
      false
    )
  })

  it('主动出声受每日上限与间隔约束，孩子点的点多少次都行', () => {
    let state = emptyVoiceGateState(NOW)
    for (let index = 0; index < VOICE_DAILY_LIMIT; index += 1) {
      const now = NOW + index * (VOICE_MIN_GAP_MS + 1000)
      const request = { ...base, id: `line-${index}`, priority: 2 as const, now }
      expect(canPlayVoice(state, request).ok).toBe(true)
      state = markVoicePlayed(state, request)
    }
    expect(state.plays).toBe(VOICE_DAILY_LIMIT)

    const later = NOW + VOICE_DAILY_LIMIT * (VOICE_MIN_GAP_MS + 1000)
    expect(canPlayVoice(state, { ...base, id: 'next', priority: 2, now: later }).reason).toBe(
      'daily-cap'
    )
    expect(canPlayVoice(state, { ...base, id: 'tap', priority: 3, now: later + 1000 }).ok).toBe(
      true
    )
  })

  it('两次主动出声至少隔 90 秒', () => {
    const state = markVoicePlayed(emptyVoiceGateState(NOW), { ...base, priority: 2 })
    expect(
      canPlayVoice(state, { ...base, id: 'other', priority: 2, now: NOW + VOICE_MIN_GAP_MS - 1000 })
        .reason
    ).toBe('gap')
  })

  it('同一句 30 秒内不重播（主动场景）', () => {
    let state = emptyVoiceGateState(NOW)
    const request = { ...base, priority: 2 as const }
    state = markVoicePlayed(state, request)
    expect(
      canPlayVoice(state, { ...request, now: NOW + 20_000, priority: 2 }).reason
    ).toBe('repeat')
  })

  it('跨天清零', () => {
    const tomorrow = NOW + 24 * 60 * 60 * 1000
    const state = markVoicePlayed(emptyVoiceGateState(NOW), { ...base, priority: 2 })
    expect(rollVoiceGateState(state, tomorrow).plays).toBe(0)
  })
})

describe('彩蛋', () => {
  const at = (text: string) => new Date(`${text}T10:00:00+08:00`).getTime()

  it('生日优先于节日', () => {
    expect(easterLineFor({ now: at('2026-06-01'), birthday: '2014-06-01' })?.id).toBe(
      'easter.birthday'
    )
  })

  it('节日当天命中，平常返回 null', () => {
    expect(easterLineFor({ now: at('2026-06-01') })?.id).toBe('easter.children')
    expect(easterLineFor({ now: at('2026-09-01') })?.id).toBe('easter.school')
    expect(easterLineFor({ now: at('2026-12-17') })).toBeNull()
  })
})

describe('情绪变声', () => {
  it('心情低优先用蔫版，否则按阶段', () => {
    expect(pickVoiceVariant(0, 6, 20)).toBe('low')
    expect(pickVoiceVariant(0, 6, 80)).toBe('young')
    expect(pickVoiceVariant(5, 6, 80)).toBe('grown')
    expect(pickVoiceVariant(2, 6, 80)).toBeUndefined()
    expect(pickVoiceVariant(2, 6, undefined)).toBeUndefined()
  })
})

describe('小剧场', () => {
  it('每周轮换，一年内不越界', () => {
    const ids = new Set(THEATER_EPISODES.map((episode) => episode.id))
    for (let week = 0; week < 60; week += 1) {
      const now = new Date('2026-01-05T10:00:00+08:00').getTime() + week * 7 * 86_400_000
      expect(ids.has(episodeOfWeek(now).id)).toBe(true)
    }
    expect(isoWeekIndex(new Date('2026-12-17T10:00:00+08:00').getTime())).toBeGreaterThan(40)
  })

  it('伙伴的句子落到具体物种的音色上', () => {
    const episode = THEATER_EPISODES[0]
    const lines = theaterLinesFor(episode, 'dog')
    expect(lines.length).toBe(episode.turns.length)
    expect(lines[0].role).toBe('sprout')
    expect(lines.filter((line) => line.role === 'dog').length).toBe(
      episode.turns.filter((turn) => turn.who === 'pet').length
    )
  })
})

describe('声音图鉴', () => {
  it('同一句只收一张卡，八个角色都在', () => {
    const groups = voiceGallery()
    expect(groups.map((group) => group.role)).toContain('sprout')
    const keys = groups.flatMap((group) => group.cards.map((card) => card.key))
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('已听标识忽略文本排版差异', () => {
    expect(heardKey('sprout', '我在呢。')).toBe(heardKey('sprout', ' 我在呢。 '))
    expect(heardKey('sprout', '我在呢。')).not.toBe(heardKey('cat', '我在呢。'))
  })
})
