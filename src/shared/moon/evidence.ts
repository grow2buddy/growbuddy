import type { MoonPerson, MoonTruth, MoonVerdict } from './index'
import externalData from './data/external/wikidata.json'

/**
 * 依据分级：
 * - 一手：同时代的材料，或本人留下的东西（著作、手稿、书信、档案、实物）
 * - 二手：后世追记、传记、编年、结集，或经过转述转抄的本人著作
 * - 仅传说：只有口耳相传、神话演义，没有可指的文献或实物
 *
 * 分级只看 source.nature 的原文，不改内容；命中的关键词一并返回，方便审计。
 */

export type MoonEvidenceLevel = '一手' | '二手' | '仅传说'

export interface MoonEvidenceRef {
  kind: 'wikidata' | '文献'
  /** 文献篇名，或 Wikidata 实体 id */
  title: string
  /** 能点开的原文，有则给 */
  url?: string
  /** Wikidata 属性号，如 P248 */
  property?: string
}

export interface MoonExternalLink {
  qid: string
  label?: string
  description?: string
  /** 命中的校验项，如 ['P569', 'P106'] */
  basis: string[]
  confidence: 'high' | 'medium' | 'low'
  checkedAt: string
  /** 人工复核备注 */
  note?: string
}

interface MoonExternalDb {
  version: number
  generatedAt: string | null
  source: string
  links: Record<string, MoonExternalLink>
  refs: Record<string, MoonEvidenceRef[]>
}

const EXTERNAL = externalData as unknown as MoonExternalDb

/** 外部映射（Wikidata QID），没有就连空，不影响任何既有逻辑 */
export function externalLink(entityId: string): MoonExternalLink | null {
  return EXTERNAL.links[entityId] ?? null
}

/** 外部引用（P248 之类），没有就是空数组 */
export function externalRefs(entityId: string): MoonEvidenceRef[] {
  return EXTERNAL.refs[entityId] ?? []
}

/** 外部数据的生成时间；null 表示还没跑过采集 */
export function externalGeneratedAt(): string | null {
  return EXTERNAL.generatedAt
}

export interface MoonEvidence {
  level: MoonEvidenceLevel
  /** 判级命中的关键词 */
  matched: string[]
  /** auto：规则命中；low：没有明显关键词，按保守默认判 */
  confidence: 'auto' | 'low'
  /** 一手材料与后世转述并存 */
  mixed: boolean
  /** 一句人话 */
  reason: string
  /** 和真假档互相矛盾时给提示 */
  flags: string[]
  /** 外部引用 */
  refs: MoonEvidenceRef[]
}

interface Signal {
  tag: string
  re: RegExp
}

/** 同时代或本人留下的直接材料 */
const PRIMARY: Signal[] = [
  { tag: '本人', re: /本人/ },
  { tag: '一手', re: /一手/ },
  { tag: '自述', re: /自述/ },
  { tag: '手稿', re: /手稿/ },
  { tag: '实物', re: /实物/ },
  { tag: '原件', re: /原件/ },
  { tag: '出土', re: /出土/ },
  { tag: '碑刻', re: /碑刻/ },
  { tag: '竹简', re: /竹简/ },
  { tag: '书信', re: /书信/ },
  { tag: '同时代', re: /同时代/ },
  { tag: '当时', re: /当时/ },
  { tag: '亲历', re: /亲历/ },
  { tag: '当事人', re: /当事人/ },
  { tag: '目击', re: /目击/ },
  { tag: '身边', re: /身边/ },
  { tag: '官方文献', re: /官方文献/ },
  { tag: '法典', re: /法典/ },
  { tag: '颁行', re: /颁行/ },
  { tag: '原始', re: /原始/ },
  { tag: '笔录', re: /笔录/ }
]

/** 本人著作但经转述转抄，强度要降一档 */
const TRANSMITTED: Signal[] = [
  { tag: '大量转述', re: /大量转述/ },
  { tag: '转述', re: /转述/ },
  { tag: '转抄', re: /转抄/ }
]

/** 与当事人有明显时间差 */
const LATER: Signal[] = [
  { tag: '后世', re: /后世/ },
  { tag: '追记', re: /追记/ },
  { tag: '后一朝', re: /后一朝/ },
  { tag: '后人', re: /后人/ },
  { tag: '百余年', re: /百余年/ },
  { tag: '数百年', re: /数百年/ },
  { tag: '一百多年', re: /一百多/ },
  { tag: '两百年', re: /两百年/ },
  { tag: '百年后', re: /百年后/ },
  { tag: '接近同时代', re: /接近同时代/ }
]

