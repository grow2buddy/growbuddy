import type { SoeWordScore } from './client.js'

/**
 * 把腾讯云 SOE 的字级结果收敛成「这一遍到底算不算过」。
 *
 * 背景：SOE 的 SuggestedScore 是综合建议分，受 score_coeff 影响，通常比字级分高，
 * 于是会出现「总 95 分、明细里却有 0 分的字」这种自相矛盾的画面。这里改成：
 * - 展示分不高于字级平均（漏读/错读按 0 分计入），分数和明细永远对得上；
 * - 只要有一个字漏读、错读或没录进来，这一遍就不算过，无论总分多少。
 */

const HAN_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff]/

/** 0 正常，1 增读，2 漏读，3 错读，4 未录入 */
const TAG_DELETED = 2
const TAG_REPLACED = 3
const TAG_MISSED = 4

export interface ReciteScoreSummary {
  /** 参与统计的汉字数 */
  count: number
  /** 字级平均分：漏读 / 错读 / 未录入按 0 分计入 */
  average: number
  /** 漏读 + 错读 + 未录入的字数，大于 0 就不能过关 */
  blocking: number
  /** 分数低于过关线但读出来了的字数，不阻断过关 */
  weak: number
}

export function isHanWord(word: string): boolean {
  return HAN_CHAR.test(word)
}

/** 原文里真正要背的汉字数，用来发现「words 比原文多/少」这类异常 */
export function countHanChars(text: string): number {
  return Array.from(text).filter((char) => HAN_CHAR.test(char)).length
}

export function summarizeRecite(
  words: SoeWordScore[] | undefined,
  passScore: number
): ReciteScoreSummary | null {  const list = (words ?? []).filter((item) => isHanWord(item.word ?? ''))
  if (list.length === 0) return null

  let sum = 0
  let blocking = 0
  let weak = 0
  for (const item of list) {
    const accuracy = Number.isFinite(item.accuracy) ? item.accuracy : 0
    const tag = item.matchTag ?? 0
    const broken =
      tag === TAG_DELETED || tag === TAG_REPLACED || tag === TAG_MISSED || tag !== 0 || accuracy < 0
    if (broken) {
      blocking += 1
      continue
    }
    if (accuracy < passScore) weak += 1
    sum += Math.max(0, accuracy)
  }

  return {
    count: list.length,
    average: sum / list.length,
    blocking,
    weak
  }
}

/** 完整度低于这个值说明有大段没背，分数再高也不算过 */
export const RECITE_MIN_COMPLETION = 0.7

export interface ReciteVerdict {
  /** 最终展示分：不低于字级均分口径，且不会「有错字却过线」 */
  score: number
  /** 展示用准确度，与明细同一口径 */
  accuracy: number
  pass: boolean
  blocking: number
  weak: number
}

/**
 * 收口一条测评结果。
 * 两条铁律：① 展示分不高于字级均分；② 只要有一个字漏读 / 错读，
 * 分数就压在过关线以下，保证「屏幕上的分数过线 = 真的每个字都背对了」。
 */
export function finalizeRecite(options: {
  suggestedScore: number
  accuracy: number
  completion: number
  summary: ReciteScoreSummary | null
  passScore: number
}): ReciteVerdict {
  const { summary, passScore } = options
  const blocking = summary?.blocking ?? 0
  const charAverage = summary?.average ?? options.suggestedScore
  let score = Math.min(options.suggestedScore, charAverage)
  if (blocking > 0) score = Math.min(score, Math.max(0, passScore - 1))
  const accuracy = summary ? charAverage : options.accuracy
  const pass = score >= passScore && options.completion >= RECITE_MIN_COMPLETION
  return {
    score: Math.round(Math.max(0, score) * 10) / 10,
    accuracy: Math.round(Math.max(0, accuracy) * 10) / 10,
    pass,
    blocking,
    weak: summary?.weak ?? 0
  }
}
