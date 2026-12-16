import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VOICEPRINT_SETTINGS,
  averageVector,
  compareVoiceprints,
  cosineSimilarity,
  clampThreshold,
  normalizeVoiceprints,
  uncertainFloorOf,
  usableSample,
  VOICEPRINT_DIM,
  VOICEPRINT_MATCH_THRESHOLD
} from './voiceprint'

/** 伪随机向量：不同 seed 之间接近正交（模拟「两把不同的嗓子」） */
function base(seed: number): number[] {
  let state = (Math.floor(seed * 1_000_003) + 0x9e3779b9) >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5
  }
  return Array.from({ length: VOICEPRINT_DIM }, () => next())
}

/** 同一个人的另一段：同一把嗓子的基向量 + 一点扰动（音高、语速的日常波动） */
function sample(seed: number, noiseSeed: number, amount = 0.08): number[] {
  const anchor = base(seed)
  const noise = base(noiseSeed)
  return anchor.map((value, index) => value + noise[index] * amount)
}

function jitter(seed: number, amount = 0.08): number[] {
  return sample(seed, seed + 1000, amount)
}

function vec(seed: number, scale = 1): number[] {
  return base(seed).map((value) => value * scale)
}

describe('声纹计算', () => {
  it('同一段向量跟自己比是 1，两条无关向量接近 0', () => {
    const a = vec(1)
    expect(cosineSimilarity(a, a)).toBeCloseTo(1, 6)
    expect(Math.abs(cosineSimilarity(a, vec(2)))).toBeLessThan(0.2)
    // 维度不齐（旧数据）时不崩，只按较短的算
    expect(Number.isFinite(cosineSimilarity([1, 2, 3], [1, 2]))).toBe(true)
  })

  it('平均时先归一化，某段音量偏大不会把质心带跑', () => {
    const a = vec(2)
    const quiet = averageVector([a, a.map((value) => value * 0.01)])
    expect(cosineSimilarity(a, quiet)).toBeGreaterThan(0.99)
  })

  it('三段平均后跟相似段仍在 0.8 以上，跟另一把嗓子明显更低', () => {
    const centroid = averageVector([sample(3, 11, 0.1), sample(3, 12, 0.12), sample(3, 13, 0.09)])
    const sameSpeaker = cosineSimilarity(sample(3, 21, 0.1), centroid)
    const otherSpeaker = cosineSimilarity(vec(9), centroid)
    expect(sameSpeaker).toBeGreaterThan(0.8)
    expect(otherSpeaker).toBeLessThan(0.3)
  })
})

describe('声纹判定三档', () => {
  const profiles = { kid_a: { childId: 'kid_a', vector: base(3), samples: 3, updatedAt: '' } }

  it('≥0.8 认出来', () => {
    const guess = compareVoiceprints(sample(3, 31, 0.06), profiles)
    expect(guess.status).toBe('match')
    expect(guess.childId).toBe('kid_a')
  })

  it('0.5–0.8 拿不准，要把最像的那个带上去问一句', () => {
    // 一半像 kid_a、一半像别人：相似度落在中间带
    const other = base(20)
    const mixed = base(3).map((value, index) => value * 0.55 + other[index] * 0.85)
    const guess = compareVoiceprints(mixed, profiles, { matchThreshold: 0.8, uncertainFloor: 0.5 })
    expect(guess.status).toBe('unsure')
    expect(guess.childId).toBe('kid_a')
    expect(guess.score).toBeGreaterThanOrEqual(0.5)
    expect(guess.score).toBeLessThan(0.8)
  })

  it('默认阈值是 0.65，家长调高就变严、调低就变松', () => {
    const candidate = sample(3, 81, 0.4)
    const score = compareVoiceprints(candidate, profiles, { matchThreshold: 1.01 }).score
    expect(VOICEPRINT_MATCH_THRESHOLD).toBe(0.65)
    // 同一句话：阈值压低就认，抬到它上面就不认
    expect(compareVoiceprints(candidate, profiles, { matchThreshold: 0.45, uncertainFloor: 0.3 }).status).toBe('match')
    expect(compareVoiceprints(candidate, profiles, { matchThreshold: 0.95 }).status).not.toBe('match')
    expect(score).toBeGreaterThan(0.45)
  })

  it('低于下限就不算谁，也不带候选', () => {
    const guess = compareVoiceprints(vec(40), profiles)
    expect(guess.status).toBe('none')
    expect(guess.childId).toBeNull()
  })

  it('没有档案时返回 none，不会崩', () => {
    expect(compareVoiceprints(vec(1), {})).toEqual({ status: 'none', childId: null, score: 0 })
  })

  it('维度对不上的档案跳过（旧版本残留数据）', () => {
    const guess = compareVoiceprints(vec(1), {
      broken: { childId: 'broken', vector: [1, 2, 3], samples: 3, updatedAt: '' }
    })
    expect(guess.status).toBe('none')
  })

  it('有逐段向量时取最高的一段，不被质心拉平', () => {
    // 真机上同一把嗓子不同句子差得很大：质心只有 0.6x，其中一段能到 0.8+
    const a = sample(3, 41, 0.05)
    const b = sample(3, 42, 0.5)
    const profile = {
      childId: 'kid_a',
      vector: averageVector([a, b]),
      vectors: [a, b],
      samples: 2,
      updatedAt: ''
    }
    const query = sample(3, 51, 0.05)
    const byCentroid = cosineSimilarity(query, profile.vector)
    const guess = compareVoiceprints(query, { kid_a: profile })
    expect(guess.score).toBeGreaterThan(byCentroid)
    expect(guess.score).toBeCloseTo(cosineSimilarity(query, a), 6)
  })
})

