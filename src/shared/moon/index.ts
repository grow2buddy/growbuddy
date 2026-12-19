import peopleData from './data/people.json'
import gridData from './data/grid.json'
import xiaonianData from './data/xiaonian.json'
import truthData from './data/truth.json'
import questionData from './data/questions.json'
import threadData from './data/threads.json'
import crossData from './data/cross.json'
import eventData from './data/events.json'
import thingData from './data/things.json'
import placeData from './data/places.json'
import relationData from './data/relations.json'
import workData from './data/works.json'
import noteData from './data/notes.json'
import metaData from './data/meta.json'

/**
 * 《同一轮月亮下》内容数据层。
 *
 * 全部内容由 scripts/sync-moon-epic.mjs 从飞书在线表/文档同步生成，
 * 运行时只读 src/shared/moon/data/*.json，不联网。
 * 内容口径见 data/notes.json（17 张子表的说明）。
 */

/** 认知档：只有「认得」「听过」计分，「陌生」只讲故事 */
export type MoonTier = '认得' | '听过' | '陌生'
/** 真假判定：传说 / 存疑 / 确有其事 */
export type MoonVerdict = '传说' | '存疑' | '确有其事'
/** 三条纵线 */
export type MoonThreadLine = '科技' | '经济' | '精神'

export interface MoonSource {
  /** 篇名级来路，如《史记·孔子世家》 */
  title: string
  /** 出处性质 */
  nature: string
  /** 这条能证明什么 */
  provable: string
  /** 不能证明什么（后人添的） */
  notProvable: string
}

export interface MoonTruth {
  id: string
  person: string
  /** 流传极广、但不一定是真的说法 */
  claim: string
  /** 史实或实情 */
  truth: string
  verdict: MoonVerdict
  /** 归类，如「美化传记」 */
  kind: string
}

export interface MoonPerson {
  id: string
  /** 卷：一…十二 */
  volume: string
  /** 时刻：A / B */
  slot: string
  name: string
  /** 生卒，如「前551—前479」 */
  life: string
  birth: number
  death: number
  /** 一句身份，不超过十二字 */
  blurb: string
  tier: MoonTier
  /** 文明，如「中国」 */
  civ: string
  gender: string
  /** 声音家族：文士/君主/匠人/女子/行者/长者/远方/少年 */
  voice: string
  /** 同格三人 */
  peers: string[]
  note: string
  /** 前三个谜面行（第四个位置留给反转行） */
  riddle: string[]
  /** 反转行：一句流传极广但不一定为真的说法 */
  twist: string
  /** 三档提示：物件 / 动作 / 一句话 */
  hints: string[]
  source: MoonSource | null
  truth: MoonTruth | null
}

export interface MoonSlot {
  /** 格号，如「卷一·A」 */
  code: string
  /** 四人同处的年份 */
  years: string
  /** 四个人的名字 */
  four: string[]
  /** 这一格在讲什么 */
  about: string
  /** 卷，如「卷一」 */
  volume: string
  /** 册，如「第一册」 */
  book: string
  /** 这一卷的主题 */
  theme: string
}

export interface MoonXiaonian {
  id: string
  volume: string
  slot: string
  /** 形态，如「青铜·初铸」 */
  form: string
  /** 时代器物 */
  vessel: string
  /** 阶段动作 */
  action: string
  /** 本领从谁学来 */
  teacher: string
  /** 这一身的样子 */
  look: string
}

export interface MoonQuestion {
  id: string
  /** 卷·时刻，如「1A」 */
  at: string
  question: string
  /** 三种说法，只摆说法、不下结论 */
  views: string[]
  /** 为什么定不下来 */
  why: string
  person: string
}

export interface MoonThread {
  at: string
  line: string
  /** 这一格的一句话 */
  sentence: string
  /** 和上一次比，动了什么 */
  change: string
  keywords: string
}

export interface MoonCross {
  volume: string
  /** 吃什么 / 用什么 / 谁说了算 */
  kind: string
  sentence: string
  /** 摊开看：物、人、编号 */
  items: string
}

export interface MoonEvent {
  id: string
  /** 格号简写，如「1A」 */
  at: string
  title: string
  year: string
  place: string
  /** 影响半径：一洲 / 一国 / 一城 */
  radius: string
  why: string
  /** 关联人物编号 */
  person: string
  tag: string
}

export interface MoonThing {
  id: string
  volume: string
  name: string
  /** 它解决了什么 */
  solves: string
  /** 今天的实物在哪儿 */
  today: string
  note: string
}

export interface MoonPlace {
  id: string
  volume: string
  /** 当时地名 */
  name: string
  /** 今日地名 */
  modern: string
  lat: number
  lng: number
  /** 今天还看得到什么 */
  today: string
  events: string
}

export interface MoonRelation {
  id: string
  /** 人物—事件 / 人物—人物 / 事件—事件 */
  type: string
  a: string
  b: string
  sentence: string
  from: string
}

