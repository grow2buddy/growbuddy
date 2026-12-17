/**
 * 主题章节旅程（如萌宠花园的「播种时光 / 慢慢发芽 / 花园聚会」）。
 *
 * 口径：按“累计真实照料天数”推进，而不是碎片数。
 * - 照料天数 = 该孩子存在非补签打卡记录的不同日期数（本地 YYYY-MM-DD 去重）。
 * - 补签（repair=true）只修复连续天数，不代表当天真实参与，不计入累计照料。
 * - 章节目标天数取自 ThemeChapter.days（绝对累计阈值，如 3 / 30 / 90）。
 *
 * 这是纯函数：不读 store、不读当前时间，方便单测与跨端复用。
 */
import type { ThemeChapter } from './types'

/** 只依赖打卡记录的最小结构，避免与持久化类型强耦合 */
export interface CareDayRecord {
  childId?: string
  date?: string
  repair?: boolean
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/**
 * 统计某个孩子的累计真实照料日期（按日期去重、升序排列，排除补签）。
 * childId 为空时不按孩子过滤（调用方一般应传当前孩子 id）。
 */
export function careDayDates(
  records: readonly CareDayRecord[] | null | undefined,
  childId?: string
): string[] {
  if (!Array.isArray(records)) return []
  const days = new Set<string>()
  for (const item of records) {
    if (!item || item.repair) continue
    if (childId && item.childId !== childId) continue
    const date = typeof item.date === 'string' ? item.date : ''
    if (!DATE_RE.test(date)) continue
    days.add(date)
  }
  return Array.from(days).sort()
}

/**
 * 统计某个孩子的累计真实照料天数。
 */
export function careDayCount(records: readonly CareDayRecord[] | null | undefined, childId?: string): number {
  return careDayDates(records, childId).length
}

export type ChapterStatus = 'done' | 'active' | 'locked'

export interface ChapterProgress {
  chapter: ThemeChapter
  index: number
  status: ChapterStatus
  /** 上一章阈值（首章为 0），即本章区间起点 */
  fromDays: number
  /** 本章目标累计天数 */
  targetDays: number
  /** 落在本章区间内的已照料天数 */
  inDays: number
  /** 本章区间总长度（target - from），异常配置时兜底为 1 */
  spanDays: number
  /** 本章区间完成度 0~1；已完成=1，未开始=0 */
  ratio: number
  /** 达成阈值当天的本地日期；仅在传入完整照料日期且章节已完成时可派生 */
  unlockedDate: string | null
}

/**
 * 由章节配置与累计照料天数推导每一章状态。
 * 章节会按 days 升序排序，不依赖配置书写顺序；非法（非正/非有限）阈值被忽略。
 *
 * 第三个参数可传入去重排序后的真实照料日期，用于派生“达成日期”。
 * 不传或历史日期不足时 unlockedDate 为 null，但不影响状态与进度计算。
 */
export function chapterProgress(
  chapters: readonly ThemeChapter[] | null | undefined,
  careDays: number,
  careDates?: readonly string[] | null
): ChapterProgress[] {
  const days = Number.isFinite(careDays) && careDays > 0 ? Math.floor(careDays) : 0
  const sortedDates = Array.from(new Set(careDates ?? []))
    .filter((date): date is string => typeof date === 'string' && DATE_RE.test(date))
    .sort()
  const sorted = (chapters ?? [])
    .filter((c): c is ThemeChapter => !!c && Number.isFinite(c.days) && c.days > 0)
    .slice()
    .sort((a, b) => a.days - b.days)

  let prevTarget = 0
  let activeAssigned = false

  return sorted.map((chapter, index) => {
    const fromDays = prevTarget
    const targetDays = chapter.days
    const spanDays = Math.max(1, targetDays - fromDays)

    let status: ChapterStatus
    if (days >= targetDays) {
      status = 'done'
    } else if (!activeAssigned) {
      status = 'active'
      activeAssigned = true
    } else {
      status = 'locked'
    }

    const inDays =
      status === 'done'
        ? spanDays
        : status === 'active'
          ? Math.max(0, Math.min(spanDays, days - fromDays))
          : 0
    const ratio = status === 'done' ? 1 : status === 'locked' ? 0 : inDays / spanDays
    const dateIndex = Math.floor(targetDays) - 1
    const unlockedDate =
      status === 'done' && dateIndex >= 0 ? (sortedDates[dateIndex] ?? null) : null

    prevTarget = targetDays
    return {
      chapter,
      index,
      status,
      fromDays,
      targetDays,
      inDays,
      spanDays,
      ratio,
      unlockedDate
    }
  })
}
