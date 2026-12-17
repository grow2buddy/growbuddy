import { describe, expect, it } from 'vitest'
import {
  chapterClaimId,
  chapterMedalId,
  chapterMemoryId,
  claimChapterReward
} from './chapterRewards'
import type { ThemeChapter } from './types'
import type { AppData } from '../types'

const chapters: ThemeChapter[] = [
  {
    id: 'sprout',
    name: '播种时光',
    days: 3,
    intro: 'a',
    rewardVersion: 'v1',
    reward: { medals: 0, memoryTitle: '种子' }
  },
  {
    id: 'grow',
    name: '慢慢发芽',
    days: 30,
    intro: 'b',
    rewardVersion: 'v1',
    reward: { medals: 3, memoryTitle: '发芽' }
  },
  {
    id: 'bloom',
    name: '花园聚会',
    days: 90,
    intro: 'c',
    rewardVersion: 'v1',
    reward: { medals: 8 }
  }
]

function makeData(days: number): AppData {
  return {
    checkins: Array.from({ length: days }, (_, i) => {
      const date = new Date(Date.UTC(2026, 9, 2 + i)).toISOString().slice(0, 10)
      return {
        id: `k${i + 1}`,
        childId: 'c1',
        activityId: 'read',
        date,
        at: `${date}T08:00:00.000Z`,
        by: 'child' as const
      }
    }),
    medalAdjustments: [],
    petMemories: [],
    chapterClaims: []
  } as unknown as AppData
}

const at = '2026-10-31T12:00:00.000Z'
const claimedDate = '2026-10-31'

describe('claimChapterReward', () => {
  it('未达成章节不能领取且不写数据', () => {
    const data = makeData(2)
    const result = claimChapterReward(data, {
      childId: 'c1',
      themeId: 'garden',
      chapterId: 'sprout',
      chapters,
      at,
      claimedDate
    })

    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.reason).toBe('chapter-locked')
    expect(data.chapterClaims).toEqual([])
    expect(data.petMemories).toEqual([])
  })

  it('30 天章节写入领取记录、3 枚勋章和章节纪念', () => {
    const result = claimChapterReward(makeData(30), {
      childId: 'c1',
      themeId: 'garden',
      themeName: '萌宠花园',
      chapterId: 'grow',
      chapters,
      at,
      claimedDate
    })

    expect(result.ok).toBe(true)
    if (!result.ok || result.alreadyClaimed) throw new Error('应当首次领取')

    expect(result.claim.id).toBe(chapterClaimId('c1', 'garden', 'grow'))
    expect(result.claim.unlockedDate).toBe('2026-10-31')
    expect(result.claim.rewardVersion).toBe('v1')
    expect(result.claim.reward.medals).toBe(3)

    expect(result.data.chapterClaims).toHaveLength(1)
    expect(result.data.medalAdjustments).toHaveLength(1)
    expect(result.data.medalAdjustments[0]).toMatchObject({
      id: chapterMedalId('c1', 'garden', 'grow'),
      amount: 3,
      kind: 'chapter_reward',
      date: claimedDate,
      by: 'system'
    })
    expect(result.data.petMemories).toHaveLength(1)
    expect(result.data.petMemories?.[0]).toMatchObject({
      id: chapterMemoryId('c1', 'garden', 'grow'),
      type: 'chapter',
      themeId: 'garden',
      chapterId: 'grow',
      title: '发芽'
    })
  })

  it('重复领取幂等，不新增勋章、纪念或领取记录', () => {
    const first = claimChapterReward(makeData(90), {
      childId: 'c1',
      themeId: 'garden',
      chapterId: 'bloom',
      chapters,
      at,
      claimedDate
    })
    if (!first.ok) throw new Error('首次领取失败')

    const second = claimChapterReward(first.data, {
      childId: 'c1',
      themeId: 'garden',
      chapterId: 'bloom',
      chapters,
      at,
      claimedDate
    })

    expect(second.ok).toBe(true)
    if (!second.ok) return
    expect(second.alreadyClaimed).toBe(true)
    expect(second.data.chapterClaims).toHaveLength(1)
    expect(second.data.medalAdjustments).toHaveLength(1)
    expect(second.data.petMemories).toHaveLength(1)
  })

  it('0 勋章章节只写纪念和领取记录，不写勋章流水', () => {
    const result = claimChapterReward(makeData(3), {
      childId: 'c1',
      themeId: 'garden',
      chapterId: 'sprout',
      chapters,
      at: '2026-10-04T12:00:00.000Z',
      claimedDate: '2026-10-04'
    })

    expect(result.ok).toBe(true)
    if (!result.ok || result.alreadyClaimed) throw new Error('应当首次领取')
    expect(result.medalAdjustment).toBeUndefined()
    expect(result.data.medalAdjustments).toEqual([])
    expect(result.data.petMemories).toHaveLength(1)
    expect(result.claim.reward.medals).toBeUndefined()
    expect(result.claim.reward.memoryId).toBe(chapterMemoryId('c1', 'garden', 'sprout'))
  })

  it('缺少孩子或章节时返回明确失败原因', () => {
    const data = makeData(90)
    expect(
      claimChapterReward(data, {
        childId: '',
        themeId: 'garden',
        chapterId: 'bloom',
        chapters,
        at,
        claimedDate
      })
    ).toMatchObject({ ok: false, reason: 'child-required' })

    expect(
      claimChapterReward(data, {
        childId: 'c1',
        themeId: 'garden',
        chapterId: 'missing',
        chapters,
        at,
        claimedDate
      })
    ).toMatchObject({ ok: false, reason: 'chapter-not-found' })
  })
})