describe('注册样本能不能用', () => {
  it('太短的不收', () => {
    expect(usableSample(vec(1), 0.6, []).reason).toBe('short')
  })

  it('第一段只要够长就收', () => {
    expect(usableSample(vec(1), 3, []).ok).toBe(true)
  })

  it('换了人的那段不收（跟已录的不像）', () => {
    const verdict = usableSample(vec(30), 3, [base(1), sample(1, 11, 0.08)])
    expect(verdict.ok).toBe(false)
    expect(verdict.reason).toBe('inconsistent')
  })

  it('同一个人正常语速的变化照收', () => {
    expect(usableSample(sample(1, 13, 0.12), 3.2, [base(1), sample(1, 11, 0.08)]).ok).toBe(true)
  })
})

describe('声纹设置收敛', () => {
  it('默认关闭且没有档案', () => {
    expect(normalizeVoiceprints(undefined)).toEqual({ enabled: false, threshold: 0.65, profiles: {} })
    expect(DEFAULT_VOICEPRINT_SETTINGS.profiles).toEqual({})
  })

  it('阈值有边界：0.1 拉到 0.45，1.2 压到 0.9，乱填回默认 0.65', () => {
    expect(clampThreshold(0.1)).toBe(0.45)
    expect(clampThreshold(1.2)).toBe(0.9)
    expect(clampThreshold('abc')).toBe(0.65)
    expect(clampThreshold(undefined)).toBe(0.65)
    expect(normalizeVoiceprints({ enabled: true, threshold: 0.7321, profiles: {} }).threshold).toBe(0.73)
  })

  it('灰区下界跟着阈值走，最低不低于 0.4', () => {
    expect(uncertainFloorOf(0.65)).toBeCloseTo(0.45, 6)
    expect(uncertainFloorOf(0.9)).toBeCloseTo(0.7, 6)
    expect(uncertainFloorOf(0.45)).toBeCloseTo(0.4, 6)
  })

  it('脏向量、维度不对、非数字一律丢弃，合法的留小数点后 6 位', () => {
    const result = normalizeVoiceprints({
      enabled: true,
      profiles: {
        good: { childId: 'good', vector: new Array(VOICEPRINT_DIM).fill(0.1234567), samples: 3, updatedAt: '2026-12-16T09:00:00Z' },
        short: { childId: 'short', vector: [1, 2], samples: 3 },
        dirty: { childId: 'dirty', vector: new Array(VOICEPRINT_DIM).fill('x'), samples: 3 }
      }
    })
    expect(result.enabled).toBe(true)
    expect(Object.keys(result.profiles)).toEqual(['good'])
    expect(result.profiles.good?.vector[0]).toBeCloseTo(0.123457, 6)
    expect(result.profiles.good?.samples).toBe(3)
  })

  it('开着开关但一个档案都没有也是合法的（刚打开还没录）', () => {
    expect(normalizeVoiceprints({ enabled: true, profiles: {} })).toEqual({
      enabled: true,
      threshold: 0.65,
      profiles: {}
    })
  })

  it('逐段向量照留；只有逐段没有质心时按逐段补一个质心', () => {
    const first = sample(5, 61, 0.08)
    const second = sample(5, 62, 0.08)
    const result = normalizeVoiceprints({
      enabled: true,
      profiles: {
        withCentroid: { childId: 'withCentroid', vector: base(5), vectors: [first, second], samples: 2 },
        onlyVectors: { childId: 'onlyVectors', vectors: [first, second], samples: 2 },
        dirtyVectors: { childId: 'dirtyVectors', vector: base(5), vectors: [[1, 2], first], samples: 2 }
      }
    })
    expect(result.profiles.withCentroid?.vectors).toHaveLength(2)
    expect(result.profiles.onlyVectors?.vector).toHaveLength(VOICEPRINT_DIM)
    expect(result.profiles.onlyVectors?.vector[0]).toBeCloseTo(averageVector([first, second])[0] ?? 0, 6)
    expect(result.profiles.dirtyVectors?.vectors).toHaveLength(1)
  })
})
