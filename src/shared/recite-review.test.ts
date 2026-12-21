import { describe, expect, it } from 'vitest'
import type { ReciteAttempt, ReciteRecording } from './speech'
import {
  addDaysKey,
  diffDaysKey,
  dueReciteReviews,
  reciteSummary,
  recordingToAttempt,
  reviewIntervalOf
} from './recite-review'

function attempt(patch: Partial<ReciteAttempt> & { at: string }): ReciteAttempt {
  return {
    id: `r_${patch.at}_${patch.stageId ?? 's'}`,
    childId: 'c1',
    epicId: 'poetry',
    stageId: 'poem_g1_001',
    stageTitle: '咏鹅',
    poemTitle: '咏鹅',
    score: 92,
    accuracy: 95,
    fluency: 0.9,
    completion: 1,
    pass: true,
    passScore: 90,
    attempts: 1,
    missCount: 0,
    misses: [],
    missDetails: [],
    provider: 'tencent-soe',
    source: 'desktop',
    createdAt: patch.at,
    ...patch,
    date: patch.at.slice(0, 10)
  }
}

describe('recite-review 日期工具', () => {
  it('加减天数跨月', () => {
    expect(addDaysKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(diffDaysKey('2026-12-01', '2026-12-21')).toBe(20)
  })

  it('复背间隔按通过次数递进，最多 30 天', () => {
    expect(reviewIntervalOf(1)).toBe(1)
    expect(reviewIntervalOf(2)).toBe(3)
    expect(reviewIntervalOf(3)).toBe(7)
    expect(reviewIntervalOf(4)).toBe(14)
    expect(reviewIntervalOf(5)).toBe(30)
    expect(reviewIntervalOf(9)).toBe(30)
  })
})

describe('dueReciteReviews', () => {
  it('背过一遍，第二天到期；当天不到期', () => {
    const log = [attempt({ at: '2026-12-20T10:00:00.000Z' })]
    expect(dueReciteReviews(log, '2026-12-20')).toHaveLength(0)
    const due = dueReciteReviews(log, '2026-12-21')
    expect(due).toHaveLength(1)
    expect(due[0]).toMatchObject({ stageId: 'poem_g1_001', overdueDays: 0, passCount: 1 })
  })

  it('通过之后又没过，当天就重新排队', () => {
    const log = [
      attempt({ at: '2026-12-10T10:00:00.000Z' }),
      attempt({ at: '2026-12-11T10:00:00.000Z' }),
      attempt({ at: '2026-12-15T10:00:00.000Z', pass: false, score: 71 })
    ]
    const due = dueReciteReviews(log, '2026-12-15')
    expect(due).toHaveLength(1)
    expect(due[0].dueDate).toBe('2026-12-15')
    expect(due[0].lastFailAt).toBe('2026-12-15T10:00:00.000Z')
  })

  it('没过过的诗不进复背队列，按孩子过滤，逾期多的排前面', () => {
    const log = [
      attempt({ at: '2026-12-19T10:00:00.000Z', stageId: 'a', poemTitle: '咏鹅' }),
      attempt({ at: '2026-12-01T10:00:00.000Z', stageId: 'b', poemTitle: '静夜思' }),
      attempt({ at: '2026-12-20T10:00:00.000Z', stageId: 'c', pass: false, poemTitle: '春晓' }),
      attempt({
        at: '2026-12-19T10:00:00.000Z',
        stageId: 'd',
        poemTitle: '江雪',
        childId: 'c2'
      })
    ]
    const due = dueReciteReviews(log, '2026-12-21', 'c1')
    expect(due.map((item) => item.stageId)).toEqual(['b', 'a'])
  })

  it('电脑端关卡 id 与手机归档诗名指向同一首诗时只排一次', () => {
    const log = [
      attempt({ at: '2026-12-19T10:00:00.000Z', stageId: 'poem_g1_001', poemTitle: '咏鹅' }),
      attempt({ at: '2026-12-19T12:00:00.000Z', stageId: '咏鹅', poemTitle: '咏鹅', source: 'archive' })
    ]
    // 合并后已有两次通过，下一次间隔为 3 天，21 日还不到期。
    expect(dueReciteReviews(log, '2026-12-21')).toHaveLength(0)
    const due = dueReciteReviews(log, '2026-12-22')
    expect(due).toHaveLength(1)
    expect(due[0].passCount).toBe(2)
  })

  it('三遍都通过后间隔拉长到 7 天', () => {
    const log = [
      attempt({ at: '2026-12-01T10:00:00.000Z' }),
      attempt({ at: '2026-12-02T10:00:00.000Z' }),
      attempt({ at: '2026-12-05T10:00:00.000Z' })
    ]
    expect(dueReciteReviews(log, '2026-12-11')).toHaveLength(0)
    expect(dueReciteReviews(log, '2026-12-12')).toHaveLength(1)
  })
})

describe('reciteSummary', () => {
  it('统计次数、通过次数与平均分', () => {
    const summary = reciteSummary(
      [
        attempt({ at: '2026-12-01T10:00:00.000Z', score: 80, pass: false }),
        attempt({ at: '2026-12-02T10:00:00.000Z', score: 94 })
      ],
      'c1'
    )
    expect(summary.total).toBe(2)
    expect(summary.passed).toBe(1)
    expect(summary.average).toBe(87)
    expect(summary.lastAt).toBe('2026-12-02T10:00:00.000Z')
  })

  it('没有记录时返回零值', () => {
    expect(reciteSummary([], 'c1')).toEqual({ total: 0, passed: 0, average: 0 })
  })
})

function recording(patch: Partial<ReciteRecording> = {}): ReciteRecording {
  return {
    id: 'rec_1',
    deviceId: 'dev_phone',
    childId: 'c1',
    childName: '小满',
    title: '静夜思',
    poemId: 'poem_g1_002',
    refText: '床前明月光',
    score: 91,
    pass: true,
    durationMs: 8000,
    size: 1024,
    createdAt: '2026-12-20T12:00:00.000Z',
    ...patch
  }
}

describe('recordingToAttempt（手机成绩回流）', () => {
  it('归档里的分数、孩子、诗名原样带回本地', () => {
    const attempt = recordingToAttempt(recording(), null, '2026-12-21T00:00:00.000Z')
    expect(attempt).toMatchObject({
      childId: 'c1',
      stageId: 'poem_g1_002',
      poemTitle: '静夜思',
      score: 91,
      pass: true,
      source: 'archive',
      recordingId: 'rec_1'
    })
  })

  it('没有评分的归档跳过；没有孩子归属时用当前孩子兜底', () => {
    expect(recordingToAttempt(recording({ score: null }))).toBeNull()
    const fallback = recordingToAttempt(recording({ childId: null }), 'c1')
    expect(fallback?.childId).toBe('c1')
  })

  it('服务端明确判负时，高分也不能在归档回流中反转', () => {
    const attempt = recordingToAttempt(recording({ pass: false, score: 96, passScore: 95 }))
    expect(attempt).toMatchObject({ score: 96, pass: false, passScore: 95 })
  })

  it('只有旧归档真的缺少 pass 时才按当次过关线兜底', () => {
    const legacy = recording({ score: 85, passScore: 80 }) as Partial<ReciteRecording>
    delete legacy.pass
    const attempt = recordingToAttempt(legacy as ReciteRecording)
    expect(attempt).toMatchObject({ score: 85, pass: true, passScore: 80 })
  })

  it('归档分数向下保留一位，不把 89.96 变成 90', () => {
    const attempt = recordingToAttempt(recording({ pass: false, score: 89.96 }))
    expect(attempt).toMatchObject({ score: 89.9, pass: false })
  })
})