export interface MoonWork {
  id: string
  person: string
  title: string
  /** 它是什么 */
  what: string
  /** 现在在哪儿 */
  where: string
  /** 还是不是原来那件 */
  original: string
}

export type MoonBlock =
  | { t: 'title'; text: string }
  | { t: 'h1'; text: string }
  | { t: 'h2'; text: string }
  | { t: 'h3'; text: string }
  | { t: 'p'; text: string }
  | { t: 'quote'; text: string }
  | { t: 'list'; items: string[] }
  | { t: 'table'; rows: string[][] }

export interface MoonVolume {
  id: string
  title: string
  blocks: MoonBlock[]
  revision: number | null
}

export interface MoonMeta {
  generatedAt: string
  source: { sheets: string; index: string; plan: string }
  counts: Record<string, number>
}

export const MOON_PEOPLE = peopleData as unknown as MoonPerson[]
export const MOON_GRID = gridData as unknown as MoonSlot[]
export const MOON_XIAONIAN = xiaonianData as unknown as MoonXiaonian[]
export const MOON_TRUTHS = truthData as unknown as MoonTruth[]
export const MOON_QUESTIONS = questionData as unknown as MoonQuestion[]
export const MOON_THREADS = threadData as unknown as MoonThread[]
export const MOON_CROSS = crossData as unknown as MoonCross[]
export const MOON_EVENTS = eventData as unknown as MoonEvent[]
export const MOON_THINGS = thingData as unknown as MoonThing[]
export const MOON_PLACES = placeData as unknown as MoonPlace[]
export const MOON_RELATIONS = relationData as unknown as MoonRelation[]
export const MOON_WORKS = workData as unknown as MoonWork[]
export const MOON_NOTES = noteData as unknown as { key: string; value: string }[]
export const MOON_META = metaData as unknown as MoonMeta

/** 中文数字卷次 → 1..12 */
export const VOLUME_NUMBERS = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'] as const

export function volumeIndex(volume: string): number {
  const idx = VOLUME_NUMBERS.indexOf(volume.replace(/^卷/, '').trim() as (typeof VOLUME_NUMBERS)[number])
  return idx >= 0 ? idx + 1 : 0
}

/** 第X册 → 1..12 */
export function bookIndex(book: string): number {
  return volumeIndex(book.replace(/^第/, '').replace(/册$/, ''))
}

/** 格号 → 关卡 id：卷一·A → moon_1a */
export function slotStageId(code: string): string {
  const [volume, slot] = code.split('·')
  return `moon_${volumeIndex(volume)}${(slot ?? 'A').toLowerCase()}`
}

/** 「1A」「一·A」两种写法都归一成「一·A」 */
export function normalizeSlotKey(key: string): string {
  const cleaned = key.replace(/\s/g, '')
  if (/^\d/.test(cleaned)) {
    const digit = cleaned[0]
    const slot = cleaned.slice(1).replace(/^·/, '')
    return `${VOLUME_NUMBERS[Number(digit) - 1] ?? digit}·${slot}`
  }
  return cleaned
}

/** 一格的三人纵线（科技/经济/精神） */
export function threadsOfSlot(code: string): MoonThread[] {
  return MOON_THREADS.filter((item) => normalizeSlotKey(item.at) === normalizeSlotKey(code))
}

/** 一格的疑问图鉴（每卷两条，落在 A/B 两格） */
export function questionOfSlot(code: string): MoonQuestion | undefined {
  const [volume, slot] = code.split('·')
  const key = `${volumeIndex(volume)}${slot ?? 'A'}`
  return MOON_QUESTIONS.find((item) => item.at.replace(/\s/g, '') === key)
}

/** 一册三张通栏卡 */
export function crossOfBook(book: string): MoonCross[] {
  const volume = VOLUME_NUMBERS[bookIndex(book) - 1]
  return MOON_CROSS.filter((item) => item.volume === volume)
}

/** 一册的两只小年形态 */
export function xiaonianOfBook(book: string): MoonXiaonian[] {
  const volume = VOLUME_NUMBERS[bookIndex(book) - 1]
  return MOON_XIAONIAN.filter((item) => item.volume === volume)
}

export function peopleOfSlot(code: string): MoonPerson[] {
  const slot = MOON_GRID.find((item) => item.code === code)
  if (!slot) return []
  return slot.four
    .map((name) => MOON_PEOPLE.find((person) => person.name === name))
    .filter((person): person is MoonPerson => Boolean(person))
}

/** 十二册读本是异步加载的（约 300KB，不进首屏包） */
export async function loadMoonVolumes(): Promise<MoonVolume[]> {
  const mod = await import('./data/volumes.json')
  return (mod.default ?? mod) as unknown as MoonVolume[]
}

/** 依据分级（一手 / 二手 / 仅传说）与外部引用，见 evidence.ts */
export * from './evidence'
