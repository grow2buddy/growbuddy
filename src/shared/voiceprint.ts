/**
 * 声纹（说话人识别）：纯计算与数据形状，跑不了就不跑。
 *
 * 特征向量由主进程的 CAM++ 模型算，这里只管三件事：
 * 1. 余弦相似度与质心平均；
 * 2. 拿一句的向量去跟已注册的孩子比，给出「认出来 / 拿不准 / 不像谁」三档；
 * 3. 把可能被改坏的数据收敛成能用的形状（脏向量直接丢，别进比对）。
 *
 * 阈值是现场拍板的：0.8 才算认出来；0.5–0.8 是「像但拿不准」，终端会先问一句
 * 「你是东东吗」；低于 0.5 就当没认出来，走默认孩子。
 */

/**
 * 认出来的默认阈值。真机量过：这台终端远场拾音，同一把嗓子一句话只有 0.6–0.74，
 * 0.8 永远打不到；而陌生人才 0.15–0.2。家长端可以在这里上下调。
 */
export const VOICEPRINT_MATCH_THRESHOLD = 0.65
/** 拿不准的下界：比阈值低 0.2，最低 0.4（低于这个就完全不像是谁） */
export const VOICEPRINT_UNCERTAIN_GAP = 0.2
export const VOICEPRINT_UNCERTAIN_MIN = 0.4
export const VOICEPRINT_THRESHOLD_MIN = 0.45
export const VOICEPRINT_THRESHOLD_MAX = 0.9

/** 阈值 → 灰区下界 */
export function uncertainFloorOf(threshold: number): number {
  return Math.max(VOICEPRINT_UNCERTAIN_MIN, Math.round((threshold - VOICEPRINT_UNCERTAIN_GAP) * 100) / 100)
}

/** 家长端调阈值时用：夹到合法区间并保留两位 */
export function clampThreshold(value: unknown): number {
  const number = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(number)) return VOICEPRINT_MATCH_THRESHOLD
  const clamped = Math.min(VOICEPRINT_THRESHOLD_MAX, Math.max(VOICEPRINT_THRESHOLD_MIN, number))
  return Math.round(clamped * 100) / 100
}
/** 注册要录几段 */
export const VOICEPRINT_SAMPLES = 3
/**
 * 一段至少多长（秒）：太短算不出稳定的声音特征。
 * 真机验过：1.8 秒的「你好」只能到 0.63，一整句四五个字以上才上 0.7，
 * 所以注册门槛提到 2.5 秒，别让家长拿三句短语凑出一个没用的档案。
 */
export const VOICEPRINT_MIN_SECONDS = 2.5
/** 同一孩子两段之间至少要多像，否则当作「这句换人了」重录 */
export const VOICEPRINT_SELF_CONSISTENCY = 0.6
/** CAM++ 的向量维度；对不上的一律视为坏数据 */
export const VOICEPRINT_DIM = 192

export interface VoiceprintProfile {
  childId: string
  /** 多段平均后的向量（未归一化，比对时算余弦） */
  vector: number[]
  /**
   * 每段单独留下的向量。真机上同一个人不同句子之间差得很厉害（0.6–0.85），
   * 只比质心会被平均值拉平，所以实际比对时逐段取最高分。
   */
  vectors?: number[][]
  /** 参与平均的段数 */
  samples: number
  /** ISO 时间，家长端显示「什么时候录的」 */
  updatedAt: string
}

/** 一个档案最多留几段向量，再多也只比前几段（防止设置文件越滚越大） */
export const VOICEPRINT_MAX_VECTORS = 8

export interface VoiceprintSettings {
  /** 家长中心的总开关；关掉后完全退回「固定默认孩子」 */
  enabled: boolean
  /** 认人阈值，家长端可调；越高越严（越少认错，也越容易问一句） */
  threshold: number
  /** 孩子 id → 声纹档案 */
  profiles: Record<string, VoiceprintProfile>
}

export const DEFAULT_VOICEPRINT_SETTINGS: VoiceprintSettings = {
  enabled: false,
  threshold: VOICEPRINT_MATCH_THRESHOLD,
  profiles: {}
}

export type VoiceprintStatus = 'match' | 'unsure' | 'none'

export interface VoiceprintGuess {
  status: VoiceprintStatus
  /** 最像的那个孩子；none 时也可能是「最像的」但不该被采用 */
  childId: string | null
  score: number
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  const size = Math.min(a.length, b.length)
  if (!size) return 0
  let dot = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < size; i += 1) {
    const x = a[i]
    const y = b[i]
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue
    dot += x * y
    na += x * x
    nb += y * y
  }
  if (na <= 0 || nb <= 0) return 0
  return dot / (Math.sqrt(na) * Math.sqrt(nb))
}

/** 多段求质心；段数不同也能平均（每段先归一化，免得某段音量偏大占主导） */
export function averageVector(vectors: ReadonlyArray<readonly number[]>): number[] {
  const valid = vectors.filter((item) => item.length > 0)
  if (!valid.length) return []
  const dim = valid[0].length
  const sum = new Array<number>(dim).fill(0)
  let counted = 0
  for (const vector of valid) {
    if (vector.length !== dim) continue
    let norm = 0
    for (let i = 0; i < dim; i += 1) norm += vector[i] * vector[i]
    norm = Math.sqrt(norm)
    if (!norm) continue
    for (let i = 0; i < dim; i += 1) sum[i] += vector[i] / norm
    counted += 1
  }
  if (!counted) return []
  return sum.map((value) => value / counted)
}

