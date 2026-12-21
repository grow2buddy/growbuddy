import {
  classifyReciteWord,
  countHanChars,
  floorReciteScore,
  formatReciteScore,
  isHanWord,
  RECITE_PASS_SCORE,
  RECITE_WEAK_ACCURACY
} from './recite-score'

export {
  floorReciteScore,
  formatReciteScore,
  RECITE_PASS_MAX,
  RECITE_PASS_MIN,
  RECITE_PASS_SCORE,
  RECITE_WEAK_ACCURACY,
  RECITE_WRONG_ACCURACY,
  resolveRecitePassScore
} from './recite-score'

/**
 * 史诗「脱稿背诵」语音评测（腾讯云智聆 SOE）的公共契约。
 *
 * 客户端只把 16k / 16bit / 单声道 WAV 录音和原文交给服务端，
 * 由服务端持有密钥调用 SOE，再把评分回传；客户端永远不接触 SecretId / SecretKey。
 */

export const RECITE_PROVIDER = 'tencent-soe' as const

export interface SpeechWordScore {
  word: string
  /** 该字的准确度 0–100 */
  accuracy: number
  /** 0 正常；其它值代表漏读 / 多读 / 替换 */
  matchTag?: number
}

export interface SpeechStatus {
  ok: boolean
  enabled: boolean
  /** 服务端是否已经填了密钥 */
  configured?: boolean
  passScore: number
  maxSeconds: number
  scoreCoeff?: number
  provider?: string
  /** 服务端是否会把录音存档（家长可以重听） */
  archive?: boolean
  /** 客户端展示用：为什么现在不能自动测评 */
  error?: string
}

export interface SpeechEvaluateInput {
  /** 被评测的诗文（整首，最多 120 字） */
  refText: string
  /** 16k / 16bit / 单声道 WAV，base64（不带 data: 前缀也可以） */
  audio: string
  /** 1 句子模式 / 2 段落模式（默认） */
  evalMode?: 1 | 2
  /** 覆盖服务端默认过关线 */
  passScore?: number
  sessionId?: string
  /** 存档用的诗名，家长重听时显示 */
  title?: string
  /** 存档用的诗词编号（30 首内置诗用 id，长诗用关卡 id） */
  poemId?: string
  /** 这一段是谁背的：手机端切孩子后，背诵记录和录音都要按孩子分开 */
  childId?: string
  /** 孩子名字，存档后家长重听时直接看名字，不用再对 id */
  childName?: string
}

/** 服务端存下来的一条背诵录音 */
export interface ReciteRecording {
  id: string
  /** 哪台设备背的，家长端用来区分手机 / 平板 / 电脑 */
  deviceId: string
  deviceName?: string | null
  /** 哪个孩子背的（老录音没有这个字段，家长端会显示成「家人」） */
  childId?: string | null
  childName?: string | null
  /** 诗名 */
  title?: string | null
  poemId?: string | null
  /** 原文（没有诗名时兜底显示） */
  refText: string
  score?: number | null
  /** 本次评测实际使用的过关线；旧归档为空时按 90 兼容 */
  passScore?: number | null
  pass: boolean
  /** 录音时长（毫秒） */
  durationMs?: number | null
  size: number
  createdAt: string
}

export interface SpeechEvaluateResult {
  ok: boolean
  provider?: string
  /** 最终得分 0–100；真实分与是否过关分开表达，不为判负人为压分 */
  score?: number
  /** 腾讯云原始建议分，仅用于排查，界面不展示 */
  suggestedScore?: number
  /** 准确度 0–100 */
  accuracy?: number
  /** 流利度 0–1 */
  fluency?: number
  /** 完整度 0–1（大段漏背会明显下降） */
  completion?: number
  /** 分数达到过关线、完整度 ≥ 0.7，且没有任何漏读 / 错读的字才算过关 */
  pass?: boolean
  passScore?: number
  /** 漏读 + 读错的字数，超过允许值就不过关 */
  missCount?: number
  /** 引擎没评出来（PronAccuracy = -1）的字数：不算错，但要提示再念清楚 */
  unclearCount?: number
  /** 读出来了但音准偏的字数，不阻断过关 */
  weakCount?: number
  /** 不过关的原因，客户端照着说人话 */
  reason?: 'pass' | 'mistakes' | 'unclear' | 'completion' | 'score' | 'empty'
  sessionId?: string
  requestId?: string | null
  words?: SpeechWordScore[]
  /** 这次录音已经存档时给的编号，客户端凭它回放 */
  recordingId?: string | null
  code?: string
  error?: string
  retryable?: boolean
}

/** 单次最多列多少个错字，防止长诗把界面撑爆 */
export const RECITE_MAX_MISSES = 20

/**
 * 一个字具体怎么了：
 * - missing 没背出来 / 漏了这一句
 * - wrong 真的念错了（分数低于 60）
 * - unclear 引擎没听清、没评出来（不是孩子的错）
 * - weak 念出来了，只是音准偏了一点
 */
