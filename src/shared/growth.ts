import type { GrowthMetric, GrowthMomentKind } from './types'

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
