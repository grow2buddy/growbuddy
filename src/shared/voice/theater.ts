import type { VoiceRole } from './profiles'

/**
 * 双角色小剧场：小芽和孩子养的那只伙伴一问一答，像动画片的一小段。
 *
 * 设计约束：
 * - 伙伴的台词必须对七种养成物都成立（宠物、植物都能说），所以不写「汪」「喵」，
 *   拟声留给日常照顾那几句；
 * - 每段 5 句、约 15 秒，太长孩子会走神，太短不值当专门点一次；
 * - 每周轮换一段，往期可回听，不做"锁死"——锁住的东西对孩子只是扫兴。
 */

export interface TheaterTurn {
  who: 'sprout' | 'pet'
  text: string
  /** 这一句说完停顿多久再下一句，缺省 320ms */
  gapMs?: number
}

export interface TheaterEpisode {
  /** 稳定 ID，用于埋点与"本周"判定 */
  id: string
  title: string
  /** 卡片上的小图标 */
  emoji: string
  turns: TheaterTurn[]
}

export const THEATER_EPISODES: TheaterEpisode[] = [
  {
    id: 'theater.seed',
    title: '种一颗星星',
    emoji: '🌟',
    turns: [
      { who: 'sprout', text: '听说你把小铲子埋进土里了？' },
      { who: 'pet', text: '我想种一颗星星出来。' },
      { who: 'sprout', text: '星星要等晚上才发芽，白天先晒太阳。' },
      { who: 'pet', text: '那我陪你一起晒。' },
      { who: 'sprout', text: '好，我们慢慢数到一百。' }
    ]
  },
  {
    id: 'theater.rain',
    title: '下雨天',
    emoji: '🌧️',
    turns: [
      { who: 'sprout', text: '外面下雨了，今天我们不出门。' },
      { who: 'pet', text: '那我们在家做什么呀？' },
      { who: 'sprout', text: '把水壶借给窗台的花，它比我们更需要。' },
      { who: 'pet', text: '我把最大的那滴水留给它。' },
      { who: 'sprout', text: '你真是个好朋友。' }
    ]
  }
]

/** ISO 周序号（1–53），用来每周轮换一段 */
export function isoWeekIndex(now: number): number {
  const date = new Date(now)
  const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const dayNumber = target.getUTCDay() || 7
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber)
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1))
  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
}

/** 本周轮到哪一段 */
export function episodeOfWeek(now: number): TheaterEpisode {
  const week = isoWeekIndex(now)
  return THEATER_EPISODES[(week - 1) % THEATER_EPISODES.length] ?? THEATER_EPISODES[0]
}

export interface TheaterLine {
  role: VoiceRole
  text: string
  gapMs?: number
}

/** 把一段剧本落到具体伙伴的音色上：小芽固定，伙伴的句子换成该物种的角色 */
export function theaterLinesFor(
  episode: TheaterEpisode,
  speciesRole: Exclude<VoiceRole, 'sprout'>
): TheaterLine[] {
  return episode.turns.map((turn) => ({
    role: turn.who === 'sprout' ? ('sprout' as VoiceRole) : speciesRole,
    text: turn.text,
    gapMs: turn.gapMs
  }))
}
