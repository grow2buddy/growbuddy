import type {
  AppData,
  ChapterClaim,
  MedalAdjustment,
  PetMemory
} from '../types'
import { careDayDates, chapterProgress } from './chapters'
import type { ThemeChapter } from './types'

export interface ClaimChapterInput {
  childId: string
  themeId: string
  themeName?: string
  chapterId: string
  chapters: readonly ThemeChapter[]
  /** 领取时间 ISO */
  at: string
  /** 领取归属日本地 YYYY-MM-DD，用于勋章流水按日统计 */
  claimedDate: string
  /** 保留注入 id 的能力，便于测试；生产环境使用稳定确定性 id */
  makeId?: (prefix: string) => string
}

export type ClaimChapterResult =
  | {
      ok: true
      alreadyClaimed: boolean
      data: AppData
      claim: ChapterClaim
      memory?: PetMemory
      medalAdjustment?: MedalAdjustment
    }
  | {
      ok: false
      reason: 'child-required' | 'chapter-not-found' | 'chapter-locked'
      data: AppData
    }

export function chapterClaimId(childId: string, themeId: string, chapterId: string): string {
  return `chapter-claim:${childId}:${themeId}:${chapterId}`
}

export function chapterMemoryId(childId: string, themeId: string, chapterId: string): string {
  return `chapter-memory:${childId}:${themeId}:${chapterId}`
}

export function chapterMedalId(childId: string, themeId: string, chapterId: string): string {
  return `chapter-medal:${childId}:${themeId}:${chapterId}`
}

function stableId(fallback: string, makeId: ((prefix: string) => string) | undefined, prefix: string) {
  // 默认使用确定性 id：同一章节重试、同步或异常恢复时不会产生第二条流水。
  return makeId ? makeId(prefix) : fallback
}

/**
 * 领取章节奖励。
 *
 * 口径：
 * - 章节是否达成仍由真实打卡日期派生；
 * - chapterClaims 是“整包已领取”的唯一事实来源；
 * - 勋章流水和纪念册同时使用确定性 id，作为异常/同步场景的二级幂等保护；
 * - 调用方应把返回的 data 一次性提交，由桌面仓储在同一事务内保存。
 */
export function claimChapterReward(data: AppData, input: ClaimChapterInput): ClaimChapterResult {
  if (!input.childId) {
    return { ok: false, reason: 'child-required', data }
  }

  const dates = careDayDates(data.checkins ?? [], input.childId)
  const progress = chapterProgress(input.chapters, dates.length, dates)
  const target = progress.find((item) => item.chapter.id === input.chapterId)

  if (!target) {
    return { ok: false, reason: 'chapter-not-found', data }
  }
  if (target.status !== 'done') {
    return { ok: false, reason: 'chapter-locked', data }
  }

  const claimId = chapterClaimId(input.childId, input.themeId, input.chapterId)
  const existing = (data.chapterClaims ?? []).find(
    (item) =>
      item.id === claimId ||
      (item.childId === input.childId &&
        item.themeId === input.themeId &&
        item.chapterId === input.chapterId)
  )
  if (existing) {
    return { ok: true, alreadyClaimed: true, data, claim: existing }
  }

  const medalId = chapterMedalId(input.childId, input.themeId, input.chapterId)
  const memoryId = chapterMemoryId(input.childId, input.themeId, input.chapterId)
  const reward = target.chapter.reward
  const medals = Math.max(0, Math.floor(Number(reward?.medals) || 0))

  const existingMedal = (data.medalAdjustments ?? []).find((item) => item.id === medalId)
  const medalAdjustment: MedalAdjustment | undefined =
    medals > 0
      ? (existingMedal ?? {
          id: stableId(medalId, input.makeId, 'chapter-medal'),
          childId: input.childId,
          amount: medals,
          reason: `${input.themeName ? `${input.themeName}·` : ''}${target.chapter.name}奖励`,
          at: input.at,
          date: input.claimedDate,
          by: 'system',
          kind: 'chapter_reward'
        })
      : undefined

  const existingMemory = (data.petMemories ?? []).find((item) => item.id === memoryId)
  const memory: PetMemory =
    existingMemory ?? {
      id: stableId(memoryId, input.makeId, 'chapter-memory'),
      childId: input.childId,
      type: 'chapter',
      at: input.at,
      title: reward?.memoryTitle?.trim() || `${target.chapter.name}纪念`,
      text: reward?.memoryText?.trim() || target.chapter.intro,
      themeId: input.themeId,
      chapterId: input.chapterId,
      source: 'system'
    }

  const claim: ChapterClaim = {
    id: claimId,
    childId: input.childId,
    themeId: input.themeId,
    chapterId: input.chapterId,
    unlockedDate: target.unlockedDate ?? undefined,
    claimedAt: input.at,
    rewardVersion: target.chapter.rewardVersion ?? 'chapter-v1',
    reward: {
      ...(medals > 0 ? { medals } : {}),
      memoryId: memory.id,
      ...(medalAdjustment ? { medalAdjustmentId: medalAdjustment.id } : {})
    },
    createdAt: input.at
  }

  const nextData: AppData = {
    ...data,
    chapterClaims: [...(data.chapterClaims ?? []), claim],
    petMemories: existingMemory
      ? data.petMemories
      : [memory, ...(data.petMemories ?? [])],
    medalAdjustments:
      medalAdjustment && !existingMedal
        ? [...(data.medalAdjustments ?? []), medalAdjustment]
        : data.medalAdjustments
  }

  return {
    ok: true,
    alreadyClaimed: false,
    data: nextData,
    claim,
    memory: existingMemory ? undefined : memory,
    medalAdjustment: existingMedal ? undefined : medalAdjustment
  }
}

/** 构造章节领取记录查询表，供 UI 判断每个章节是否已领取 */
export function chapterClaimMap(
  claims: readonly ChapterClaim[] | undefined,
  childId: string | undefined,
  themeId: string
): Map<string, ChapterClaim> {
  const map = new Map<string, ChapterClaim>()
  if (!childId || !Array.isArray(claims)) return map
  for (const claim of claims) {
    if (claim.childId !== childId || claim.themeId !== themeId) continue
    map.set(claim.chapterId, claim)
  }
  return map
}
