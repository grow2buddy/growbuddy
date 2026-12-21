import type { ReciteAttempt, ReciteRecording } from './speech'
import { floorReciteScore, RECITE_PASS_SCORE } from './recite-score'

/**
 * 古诗复背排期。
 *
 * 记忆靠间隔，不靠一口气刷完：一首诗第一次背过之后，
 * 第 1、3、7、14、30 天各复背一次，之后每 30 天一回。
 * 复背时只要有一次没过，就当作「又忘了」，当天重新排进队列。
 */
export const RECITE_REVIEW_INTERVALS = [1, 3, 7, 14, 30] as const

export interface ReciteReviewItem {
  childId: string
  stageId: string
  stageTitle: string
  poemTitle: string
  /** 最近一次通过的时间（ISO） */
  lastPassAt: string
  /** 累计通过次数 */
  passCount: number
  /** 这次该复背的日期 YYYY-MM-DD */
  dueDate: string
  /** 逾期天数：0 表示正好今天到期 */
  overdueDays: number
  /** 最近一次得分 */
  score: number
  /** 通过之后又没过的时间（有值说明刚忘过，优先复背） */
  lastFailAt?: string
}

/** YYYY-MM-DD 加减天数，按 UTC 计算，避开时区与夏令时 */
export function addDaysKey(date: string, days: number): string {
  const [year, month, day] = date.split('-').map((part) => Number(part))
  if (!year || !month || !day) return date
  const at = new Date(Date.UTC(year, month - 1, day))
  at.setUTCDate(at.getUTCDate() + days)
  return at.toISOString().slice(0, 10)
}

/** to - from 的天数差（YYYY-MM-DD），to 更晚为正 */
export function diffDaysKey(from: string, to: string): number {
  const parse = (date: string): number => {
    const [year, month, day] = date.split('-').map((part) => Number(part))
    return Date.UTC(year || 1970, (month || 1) - 1, day || 1)
  }
  return Math.round((parse(to) - parse(from)) / 86_400_000)
}

/** 第 n 次通过之后隔几天复背（n 从 1 开始） */
export function reviewIntervalOf(passCount: number): number {
  const index = Math.min(Math.max(1, passCount), RECITE_REVIEW_INTERVALS.length) - 1
  return RECITE_REVIEW_INTERVALS[index]
}

function dateKeyOf(iso: string): string {
  return iso.slice(0, 10)
}

/**
 * 算出今天（含逾期）该复背的诗。
 * 只看已经背过（至少通过一次）的关卡；没过的不算「复背」，由最近成绩区块提示。
 *
 * 分组按「诗名」而不是关卡 id：电脑端记的是关卡 id、手机归档里记的是诗名，
 * 只有诗名在两端一致，同一首诗才不会在队列里出现两次；长诗分段背完也算同一首。
 */
export function dueReciteReviews(
  attempts: ReciteAttempt[] | undefined,
  today: string,
  childId?: string
): ReciteReviewItem[] {
  const groups = new Map<string, ReciteAttempt[]>()
  for (const attempt of attempts ?? []) {
    if (childId && attempt.childId !== childId) continue
    if (!attempt.stageId) continue
    const title = (attempt.poemTitle || attempt.stageTitle || attempt.stageId).trim()
    const key = `${attempt.childId}::${title || attempt.stageId}`
    const list = groups.get(key)
    if (list) list.push(attempt)
    else groups.set(key, [attempt])
  }

  const items: ReciteReviewItem[] = []
  for (const list of groups.values()) {
    const ordered = [...list].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    const passes = ordered.filter((item) => item.pass)
    if (passes.length === 0) continue
    const lastPass = passes[passes.length - 1]
    const lastPassAt = lastPass.at
    const passCount = passes.length
    const afterPass = ordered.filter((item) => item.at > lastPassAt && !item.pass)
    const lastFail = afterPass[afterPass.length - 1]
    const interval = reviewIntervalOf(passCount)
    const scheduled = addDaysKey(dateKeyOf(lastPassAt), interval)
    const dueDate = lastFail ? dateKeyOf(lastFail.at) : scheduled
    const overdueDays = diffDaysKey(dueDate, today)
    if (overdueDays < 0) continue
    items.push({
      childId: lastPass.childId,
      stageId: lastPass.stageId,
      stageTitle: lastPass.stageTitle,
      poemTitle: lastPass.poemTitle || lastPass.stageTitle,
      lastPassAt,
      passCount,
      dueDate,
      overdueDays,
      score: lastPass.score,
      ...(lastFail ? { lastFailAt: lastFail.at } : {})
    })
  }

  return items.sort((a, b) =>
    b.overdueDays === a.overdueDays ? a.score - b.score : b.overdueDays - a.overdueDays
  )
}

/** 某个孩子最近的背诵概况：家长端头部一行摘要 */
export function reciteSummary(
  attempts: ReciteAttempt[] | undefined,
  childId?: string
): { total: number; passed: number; average: number; lastAt?: string } {
  const list = (attempts ?? []).filter((item) => !childId || item.childId === childId)
  if (list.length === 0) return { total: 0, passed: 0, average: 0 }
  const passed = list.filter((item) => item.pass)
  const average = Math.round(list.reduce((sum, item) => sum + item.score, 0) / list.length)
  const lastAt = list.reduce((latest, item) => (item.at > latest ? item.at : latest), list[0].at)
  return { total: list.length, passed: passed.length, average, lastAt }
}

/**
 * 把服务端的一条背诵录音归档转成本地成绩。
 *
 * 手机 / 平板的成绩只存在那台设备的 localStorage 里，归档里却带着分数、
 * 孩子和诗名；家长端打开时按 recordingId 去重写回本地，成绩才不会换设备就丢。
 * 没评分、没有孩子归属的归档无法挂到孩子名下，直接跳过。
 */
export function recordingToAttempt(
  item: ReciteRecording,
  fallbackChildId?: string | null,
  now = new Date().toISOString()
): ReciteAttempt | null {
  if (typeof item.score !== 'number' || !Number.isFinite(item.score)) return null
  const childId = item.childId || fallbackChildId
  if (!childId || !item.id) return null
  const at = item.createdAt || now
  const score = floorReciteScore(item.score)
  const passScore =
    typeof item.passScore === 'number' && Number.isFinite(item.passScore)
      ? Math.max(0, Math.min(100, item.passScore))
      : RECITE_PASS_SCORE
  // 只有真正缺少 pass 的历史记录才按分数兜底；明确的 false 不能被高分覆盖。
  const markedPass = (item as { pass?: unknown }).pass
  const title = item.title || (item.refText || '').slice(0, 12)
  return {
    id: `recite_archive_${item.id}`,
    childId,
    epicId: 'poetry',
    stageId: item.poemId || `archive_${item.id}`,
    stageTitle: item.title || '古诗背诵',
    poemTitle: title,
    date: at.slice(0, 10),
    at,
    score,
    accuracy: 0,
    fluency: 0,
    completion: 0,
    pass: typeof markedPass === 'boolean' ? markedPass : score >= passScore,
    passScore,
    attempts: 1,
    missCount: 0,
    misses: [],
    missDetails: [],
    recordingId: item.id,
    provider: 'archive',
    source: 'archive',
    createdAt: now
  }
}
