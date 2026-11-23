import type { TokenUsageRecord } from '@shared/types'

export type UsageRange = 'today' | 'week' | 'month'

export const USAGE_RANGES: { key: UsageRange; label: string; days: number }[] = [
  { key: 'today', label: '今日', days: 1 },
  { key: 'week', label: '近 7 天', days: 7 },
  { key: 'month', label: '近 30 天', days: 30 }
]

export interface TokenUsageTotals {
  calls: number
  input: number
  output: number
  total: number
}

export interface TokenUsageModel {
  model: string
  calls: number
  total: number
}

export interface TokenUsageSummary {
  totals: TokenUsageTotals
  models: TokenUsageModel[]
}

const DAY_MS = 24 * 60 * 60 * 1000

/** 统计区间的起点（本地时间），今日从当天 0 点开始，近 N 天包含今天 */
export function usageRangeStart(range: UsageRange, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const days = USAGE_RANGES.find((item) => item.key === range)?.days ?? 1
  return today - (days - 1) * DAY_MS
}

export function summarizeTokenUsage(
  records: TokenUsageRecord[],
  range: UsageRange,
  now: Date = new Date()
): TokenUsageSummary {
  const start = usageRangeStart(range, now)
  const totals: TokenUsageTotals = { calls: 0, input: 0, output: 0, total: 0 }
  const byModel = new Map<string, TokenUsageModel>()
  for (const record of records) {
    const time = Date.parse(record.at)
    if (!Number.isFinite(time) || time < start) continue
    totals.calls += 1
    totals.input += record.inputTokens
    totals.output += record.outputTokens
    totals.total += record.totalTokens
    const key = record.model || '未命名模型'
    const entry = byModel.get(key) ?? { model: key, calls: 0, total: 0 }
    entry.calls += 1
    entry.total += record.totalTokens
    byModel.set(key, entry)
  }
  return {
    totals,
    models: Array.from(byModel.values()).sort((a, b) => b.total - a.total)
  }
}

export function formatTokens(value: number): string {
  return value.toLocaleString('zh-CN')
}