export type ReciteMissKind = 'missing' | 'wrong' | 'unclear' | 'weak'

/** 一个字具体错在哪：漏了、读错了，还是读得不够准 */
export interface ReciteMiss {
  word: string
  /** 这个字在原文里的序号（0 起；定位不到时为 -1） */
  index: number
  kind: ReciteMissKind
  /** 该字得分 0–100 */
  accuracy: number
  /** 原文里前后各两个字，方便孩子找到位置 */
  context: string
}

/** 一次背诵测评在关卡记录里的留痕，供收星页与家长端回看 */
export interface EpicReciteRecord {
  at: string
  score: number
  accuracy: number
  fluency: number
  completion: number
  pass: boolean
  passScore: number
  provider: string
  /** 第几次录音（同一关内累加） */
  attempts: number
  /** 没背出来 / 背错的字，最多 20 个 */
  misses?: string[]
  /** 错字明细：哪句里的哪个字、错在哪、多少分 */
  missDetails?: ReciteMiss[]
}

/**
 * 一次脱稿背诵评测的独立留痕。
 *
 * 以前只有「整关收星」时把最后一次结果写进 epic_stage_records.recite，
 * 没过的尝试、手机端背的成绩都不会落库，家长看不到趋势、复背也没有依据。
 * 这里每次评测（无论过没过）都记一条，按 childId + stageId 汇总即可得到复习节奏。
 */
export interface ReciteAttempt {
  id: string
  childId: string
  epicId: string
  stageId: string
  stageTitle: string
  /** 诗名；长诗分段时带「第 N 段」 */
  poemTitle: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  at: string
  score: number
  accuracy: number
  fluency: number
  completion: number
  pass: boolean
  passScore: number
  /** 本关第几次录音 */
  attempts: number
  missCount: number
  misses: string[]
  missDetails: ReciteMiss[]
  /** 服务端存档编号，家长端可凭它回放 */
  recordingId?: string | null
  provider: string
  /** desktop = 电脑端实时评测；archive = 从服务端录音归档回溯（手机/平板背的） */
  source: 'desktop' | 'archive'
  createdAt: string
}

/**
 * 逐字挑出没背准的地方，带原文位置和上下文。
 * 分类直接复用服务端评分口径，避免总分判错、明细却只说音准。
 */
export function reciteMissDetails(
  result: SpeechEvaluateResult,
  refText = '',
  minAccuracy = RECITE_WEAK_ACCURACY
): ReciteMiss[] {
  const words = result.words ?? []
  const chars = refText ? Array.from(refText).filter(isHanWord) : []
  // 错误词可能一次包含多个字，拼成整串再按字符串位置查找才能命中
  const plainRef = chars.join('')
  const misses: ReciteMiss[] = []
  const seen = new Set<string>()
  let cursor = 0

  for (const item of words) {
    const word = (item.word ?? '').trim()
    // 「*」这类增读占位项在原文里没有对应字，留着只会显示成「* 读错 0 分」
    if (!word || !isHanWord(word)) continue
    const plainWord = Array.from(word).filter(isHanWord).join('')

    // words 与原文顺序一致，用游标往后找，避免「明月」重复出现时都定位到第一个
    let index = -1
    if (plainRef) {
      const found = plainRef.indexOf(plainWord, cursor)
      if (found >= 0) {
        index = found
        cursor = found + plainWord.length
      }
    }

    const accuracy = Number.isFinite(item.accuracy) ? item.accuracy : 0
    const tag = item.matchTag ?? 0
    const classified = classifyReciteWord(item, minAccuracy)
    const kind: ReciteMissKind | null =
      tag === 2 ? 'missing' : classified === 'ok' ? null : classified
    if (!kind) continue

    const key = `${word}@${index}`
    if (seen.has(key)) continue
    seen.add(key)

    const context =
      index >= 0
        ? chars.slice(Math.max(0, index - 2), Math.min(chars.length, index + 3)).join('')
        : ''
    // 分数向下取整：89.6 分要显示 89，否则会出现「90 分却没背准」的自相矛盾
    const shown = Number.isFinite(accuracy) && accuracy > 0 ? Math.floor(accuracy) : 0
    misses.push({ word, index, kind, accuracy: shown, context })
    if (misses.length >= RECITE_MAX_MISSES) break
  }
  return misses
}

/** 从测评结果里挑出漏读 / 错读的字，给「再背一次」的针对性提示 */
export function reciteMisses(
  result: SpeechEvaluateResult,
  refText = '',
  minAccuracy = RECITE_WEAK_ACCURACY
): string[] {
  return reciteMissDetails(result, refText, minAccuracy)
    .map((item) => item.word)
    .slice(0, RECITE_MAX_MISSES)
}