/** 明确的二手文献类型：正史、传记、编年、结集、书目 */
const SECONDARY: Signal[] = [
  { tag: '正史', re: /正史/ },
  { tag: '传记', re: /传记/ },
  { tag: '编年', re: /编年/ },
  { tag: '结集', re: /结集/ },
  { tag: '书目', re: /书目/ },
  { tag: '笔记', re: /笔记/ },
  { tag: '回忆', re: /回忆/ },
  { tag: '汇编', re: /汇编/ },
  { tag: '地方史', re: /地方史/ },
  { tag: '门人记录', re: /门人记录/ },
  { tag: '史家', re: /史家/ },
  { tag: '记述', re: /记述/ },
  { tag: '官修', re: /官修/ },
  { tag: '旅行者', re: /旅行者/ }
]

/** 只到传说层 */
const LEGEND: Signal[] = [
  { tag: '传说', re: /传说/ },
  { tag: '神话', re: /神话/ },
  { tag: '演义', re: /演义/ },
  { tag: '口耳相传', re: /口耳/ },
  { tag: '民间故事', re: /民间故事/ }
]

function hits(text: string, list: Signal[]): string[] {
  return list.filter((signal) => signal.re.test(text)).map((signal) => signal.tag)
}

/**
 * 把「出处性质」判成三档。
 * 顺序：传说（无实物撑腰）→ 一手（未被转述削弱）→ 时间差 → 保守默认二手。
 */
export function classifyNature(nature: string | null | undefined): {
  level: MoonEvidenceLevel
  matched: string[]
  confidence: 'auto' | 'low'
  /** 同时有一手材料和二手转述，等级取高的一档但标出来 */
  mixed: boolean
} {
  const text = (nature ?? '').trim()
  if (!text) return { level: '仅传说', matched: [], confidence: 'low', mixed: false }

  const legend = hits(text, LEGEND)
  const primary = hits(text, PRIMARY)
  const later = hits(text, LATER)
  const secondary = hits(text, SECONDARY)
  const transmitted = hits(text, TRANSMITTED)

  if (legend.length > 0 && primary.length === 0) {
    return { level: '仅传说', matched: legend, confidence: 'auto', mixed: later.length > 0 }
  }
  if (primary.length > 0 && transmitted.length === 0) {
    return {
      level: '一手',
      matched: [...primary, ...legend],
      confidence: 'auto',
      mixed: later.length > 0 || secondary.length > 0
    }
  }
  if (transmitted.length > 0) {
    return { level: '二手', matched: [...transmitted, ...primary], confidence: 'auto', mixed: false }
  }
  if (later.length > 0) {
    return { level: '二手', matched: later, confidence: 'auto', mixed: false }
  }
  if (secondary.length > 0) {
    return { level: '二手', matched: secondary, confidence: 'auto', mixed: false }
  }
  return { level: '二手', matched: [], confidence: 'low', mixed: false }
}

const LEVEL_LABEL: Record<MoonEvidenceLevel, string> = {
  一手: '同时代材料或本人留下',
  二手: '后世追记或经转述',
  仅传说: '只有口耳相传'
}

/** 真假档与依据强度不一致时，值得回头看一眼 */
function flagsFor(verdict: MoonVerdict | null | undefined, level: MoonEvidenceLevel): string[] {
  if (!verdict) return []
  if (verdict === '确有其事' && level !== '一手') return ['结论比依据强：要么补一手材料，要么降一档']
  if (verdict === '传说' && level === '一手') return ['一手材料里有反证：这条说法本身才是要纠正的对象']
  if (verdict === '存疑' && level === '一手') return ['材料在手仍定不下来：争议在解释，适合摆三种说法']
  return []
}

/** 一个人的依据情况：分级 + 外部引用 + 与真假档的冲突提示 */
export function evidenceOfPerson(person: MoonPerson): MoonEvidence {
  const nature = person.source?.nature ?? ''
  const result = classifyNature(nature)
  const reason =
    result.confidence === 'low'
      ? `出处性质「${nature || '空'}」没有明显时间线索，按保守默认记二手`
      : `${LEVEL_LABEL[result.level]}（原名「${nature}」）`
  return {
    level: result.level,
    matched: result.matched,
    confidence: result.confidence,
    mixed: result.mixed,
    reason,
    flags: flagsFor(person.truth?.verdict, result.level),
    refs: externalRefs(person.id)
  }
}

/** 一条真假判断的依据情况 */
export function evidenceOfTruth(truth: MoonTruth, person?: MoonPerson | null): MoonEvidence {
  if (!person) {
    return {
      level: '仅传说',
      matched: [],
      confidence: 'low',
      mixed: false,
      reason: '没找到对应人物的出处记录',
      flags: flagsFor(truth.verdict, '仅传说'),
      refs: externalRefs(truth.id)
    }
  }
  const base = evidenceOfPerson(person)
  return {
    ...base,
    flags: [...flagsFor(truth.verdict, base.level), ...base.flags.filter((flag) => !flag.startsWith('结论'))],
    refs: [...base.refs, ...externalRefs(truth.id)]
  }
}

/** 依据等级的短标签，给界面用 */
export function evidenceBadge(evidence: MoonEvidence): string {
  const suffix = evidence.confidence === 'low' ? '（未判定）' : evidence.mixed ? '（含二手）' : ''
  return `${evidence.level}${suffix}`
}
