/**
 * 古诗背诵唯一的逐字分类与评分口径。
 *
 * 服务端用它决定分数和过关，客户端用它生成错字明细；两边不得再各自
 * 根据分数猜测 pass。分数始终保留真实水平，是否过关由 pass 独立表达。
 */

const HAN_CHAR = /[\u3400-\u4dbf\u4e00-\u9fff]/

/** 0 正常，1 增读，2 漏读，3 错读，4 未录入 */
const TAG_DELETED = 2
const TAG_REPLACED = 3
const TAG_MISSED = 4

/** 脱稿背诵默认过关线：90 分（含） */
export const RECITE_PASS_SCORE = 90
/** 家长可调的过关线范围：低于 60 分等于白背，高于 100 分无意义 */
export const RECITE_PASS_MIN = 60
export const RECITE_PASS_MAX = 100

/**
 * 家长设置的过关线：必须落在 60–100 的整数上，非法值退回 90。
 * 桌面端、手机端、服务端都走这一个口径，避免三处各自夹取。
 */
export function resolveRecitePassScore(value?: number | null): number {
  // null / undefined 是「没设置」，不是 0 分，必须先挡掉再转数字
  if (value === null || value === undefined) return RECITE_PASS_SCORE
  const score = Number(value)
  if (!Number.isFinite(score)) return RECITE_PASS_SCORE
  return Math.round(Math.min(RECITE_PASS_MAX, Math.max(RECITE_PASS_MIN, score)))
}
/** 正常对齐的字低于这个分才算读错，60–84 只提示音准 */
export const RECITE_WRONG_ACCURACY = 60
/** 正常对齐的字低于这个分才列出音准提醒 */
export const RECITE_WEAK_ACCURACY = 85
/** 完整度低于这个值说明有大段没背 */
export const RECITE_MIN_COMPLETION = 0.7
/** 未评出的汉字超过这个比例，说明录音不完整或环境太吵 */
export const RECITE_UNCLEAR_RATIO = 0.2

export interface ReciteWordScore {
  word: string
  accuracy: number
  matchTag?: number
}

export type ReciteWordKind = 'ok' | 'wrong' | 'unclear' | 'weak'

export function isHanWord(word: string): boolean {
  return HAN_CHAR.test(word)
}

/** 多字 Word 必须展开计数，不能让一个词组和一个字占相同权重。 */
export function countHanChars(text: string): number {
  return Array.from(text).filter((char) => HAN_CHAR.test(char)).length
}

export function classifyReciteWord(
  item: ReciteWordScore,
  weakAccuracy = RECITE_WEAK_ACCURACY
): ReciteWordKind {
  const accuracy = Number.isFinite(item.accuracy) ? item.accuracy : 0
  const tag = item.matchTag ?? 0
  // 漏读是确定的文本缺失，即使引擎给 -1 也不能改成「没听清」。
  if (tag === TAG_DELETED) return 'wrong'
  // 实测错读位置也可能返回 -1，这只代表引擎没评出来，不给孩子记错。
  if (accuracy < 0) return 'unclear'
  // 已经对齐为错读 / 未录入时，发音再像也不能抵消文本错误。
  if (tag === TAG_REPLACED || tag === TAG_MISSED) return 'wrong'
  if (tag !== 0) return 'wrong'
  if (accuracy < RECITE_WRONG_ACCURACY) return 'wrong'
  if (accuracy < weakAccuracy) return 'weak'
  return 'ok'
}

export interface ReciteScoreSummary {
  /** 参与统计的汉字数 */
  count: number
  /** 真正评出分的汉字数（均分分母） */
  scored: number
  /** 按汉字加权的均分：错字按 0 分，未评出不进分母 */
  average: number
  mistakes: number
  unclear: number
  weak: number
}

export function summarizeRecite(words: ReciteWordScore[] | undefined): ReciteScoreSummary | null {
  let count = 0
  let sum = 0
  let scored = 0
  let mistakes = 0
  let unclear = 0
  let weak = 0

  for (const item of words ?? []) {
    const size = countHanChars(item.word ?? '')
    if (size === 0) continue
    const kind = classifyReciteWord(item)
    count += size
    if (kind === 'unclear') {
      unclear += size
      continue
    }
    scored += size
    if (kind === 'wrong') mistakes += size
    else sum += Math.max(0, Math.min(100, item.accuracy)) * size
    if (kind === 'weak') weak += size
  }

  if (count === 0) return null
  return { count, scored, average: scored > 0 ? sum / scored : 0, mistakes, unclear, weak }
}

/** 向下保留一位小数，89.96 不会显示成 90 却仍判不过。 */
export function floorReciteScore(value: number): number {
  if (!Number.isFinite(value)) return 0
  const clamped = Math.max(0, Math.min(100, value))
  return Math.floor((clamped + Number.EPSILON) * 10) / 10
}

export function formatReciteScore(value: number | null | undefined): string {
  const score = floorReciteScore(typeof value === 'number' ? value : 0)
  return Number.isInteger(score) ? String(score) : score.toFixed(1)
}

export interface ReciteVerdict {
  /** 真实展示分，不因不过关而人为压到过关线下 */
  score: number
  accuracy: number
  pass: boolean
  mistakes: number
  unclear: number
  weak: number
  reason: 'pass' | 'mistakes' | 'unclear' | 'completion' | 'score' | 'empty'
}

export function finalizeRecite(options: {
  suggestedScore: number
  accuracy: number
  completion: number
  summary: ReciteScoreSummary | null
  passScore: number
}): ReciteVerdict {
  const { summary } = options
  const count = summary?.count ?? 0
  const mistakes = summary?.mistakes ?? 0
  const unclear = summary?.unclear ?? 0
  const weak = summary?.weak ?? 0
  const suggested = Number.isFinite(options.suggestedScore) ? options.suggestedScore : 0
  const passScore = Number.isFinite(options.passScore)
    ? Math.max(0, Math.min(100, options.passScore))
    : RECITE_PASS_SCORE

  // 没有字级明细时退回引擎建议分；明确的 0 分不能再被字级均分替换。
  const charAverage = summary && summary.scored > 0 ? summary.average : suggested
  const score = floorReciteScore(Math.min(suggested, charAverage))

  let reason: ReciteVerdict['reason'] = 'pass'
  if (!summary) {
    reason = score >= passScore && options.completion >= RECITE_MIN_COMPLETION ? 'pass' : 'empty'
  } else if (mistakes > 0) {
    reason = 'mistakes'
  } else if (count > 0 && unclear > count * RECITE_UNCLEAR_RATIO) {
    reason = 'unclear'
  } else if (options.completion < RECITE_MIN_COMPLETION) {
    reason = 'completion'
  } else if (score < passScore) {
    reason = 'score'
  }

  const shownAccuracy = summary && summary.scored > 0 ? charAverage : options.accuracy
  return {
    score,
    accuracy: floorReciteScore(shownAccuracy),
    pass: reason === 'pass',
    mistakes,
    unclear,
    weak,
    reason
  }
}
