import { describe, expect, it } from 'vitest'
import { careDayCount, careDayDates, chapterProgress } from './chapters'
import type { ThemeChapter } from './types'

const chapters: ThemeChapter[] = [
  { id: 'bloom', name: '花园聚会', days: 90, intro: 'c' },
  { id: 'sprout', name: '播种时光', days: 3, intro: 'a' },
  { id: 'grow', name: '慢慢发芽', days: 30, intro: 'b' }
]

describe('careDayCount', () => {
  it('按日期去重并只统计当前孩子', () => {
    const count = careDayCount(
      [
        { childId: 'c1', date: '2026-12-01' },
        { childId: 'c1', date: '2026-12-01' },
        { childId: 'c1', date: '2026-12-02' },
        { childId: 'c2', date: '2026-12-02' }
      ],
      'c1'
    )
    expect(count).toBe(2)
  })

  it('排除补签与非法日期', () => {
    const count = careDayCount([
      { childId: 'c1', date: '2026-12-01', repair: true },
      { childId: 'c1', date: 'bad' },
      { childId: 'c1', date: '2026-12-02' }
    ])
    expect(count).toBe(1)
  })

  it('空输入为 0', () => {
    expect(careDayCount(null, 'c1')).toBe(0)
    expect(careDayCount(undefined)).toBe(0)
  })
})

describe('careDayDates', () => {
  it('返回去重、过滤并按日期升序排列的本地日期', () => {
    const dates = careDayDates(
      [
        { childId: 'c1', date: '2026-12-30' },
        { childId: 'c1', date: '2026-12-02' },
        { childId: 'c1', date: '2026-12-02' },
        { childId: 'c1', date: '2026-12-01', repair: true },
        { childId: 'c2', date: '2026-12-01' },
        { childId: 'c1', date: 'bad' }
      ],
      'c1'
    )
    expect(dates).toEqual(['2026-12-02', '2026-12-30'])
  })
})

describe('chapterProgress', () => {
  it('按 days 升序排序并在第 0 天把首章置为 active', () => {
    const list = chapterProgress(chapters, 0)
    expect(list.map((c) => c.chapter.id)).toEqual(['sprout', 'grow', 'bloom'])
    expect(list.map((c) => c.status)).toEqual(['active', 'locked', 'locked'])
    expect(list[0].ratio).toBe(0)
    expect(list[0].fromDays).toBe(0)
    expect(list[0].spanDays).toBe(3)
  })

  it('3 天完成首章，30 天前成长章为 active 且区间进度正确', () => {
    const at3 = chapterProgress(chapters, 3)
    expect(at3.map((c) => c.status)).toEqual(['done', 'active', 'locked'])

    const at10 = chapterProgress(chapters, 10)
    expect(at10[1].status).toBe('active')
    expect(at10[1].fromDays).toBe(3)
    expect(at10[1].inDays).toBe(7)
    expect(at10[1].ratio).toBeCloseTo(7 / 27)
  })

  it('90 天全部完成，且不出现 active', () => {
    const done = chapterProgress(chapters, 90)
    expect(done.every((c) => c.status === 'done')).toBe(true)
    expect(done.every((c) => c.ratio === 1)).toBe(true)
  })

  it('传入照料日期时派生各章节阈值当天，未完成章节不返回日期', () => {
    const dates = Array.from({ length: 90 }, (_, i) =>
      new Date(Date.UTC(2026, 9, 2 + i)).toISOString().slice(0, 10)
    )
    const list = chapterProgress(chapters, 90, dates)
    expect(list.map((c) => c.unlockedDate)).toEqual([
      '2026-10-04',
      '2026-10-31',
      '2026-12-30'
    ])

    const at10 = chapterProgress(chapters, 10, dates.slice(0, 10))
    expect(at10.map((c) => c.unlockedDate)).toEqual(['2026-10-04', null, null])
  })

  it('未传日期或历史日期不足时，达成日期为 null 且不影响状态', () => {
    expect(chapterProgress(chapters, 3).every((c) => c.unlockedDate === null)).toBe(true)
    const incompleteDates = chapterProgress(chapters, 30, ['2026-12-01', '2026-12-02'])
    expect(incompleteDates[0].status).toBe('done')
    expect(incompleteDates[0].unlockedDate).toBeNull()
  })

  it('超过 90 天仍全部完成，进度不越界', () => {
    const over = chapterProgress(chapters, 365)
    expect(over.map((c) => c.status)).toEqual(['done', 'done', 'done'])
  })

  it('空章节返回空数组', () => {
    expect(chapterProgress([], 10)).toEqual([])
    expect(chapterProgress(undefined, 10)).toEqual([])
  })
})