export interface CompareOptions {
  matchThreshold?: number
  uncertainFloor?: number
}

/**
 * 拿一句的向量去比已注册的档案。
 * 只考虑传进来的候选（一般是「当前在场/有档案的孩子」），不猜别人。
 * 有逐段向量就取最高的一段，没有才退回质心。
 */
export function compareVoiceprints(
  vector: readonly number[],
  profiles: Record<string, VoiceprintProfile | undefined>,
  options: CompareOptions = {}
): VoiceprintGuess {
  const matchThreshold = options.matchThreshold ?? VOICEPRINT_MATCH_THRESHOLD
  const floor = options.uncertainFloor ?? uncertainFloorOf(matchThreshold)
  let best: { childId: string; score: number } | null = null
  for (const [childId, profile] of Object.entries(profiles)) {
    if (!profile) continue
    const score = bestScoreOf(vector, profile)
    if (score === null) continue
    if (!best || score > best.score) best = { childId, score }
  }
  if (!best) return { status: 'none', childId: null, score: 0 }
  if (best.score >= matchThreshold) return { status: 'match', childId: best.childId, score: best.score }
  if (best.score >= floor) return { status: 'unsure', childId: best.childId, score: best.score }
  return { status: 'none', childId: null, score: best.score }
}

/** 一个档案跟这句话的最高相似度；档案坏了返回 null */
export function bestScoreOf(vector: readonly number[], profile: VoiceprintProfile): number | null {
  const own = Array.isArray(profile.vectors) ? profile.vectors : []
  let best: number | null = null
  for (const candidate of own) {
    if (!Array.isArray(candidate) || candidate.length !== vector.length) continue
    const score = cosineSimilarity(vector, candidate)
    if (best === null || score > best) best = score
  }
  if (Array.isArray(profile.vector) && profile.vector.length === vector.length) {
    const score = cosineSimilarity(vector, profile.vector)
    if (best === null || score > best) best = score
  }
  return best
}

/** 注册时判断这一句能不能用：时长够、且和已录的几段不像就不是同一把嗓子 */
export function usableSample(
  vector: readonly number[],
  seconds: number,
  existing: ReadonlyArray<readonly number[]>,
  options: { minSeconds?: number; consistency?: number } = {}
): { ok: boolean; score: number; reason?: 'short' | 'empty' | 'inconsistent' } {
  if (!vector.length) return { ok: false, score: 0, reason: 'empty' }
  if (seconds < (options.minSeconds ?? VOICEPRINT_MIN_SECONDS)) return { ok: false, score: 0, reason: 'short' }
  if (!existing.length) return { ok: true, score: 1 }
  const centroid = averageVector(existing)
  const score = cosineSimilarity(vector, centroid)
  if (score < (options.consistency ?? VOICEPRINT_SELF_CONSISTENCY)) {
    return { ok: false, score, reason: 'inconsistent' }
  }
  return { ok: true, score }
}

function isFiniteVector(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length === VOICEPRINT_DIM &&
    value.every((item) => typeof item === 'number' && Number.isFinite(item))
  )
}

/** 收敛声纹设置：只留结构完整的档案，最多 12 个孩子 */
export function normalizeVoiceprints(input: unknown): VoiceprintSettings {
  const source = input && typeof input === 'object' ? (input as Partial<VoiceprintSettings>) : {}
  const profiles: Record<string, VoiceprintProfile> = {}
  const raw = source.profiles && typeof source.profiles === 'object' ? source.profiles : {}
  let count = 0
  for (const [childId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (count >= 12) break
    if (typeof childId !== 'string' || !childId || childId.length > 80) continue
    const profile = value as Partial<VoiceprintProfile> | undefined
    if (!profile) continue
    const own = Array.isArray(profile.vectors)
      ? profile.vectors.filter((item) => isFiniteVector(item)).slice(0, VOICEPRINT_MAX_VECTORS)
      : []
    const hasCentroid = isFiniteVector(profile.vector)
    if (!hasCentroid && !own.length) continue
    const rounded = (item: number[]) => item.map((one) => Math.round(one * 1e6) / 1e6)
    profiles[childId] = {
      childId,
      vector: hasCentroid ? rounded(profile.vector as number[]) : rounded(averageVector(own)),
      ...(own.length ? { vectors: own.map(rounded) } : {}),
      samples: Number.isInteger(profile.samples) && (profile.samples as number) > 0 ? (profile.samples as number) : 1,
      updatedAt: typeof profile.updatedAt === 'string' ? profile.updatedAt.slice(0, 40) : ''
    }
    count += 1
  }
  return { enabled: source.enabled === true, threshold: clampThreshold(source.threshold), profiles }
}

/** 这个孩子录过没有 */
export function hasVoiceprint(settings: VoiceprintSettings | undefined, childId: string | null | undefined): boolean {
  if (!settings || !childId) return false
  return Boolean(settings.profiles[childId])
}
