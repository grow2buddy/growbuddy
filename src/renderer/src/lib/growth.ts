import type {
  AppData,
  GrowthMeasurement,
  GrowthMetric,
  GrowthMoment,
  GrowthMomentKind,
  WorkImage
} from '@shared/types'
import { diffDays } from './date'

export const GROWTH_BUILTIN_METRICS: GrowthMetric[] = [
  { id: 'height', label: '身高', unit: 'cm', emoji: '📏', sort: 1 },
  { id: 'weight', label: '体重', unit: 'kg', emoji: '⚖️', sort: 2 },
  { id: 'vision_left', label: '左眼度数', unit: '度', emoji: '👁️', lowerIsBetter: true, sort: 3 },
  { id: 'vision_right', label: '右眼度数', unit: '度', emoji: '👁️', lowerIsBetter: true, sort: 4 }
]

export const BUILTIN_METRIC_IDS = new Set(GROWTH_BUILTIN_METRICS.map((metric) => metric.id))

export const GROWTH_MOMENT_KINDS: Record<
  GrowthMomentKind,
  { label: string; emoji: string }
> = {
  first: { label: '人生第一次', emoji: '🎉' },
  essay: { label: '优秀作文', emoji: '✍️' },
  award: { label: '奖状荣誉', emoji: '🏆' },
  quote: { label: '童言童语', emoji: '💬' },
  milestone: { label: '成长里程碑', emoji: '🌟' },
  health: { label: '健康记录', emoji: '🩺' },
  custom: { label: '随手记', emoji: '📝' }
}

export const GROWTH_MOMENT_KIND_ORDER: GrowthMomentKind[] = [
  'first',
  'essay',
  'award',
  'milestone',
  'quote',
  'health',
  'custom'
]

export type GrowthCategory =
  | 'first'
  | 'essay'
  | 'life'
  | 'work'
  | 'body'
  | 'honor'
  | 'goal'
  | 'ai'

export const GROWTH_CATEGORIES: Record<GrowthCategory, { label: string; emoji: string }> = {
  first: { label: '第一次', emoji: '🎉' },
  essay: { label: '优秀作文', emoji: '✍️' },
  life: { label: '日常', emoji: '📝' },
  work: { label: '作品', emoji: '🛠️' },
  body: { label: '身体数据', emoji: '📏' },
  honor: { label: '荣誉', emoji: '🏅' },
  goal: { label: '目标与里程碑', emoji: '🎯' },
  ai: { label: 'AI 洞察', emoji: '🌱' }
}

export const GROWTH_CATEGORY_ORDER: GrowthCategory[] = [
  'first',
  'essay',
  'life',
  'work',
  'body',
  'honor',
  'goal',
  'ai'
]

/** 时间线统一条目：手工记录与自动汇总共用一种展示结构 */
export interface GrowthTimelineItem {
  /** 带来源前缀，避免不同集合 id 冲突 */
  id: string
  source:
    | 'moment'
    | 'measurement'
    | 'checkin'
    | 'recording'
    | 'award'
    | 'epic'
    | 'goal'
    | 'insight'
    | 'streak'
  category: GrowthCategory
  date: string
  at: string
  emoji: string
  title: string
  note?: string
  images?: WorkImage[]
  value?: number
  unit?: string
  /** 自动汇总项只读 */
  auto: boolean
  /** 原始记录 id，供手工项编辑/删除 */
  refId?: string
}

export interface CheckinMilestone {
  kind: 'total' | 'streak'
  count: number
  date: string
}

const TOTAL_MILESTONES = [10, 50, 100, 200, 500]
const STREAK_MILESTONES = [7, 30, 100, 365]

export function allMetrics(custom: GrowthMetric[] = []): GrowthMetric[] {
  return [...GROWTH_BUILTIN_METRICS, ...custom].sort(
    (a, b) => (a.sort ?? 99) - (b.sort ?? 99)
  )
}

export function metricById(custom: GrowthMetric[] = [], id: string): GrowthMetric | undefined {
  return allMetrics(custom).find((metric) => metric.id === id)
}

export function measurementsOf(
  measurements: GrowthMeasurement[],
  childId: string,
  metricId: string
): GrowthMeasurement[] {
  return measurements
    .filter((item) => item.childId === childId && item.metricId === metricId)
    .sort((a, b) => (a.date === b.date ? (a.at < b.at ? -1 : 1) : a.date < b.date ? -1 : 1))
}

export function latestMeasurement(
  measurements: GrowthMeasurement[],
  childId: string,
  metricId: string
): GrowthMeasurement | undefined {
  const series = measurementsOf(measurements, childId, metricId)
  return series[series.length - 1]
}

/** 最近两次测量的差值；不足两次时为 undefined */
export function measurementDelta(
  measurements: GrowthMeasurement[],
  childId: string,
  metricId: string
): number | undefined {
  const series = measurementsOf(measurements, childId, metricId)
  if (series.length < 2) return undefined
  return series[series.length - 1].value - series[series.length - 2].value
}

/** 由打卡日期推导累计与连续里程碑；重复调用结果稳定 */
export function buildCheckinMilestones(dates: string[]): CheckinMilestone[] {
  const unique = Array.from(
    new Set(dates.filter((date) => /^\d{4}-\d{2}-\d{2}$/.test(date)))
  ).sort()
  const result: CheckinMilestone[] = []

  for (const threshold of TOTAL_MILESTONES) {
    const date = unique[threshold - 1]
    if (date) result.push({ kind: 'total', count: threshold, date })
  }

  let runStart = 0
  for (let index = 0; index < unique.length; index += 1) {
    if (index > 0 && diffDays(unique[index], unique[index - 1]) !== 1) {
      runStart = index
    }
    const length = index - runStart + 1
    if (STREAK_MILESTONES.includes(length)) {
      result.push({ kind: 'streak', count: length, date: unique[index] })
    }
  }
  return result
}

