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
}

export interface SpeechEvaluateResult {
  ok: boolean
  provider?: string
  /** 建议分 0–100 */
  score?: number
  /** 准确度 0–100 */
  accuracy?: number
  /** 流利度 0–1 */
  fluency?: number
  /** 完整度 0–1（大段漏背会明显下降） */
  completion?: number
  /** 是否达到过关线且完整度 ≥ 0.7 */
  pass?: boolean
  passScore?: number
  sessionId?: string
  requestId?: string | null
  words?: SpeechWordScore[]
  code?: string
  error?: string
  retryable?: boolean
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
}

/** 从测评结果里挑出漏读 / 错读的字，给「再背一次」的针对性提示 */
export function reciteMisses(result: SpeechEvaluateResult): string[] {
  const words = result.words ?? []
  const misses: string[] = []
  for (const item of words) {
    if (!item.word) continue
    // 2 缺少（漏读）、3 错读；准确度为负表示完全不匹配，也一并提示
    const tag = item.matchTag
    const missing = tag === 2 || tag === 3
    const weak = item.accuracy >= 0 && item.accuracy < 60
    if (!missing && !weak) continue
    misses.push(item.word)
    if (misses.length >= 20) break
  }
  return misses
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

/** 把多段评测结果合成一条背诵记录（分数取平均，任一段不过则整首不过） */
export function mergeSegmentResults(results: SpeechEvaluateResult[]): {
  score: number
  accuracy: number
  fluency: number
  completion: number
  pass: boolean
  misses: string[]
} {
  const valid = results.filter((item) => item.ok)
  if (!valid.length) {
    return { score: 0, accuracy: 0, fluency: 0, completion: 0, pass: false, misses: [] }
  }
  const average = (pick: (item: SpeechEvaluateResult) => number | undefined): number => {
    const sum = valid.reduce((total, item) => total + (pick(item) ?? 0), 0)
    return sum / valid.length
  }
  return {
    score: average((item) => item.score),
    accuracy: average((item) => item.accuracy),
    fluency: average((item) => item.fluency),
    completion: average((item) => item.completion),
    pass: valid.length === results.length && valid.every((item) => item.pass),
    misses: [...new Set(valid.flatMap((item) => reciteMisses(item)))].slice(0, 20)
  }
}
