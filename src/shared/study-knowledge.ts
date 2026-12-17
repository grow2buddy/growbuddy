/**
 * 知识点归一与掌握度聚合：桌面端、手机端与投屏共用。
 *
 * 家长和孩子手填的知识点是自由文本，同一件事很容易写成「分数加减」「分数加减法」
 * 两种写法，学情里就会裂成两块、掌握度都被摊薄。这里做两件事：
 * 1. 归一化（全角转半角、去空白标点、去掉「法 / 运算 / 练习」这类通用后缀）；
 * 2. 按「学科 + 归一化名」聚成一组，用组内最好的一次记忆状态代表这个知识点。
 *
 * 只做确定性规则，不猜语义：宁可少合，不可把「分数」和「分数加减」合成一个。
 */
import type { StudyKnowledgeCard } from './study'
import { isKnowledgeDue, masteryLevel, masteryOfCard, type MasteryLevel } from './study-logic'

/** 去掉的通用后缀，从长到短匹配；太短的主体不再继续裁，避免「加法」被裁成「加」 */
const GENERIC_SUFFIXES = ['知识点', '应用题', '练习', '运算', '计算', '法'] as const

/** 归一化后的名字至少要保留这么长，才允许继续裁后缀 */
const MIN_CORE_LENGTH = 3

/** 归一化：全角转半角、英文小写、去掉空白与标点 */
export function normalizeKnowledgeKey(name: string): string {
  if (!name) return ''
  return name
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s·・\-—_/\\,，。.、:：;；!！?？"'“”‘’()（）[\]【】「」]+/g, '')
    .trim()
}

/** 归一到「同一个知识点」的键：在 normalizeKnowledgeKey 基础上去掉通用后缀 */
export function canonicalKnowledgeKey(name: string): string {
  let key = normalizeKnowledgeKey(name)
  let changed = true
  let guard = 0
  while (changed && guard < 6) {
    changed = false
    guard += 1
    for (const suffix of GENERIC_SUFFIXES) {
      if (key.length < suffix.length + MIN_CORE_LENGTH) continue
      if (!key.endsWith(suffix)) continue
      key = key.slice(0, -suffix.length)
      changed = true
      break
    }
  }
  return key
}

export interface KnowledgeGroup {
  subject: string
  /** 归一化键，同一学科内唯一 */
  key: string
  /** 展示名：组内最短的原始写法，读起来最干净 */
  name: string
  /** 组内全部记忆卡片，按复习次数从多到少 */
  members: StudyKnowledgeCard[]
  /** 代表卡片：复习次数最多的那张，复习时续在这张上 */
  anchor: StudyKnowledgeCard
  /** 0–1，取组内最好的一次掌握度 */
  mastery: number
  level: MasteryLevel
  /** 组内到期卡片数 */
  dueCount: number
  /** 组内最早的下次复习时间 */
  due?: string
  /** 组内累计复习次数 */
  reps: number
  /** 组内不同写法的数量，>1 说明被合并过 */
  variants: number
}

/**
 * 写入前先找「同一个知识点」的已有卡片：
 * 「分数加减」和「分数加减法」落到同一张卡上，复习进度才不会被拆开。
 */
export function findEquivalentCard(
  cards: StudyKnowledgeCard[] | undefined,
  input: { childId: string; subject: string; name: string }
): StudyKnowledgeCard | undefined {
  const subject = input.subject?.trim()
  const key = canonicalKnowledgeKey(input.name)
  if (!subject || !key) return undefined
  return cards?.find(
    (card) =>
      card.childId === input.childId &&
      card.subject === subject &&
      canonicalKnowledgeKey(card.name) === key
  )
}