function categoryOfMoment(kind: GrowthMomentKind): GrowthCategory {
  if (kind === 'first') return 'first'
  if (kind === 'essay') return 'essay'
  if (kind === 'award') return 'honor'
  return 'life'
}

function momentItem(moment: GrowthMoment): GrowthTimelineItem {
  const meta = GROWTH_MOMENT_KINDS[moment.kind]
  const excerpt =
    moment.kind === 'essay' && moment.content
      ? moment.content.replace(/\s+/g, ' ').slice(0, 120)
      : undefined
  return {
    id: `moment:${moment.id}`,
    source: 'moment',
    category: categoryOfMoment(moment.kind),
    date: moment.date,
    at: moment.at,
    emoji: moment.emoji ?? meta.emoji,
    title: moment.title,
    note: moment.note || excerpt,
    images: moment.images,
    auto: false,
    refId: moment.id
  }
}

/** 合并手工记录与各模块自动记录，按时间倒序输出 */
export function buildGrowthTimeline(data: AppData, childId: string): GrowthTimelineItem[] {
  const items: GrowthTimelineItem[] = []
  const metrics = allMetrics(data.growthMetrics ?? [])
  const metricMap = new Map(metrics.map((metric) => [metric.id, metric]))
  const activityMap = new Map(data.activities.map((activity) => [activity.id, activity]))
  const ruleMap = new Map(data.rules.map((rule) => [rule.id, rule]))

  for (const moment of data.growthMoments ?? []) {
    if (moment.childId === childId) items.push(momentItem(moment))
  }

  for (const measurement of data.growthMeasurements ?? []) {
    if (measurement.childId !== childId) continue
    const metric = metricMap.get(measurement.metricId)
    items.push({
      id: `measurement:${measurement.id}`,
      source: 'measurement',
      category: 'body',
      date: measurement.date,
      at: measurement.at,
      emoji: metric?.emoji ?? '📏',
      title: `${metric?.label ?? measurement.metricId} ${measurement.value}${metric?.unit ?? ''}`,
      note: measurement.note,
      images: measurement.images,
      value: measurement.value,
      unit: metric?.unit,
      auto: false,
      refId: measurement.id
    })
  }

  for (const checkin of data.checkins) {
    if (checkin.childId !== childId) continue
    const activity = activityMap.get(checkin.activityId)
    if (activity?.type !== 'work') continue
    items.push({
      id: `checkin:${checkin.id}`,
      source: 'checkin',
      category: 'work',
      date: checkin.date,
      at: checkin.at,
      emoji: activity.emoji,
      title: checkin.note || activity.name,
      note: activity.name,
      images: checkin.images,
      auto: true,
      refId: checkin.id
    })
  }

  for (const recording of data.recordings ?? []) {
    if (recording.childId !== childId) continue
    items.push({
      id: `recording:${recording.id}`,
      source: 'recording',
      category: 'work',
      date: recording.date,
      at: recording.at,
      emoji: '🎬',
      title: recording.title,
      note: '录屏',
      auto: true,
      refId: recording.id
    })
  }

  for (const award of data.awards) {
    if (award.childId !== childId) continue
    const rule = ruleMap.get(award.ruleId)
    items.push({
      id: `award:${award.id}`,
      source: 'award',
      category: 'honor',
      date: award.date,
      at: award.at,
      emoji: rule?.emoji ?? '🏅',
      title: `获得勋章：${rule?.name ?? '荣誉勋章'}`,
      auto: true,
      refId: award.id
    })
  }

  for (const record of data.epicStageRecords ?? []) {
    if (record.childId !== childId) continue
    items.push({
      id: `epic:${record.id}`,
      source: 'epic',
      category: 'honor',
      date: record.date,
      at: record.at,
      emoji: record.stageEmoji || '🗺️',
      title: `通关：${record.stageTitle}`,
      auto: true,
      refId: record.id
    })
  }

  for (const goal of data.goals) {
    if (goal.childId !== childId || !goal.completedAt) continue
    items.push({
      id: `goal:${goal.id}`,
      source: 'goal',
      category: 'goal',
      date: goal.completedAt.slice(0, 10),
      at: goal.completedAt,
      emoji: '🎯',
      title: `完成目标：${goal.name}`,
      auto: true,
      refId: goal.id
    })
  }

  const checkinDates = data.checkins
    .filter((checkin) => checkin.childId === childId)
    .map((checkin) => checkin.date)
  for (const milestone of buildCheckinMilestones(checkinDates)) {
    items.push({
      id: `streak:${milestone.kind}:${milestone.count}`,
      source: 'streak',
      category: 'goal',
      date: milestone.date,
      at: `${milestone.date}T23:59:00.000Z`,
      emoji: milestone.kind === 'total' ? '📚' : '🔥',
      title:
        milestone.kind === 'total'
          ? `累计打卡 ${milestone.count} 次`
          : `连续打卡 ${milestone.count} 天`,
      auto: true
    })
  }

  for (const insight of data.insights ?? []) {
    if (insight.dismissed) continue
    if (insight.childId !== childId && insight.childId !== null) continue
    items.push({
      id: `insight:${insight.id}`,
      source: 'insight',
      category: 'ai',
      date: insight.date,
      at: insight.at,
      emoji: '🌱',
      title: insight.title,
      note: insight.content.slice(0, 120),
      auto: true,
      refId: insight.id
    })
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return a.at < b.at ? 1 : a.at > b.at ? -1 : 0
  })
}