/** 错字类型的中文说法 */
export function reciteMissLabel(kind: ReciteMissKind): string {
  if (kind === 'missing') return '漏了'
  if (kind === 'wrong') return '读错'
  if (kind === 'unclear') return '没听清'
  return '音准'
}

/**
 * 老版本把增读的「*」占位项也存进了历史记录，回看时会出现「* 读错」。
 * 展示前统一过一遍，只留真正的汉字。
 */
export function sanitizeMissDetails(list: ReciteMiss[] | undefined | null): ReciteMiss[] {
  return (list ?? []).filter((miss) => Boolean(miss?.word) && isHanWord(miss.word))
}

/**
 * 没过关时说人话：先分清是「念错了」还是「没听清」，
 * 孩子照着这句话就知道该练什么，家长也不会以为系统在乱扣分。
 *
 * 音准的那几条（weak）也要在标题里交代一句：明细把没听清、音准一起列出来，
 * 标题只说「2 个字没背对」却列 5 条，孩子和家长都会以为又乱判了。
 */
export function reciteFailText(result: SpeechEvaluateResult): string {
  const wrong = result.missCount ?? 0
  const unclear = result.unclearCount ?? 0
  const weak = result.weakCount ?? 0
  if (wrong > 0 || unclear > 0) {
    const parts: string[] = []
    if (wrong > 0) parts.push(`${wrong} 个字没背对`)
    if (unclear > 0) parts.push(`${unclear} 个字没听清`)
    if (weak > 0) parts.push(`另有 ${weak} 处音准偏`)
    return parts.join('，')
  }
  if (result.reason === 'completion') return '有句子没背完'
  if (weak > 0) {
    return `${weak} 处音准偏低，差一点到 ${result.passScore ?? RECITE_PASS_SCORE} 分`
  }
  return `分数还差一点（这次 ${formatReciteScore(result.score)} 分）`
}

/** 单次评测最多 120 字（SOE 段落模式），留一点余量给标点 */
export const RECITE_SEGMENT_CHARS = 110

/**
 * 长诗（如《木兰诗》《琵琶行》）超过一次评测上限，按句切成若干段，
 * 每段不超过 110 字，孩子一段一段背、一段一段打分。
 */
export function splitPoemSegments(lines: string[], maxChars = RECITE_SEGMENT_CHARS): string[] {
  const cleaned = lines.map((line) => line.replace(/\s+/g, '')).filter(Boolean)
  if (!cleaned.length) return []
  const segments: string[] = []
  let current = ''
  const push = (): void => {
    if (current) segments.push(current)
    current = ''
  }
  for (const line of cleaned) {
    if (line.length > maxChars) {
      push()
      for (let index = 0; index < line.length; index += maxChars) {
        segments.push(line.slice(index, index + maxChars))
      }
      continue
    }
    if (current.length + line.length > maxChars) push()
    current += line
  }
  push()
  return segments.length ? segments : [cleaned.join('')]
}

/** 多段按原文汉字数加权合并；任一段不过或评测失败，整首不过。 */
export function mergeSegmentResults(
  results: SpeechEvaluateResult[],
  refTexts: string[] = []
): {
  score: number
  accuracy: number
  fluency: number
  completion: number
  pass: boolean
  misses: string[]
  missDetails: ReciteMiss[]
} {
  const valid = results
    .map((item, index) => ({ item, index }))
    .filter(({ item }) => item.ok)
    .map((entry) => ({
      ...entry,
      weight: Math.max(
        1,
        countHanChars(refTexts[entry.index] ?? '') ||
          countHanChars((entry.item.words ?? []).map((word) => word.word).join(''))
      )
    }))
  if (!valid.length) {
    return {
      score: 0,
      accuracy: 0,
      fluency: 0,
      completion: 0,
      pass: false,
      misses: [],
      missDetails: []
    }
  }
  const average = (pick: (item: SpeechEvaluateResult) => number | undefined): number => {
    const totalWeight = valid.reduce((total, entry) => total + entry.weight, 0)
    const sum = valid.reduce(
      (total, entry) => total + (pick(entry.item) ?? 0) * entry.weight,
      0
    )
    return sum / totalWeight
  }
  const details: ReciteMiss[] = []
  const seen = new Set<string>()
  results.forEach((item, index) => {
    if (!item.ok) return
    const segmentRef = refTexts[index] ?? ''
    for (const miss of reciteMissDetails(item, segmentRef)) {
      const key = `${miss.word}@${miss.index}`
      if (seen.has(key)) continue
      seen.add(key)
      details.push(miss)
      if (details.length >= RECITE_MAX_MISSES) break
    }
  })
  return {
    score: floorReciteScore(average((item) => item.score)),
    accuracy: average((item) => item.accuracy),
    fluency: average((item) => item.fluency),
    completion: average((item) => item.completion),
    pass: valid.length === results.length && valid.every(({ item }) => item.pass),
    misses: details.map((item) => item.word),
    missDetails: details
  }
}