/** 按学科 + 归一化名把记忆卡片分组；同一组的复习进度不再各自为战 */
export function groupKnowledgeCards(
  cards: StudyKnowledgeCard[],
  today?: string
): KnowledgeGroup[] {
  const map = new Map<string, StudyKnowledgeCard[]>()
  for (const card of cards) {
    const subject = card.subject?.trim()
    const name = card.name?.trim()
    if (!subject || !name) continue
    const groupKey = `${subject}\u0000${canonicalKnowledgeKey(name) || normalizeKnowledgeKey(name)}`
    const list = map.get(groupKey) ?? []
    list.push(card)
    map.set(groupKey, list)
  }

  const groups: KnowledgeGroup[] = []
  for (const [groupKey, members] of map) {
    const [subject, key] = groupKey.split('\u0000')
    const sorted = [...members].sort((a, b) => {
      if (b.reps !== a.reps) return b.reps - a.reps
      return (b.lastReview ?? '').localeCompare(a.lastReview ?? '')
    })
    const anchor = sorted[0]
    const display = sorted.reduce((best, item) => {
      if (item.name.length !== best.name.length) {
        return item.name.length < best.name.length ? item : best
      }
      return item.reps > best.reps ? item : best
    }, sorted[0])
    const mastery = Math.max(...sorted.map((item) => masteryOfCard(item)))
    const dueList = today ? sorted.filter((item) => isKnowledgeDue(item, today)) : []
    const dues = sorted
      .map((item) => item.due)
      .filter((due): due is string => Boolean(due))
      .sort()
    groups.push({
      subject,
      key,
      name: display.name.trim(),
      members: sorted,
      anchor,
      mastery,
      level: masteryLevel(mastery),
      dueCount: dueList.length,
      due: dues[0],
      reps: sorted.reduce((sum, item) => sum + item.reps, 0),
      variants: new Set(sorted.map((item) => item.name.trim())).size
    })
  }
  return groups
}

export interface SubjectKnowledgeHeat {  subject: string
  groups: KnowledgeGroup[]
  counts: { solid: number; ok: number; weak: number; total: number }
  /** 0–1，全部知识点的平均掌握度；没有知识点时为 null */
  average: number | null
}

export interface KnowledgeHeat {
  subjects: SubjectKnowledgeHeat[]
  counts: { solid: number; ok: number; weak: number; total: number }
  /** 被合并掉的不同写法数量，用于家长端提示「自动合并了 N 处写法」 */
  mergedVariants: number
}

function emptyCounts(): SubjectKnowledgeHeat['counts'] {
  return { solid: 0, ok: 0, weak: 0, total: 0 }
}

function countLevels(groups: KnowledgeGroup[]): SubjectKnowledgeHeat['counts'] {
  const counts = emptyCounts()
  for (const group of groups) {
    counts[group.level] += 1
    counts.total += 1
  }
  return counts
}

/**
 * 知识点热力：按学科分组，组内按「待巩固 → 基本掌握 → 扎实」排序，
 * 让家长一眼看到哪块是空的。
 */
export function buildKnowledgeHeat(
  cards: StudyKnowledgeCard[],
  options?: { today?: string; subject?: string }
): KnowledgeHeat {
  const groups = groupKnowledgeCards(cards, options?.today).filter(
    (group) => !options?.subject || group.subject === options.subject
  )
  const order = new Map<string, number>()
  const bySubject = new Map<string, KnowledgeGroup[]>()
  for (const group of groups) {
    if (!order.has(group.subject)) order.set(group.subject, order.size)
    const list = bySubject.get(group.subject) ?? []
    list.push(group)
    bySubject.set(group.subject, list)
  }
  const rank: Record<MasteryLevel, number> = { weak: 0, ok: 1, solid: 2 }
  const subjects: SubjectKnowledgeHeat[] = Array.from(bySubject.entries()).map(
    ([subject, list]) => {
      const sorted = [...list].sort((a, b) => {
        if (rank[a.level] !== rank[b.level]) return rank[a.level] - rank[b.level]
        if (b.dueCount !== a.dueCount) return b.dueCount - a.dueCount
        return a.name.localeCompare(b.name, 'zh-Hans-CN')
      })
      const average =
        sorted.length > 0
          ? sorted.reduce((sum, group) => sum + group.mastery, 0) / sorted.length
          : null
      return { subject, groups: sorted, counts: countLevels(sorted), average }
    }
  )
  subjects.sort((a, b) => (order.get(a.subject) ?? 0) - (order.get(b.subject) ?? 0))

  const counts = emptyCounts()
  let mergedVariants = 0
  for (const subject of subjects) {
    counts.solid += subject.counts.solid
    counts.ok += subject.counts.ok
    counts.weak += subject.counts.weak
    counts.total += subject.counts.total
    for (const group of subject.groups) mergedVariants += Math.max(0, group.variants - 1)
  }
  return { subjects, counts, mergedVariants }
}
