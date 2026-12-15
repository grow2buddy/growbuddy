import type { SoeWordScore } from './client.js'

/**
 * 把腾讯云 SOE 的字级结果收敛成「这一遍到底算不算过」。
 *
 * 实测数据的教训（望庐山瀑布 89 分被判不过关，家长回听觉得没背错）：
 * - 引擎对「没对齐上」的字回 `PronAccuracy = -1` + `MatchTag = 3`，这在 SOE 里是
 *   「这个位置没评出来」，不是「发音得 0 分」。早先按 0 分计入均分，等于让 2 个字的
 *   引擎噪声把 26 个 95 分以上的字拖成 88.97，再一刀压到 89，家长和孩子都不认。
 * - 声调根本没参与评分（`Tone.Valid = false`），所以 87、88 这类分不是「读错了」，
 *   只是音准偏了一点，不该和真正的错字混在一起。
 *
 * 现在的口径：
 * - 「没评出来」单独计数，既不算对也不算错，不进均分分母；
 * - 均分只统计真的评出分的字，错字按 0 分计入分母（错了就该扣分）；
 * - 真读错的字必须为 0，未评出 ≤ 20%，完整度 ≥ 70% 才允许过，否则把分数压到过关线下。
 *   真错字没有留「5% 容错」的余地：一旦留，就会出现「分数过线、明细里却挂着读错的字」，
 *   这正是以前孩子和家长都不认的那种画面。
 */

const HAN_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff]/

/** 0 正常，1 增读，2 漏读，3 错读，4 未录入 */
const TAG_DELETED = 2
const TAG_REPLACED = 3
const TAG_MISSED = 4

/** 低于这个分才算真的读错，60–84 只提示音准 */
export const RECITE_WRONG_ACCURACY = 60
/** 低于这个分才列出来提醒，85 分以上在引擎口径里已经算读得不错 */
export const RECITE_WEAK_ACCURACY = 85
/** 完整度低于这个值说明有大段没背，分数再高也不算过 */
export const RECITE_MIN_COMPLETION = 0.7
/** 未评出的字超过这个比例，说明录音没录全 / 环境太吵，不能算过 */
export const RECITE_UNCLEAR_RATIO = 0.2

export interface ReciteScoreSummary {
  /** 参与统计的汉字数 */
  count: number
  /** 真的评出分的字数（均分分母） */
  scored: number
  /** 有效字均分：错字按 0 分计入分母，未评出的字不计入 */
  average: number
  /** 真的读错：漏读 / 未录入 / 替换且分数低于及格线 */
  mistakes: number
  /** 引擎没给出分（PronAccuracy = -1），不算对也不算错 */
  unclear: number
  /** 读出来了但音准偏（60–84 分），不阻断过关 */
  weak: number
}

export function isHanWord(word: string): boolean {
  return HAN_CHAR.test(word)
}

/** 原文里真正要背的汉字数，用来发现「words 比原文多/少」这类异常 */
export function countHanChars(text: string): number {
  return Array.from(text).filter((char) => HAN_CHAR.test(char)).length
}

/** 这个字到底算错、算没评出来，还是只是音准偏 */
export function classifyWord(item: SoeWordScore): 'ok' | 'wrong' | 'unclear' | 'weak' {
  const accuracy = Number.isFinite(item.accuracy) ? item.accuracy : 0
  const tag = item.matchTag ?? 0
  // 漏读是孩子真的没背这句，引擎给不给分都算错，必须排在 -1 判断前面
  if (tag === TAG_DELETED) return 'wrong'
  // -1 是引擎「没评出分」，不是分数低，既不算对也不算错
  if (accuracy < 0) return 'unclear'
  if (tag === TAG_REPLACED || tag === TAG_MISSED) {
    return accuracy < RECITE_WRONG_ACCURACY ? 'wrong' : 'weak'
  }
  if (tag !== 0) return 'wrong'
  if (accuracy < RECITE_WRONG_ACCURACY) return 'wrong'
  if (accuracy < RECITE_WEAK_ACCURACY) return 'weak'
  return 'ok'
}

export function summarizeRecite(words: SoeWordScore[] | undefined): ReciteScoreSummary | null {
  const list = (words ?? []).filter((item) => isHanWord(item.word ?? ''))
  if (list.length === 0) return null

  let sum = 0
  let scored = 0
  let mistakes = 0
  let unclear = 0
  let weak = 0
  for (const item of list) {
    const kind = classifyWord(item)
    if (kind === 'unclear') {
      unclear += 1
      continue
    }
    // 未评出的字不进分母；错字进分母但得 0 分，其余按真实分数累加
    scored += 1
    if (kind === 'wrong') mistakes += 1
    else sum += Math.max(0, Math.min(100, item.accuracy))
    if (kind === 'weak') weak += 1
  }

  return {
    count: list.length,
    scored,
    average: scored > 0 ? sum / scored : 0,
    mistakes,
    unclear,
    weak
  }
}

export interface ReciteVerdict {
  /** 最终展示分：不超过字级均分 */
  score: number
  /** 展示用准确度，与明细同一口径 */
  accuracy: number
  pass: boolean
  /** 真的读错的字数 */
  mistakes: number
  /** 引擎没评出来的字数 */
  unclear: number
  /** 音准偏差的字数 */
  weak: number
  /** 不过关的原因，客户端照着说人话 */
  reason: 'pass' | 'mistakes' | 'unclear' | 'completion' | 'score' | 'empty'
}

/**
 * 收口一条测评结果。
 * 展示分不高于字级均分；读错超量、没评出的字太多、完整度太低都判不过。
 */
export function finalizeRecite(options: {
  suggestedScore: number
  accuracy: number
  completion: number
  summary: ReciteScoreSummary | null
  passScore: number
}): ReciteVerdict {
  const { summary, passScore } = options
  const count = summary?.count ?? 0
  const mistakes = summary?.mistakes ?? 0
  const unclear = summary?.unclear ?? 0
  const weak = summary?.weak ?? 0

  // 没有字级明细时退回引擎建议分，至少不会因为解析失败把孩子判成 0 分
  const charAverage = summary && summary.scored > 0 ? summary.average : options.suggestedScore
  let score = Math.min(options.suggestedScore || charAverage, charAverage)

  let reason: ReciteVerdict['reason'] = 'pass'
  if (!summary) {
    reason = score >= passScore && options.completion >= RECITE_MIN_COMPLETION ? 'pass' : 'empty'
  } else if (mistakes > 0) {
    // 真的念错一个字就不过：屏幕上的分数过线，必须等于每个字都背对了
    reason = 'mistakes'
  } else if (count > 0 && unclear > count * RECITE_UNCLEAR_RATIO) {
    reason = 'unclear'
  } else if (options.completion < RECITE_MIN_COMPLETION) {
    reason = 'completion'
  } else if (score < passScore) {
    reason = 'score'
  }

  // 错字 / 没评出的字超量时把分数压到过关线下，避免「分数过线却没背对」
  if (reason === 'mistakes' || reason === 'unclear') {
    score = Math.min(score, Math.max(0, passScore - 1))
  }

  // 没有字级明细时退回引擎给的准确度，别把建议分当成准确度展示
  const shownAccuracy = summary && summary.scored > 0 ? charAverage : options.accuracy

  return {
    score: Math.round(Math.max(0, score) * 10) / 10,
    accuracy: Math.round(Math.max(0, shownAccuracy) * 10) / 10,
    pass: reason === 'pass',
    mistakes,
    unclear,
    weak,
    reason
  }
}
