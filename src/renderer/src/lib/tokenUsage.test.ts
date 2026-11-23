import { describe, expect, it } from 'vitest'
import type { TokenUsageRecord } from '@shared/types'
import { formatTokens, summarizeTokenUsage, usageRangeStart } from './tokenUsage'

function record(at: Date, overrides: Partial<TokenUsageRecord> = {}): TokenUsageRecord {
  return {
    id: `usage-${at.getTime()}-${overrides.model ?? 'm'}`,
    at: at.toISOString(),
    providerId: 'openai',
    model: 'gpt-4o-mini',
    inputTokens: 100,
    outputTokens: 20,
    totalTokens: 120,
    ...overrides
  }
}

describe('usageRangeStart', () => {
  const now = new Date(2026, 10, 23, 15, 30, 0)

  it('今日从当天 0 点开始', () => {
    expect(usageRangeStart('today', now)).toBe(new Date(2026, 10, 23).getTime())
  })

  it('近 7 天包含今天在内的 7 个自然日', () => {
    expect(usageRangeStart('week', now)).toBe(new Date(2026, 10, 17).getTime())
  })

  it('近 30 天包含今天在内的 30 个自然日', () => {
    expect(usageRangeStart('month', now)).toBe(new Date(2026, 9, 25).getTime())
  })
})

describe('summarizeTokenUsage', () => {
  const now = new Date(2026, 10, 23, 15, 30, 0)
  const records: TokenUsageRecord[] = [
    record(new Date(2026, 10, 23, 9, 0)),
    record(new Date(2026, 10, 23, 14, 0), {
      model: 'gpt-4o',
      inputTokens: 200,
      outputTokens: 50,
      totalTokens: 250
    }),
    record(new Date(2026, 10, 22, 20, 0)),
    record(new Date(2026, 10, 10, 8, 0), {
      model: 'gpt-4o',
      inputTokens: 300,
      outputTokens: 100,
      totalTokens: 400
    }),
    record(new Date(2026, 8, 1, 8, 0))
  ]

  it('今日只统计当天记录', () => {
    const summary = summarizeTokenUsage(records, 'today', now)
    expect(summary.totals).toEqual({ calls: 2, input: 300, output: 70, total: 370 })
    expect(summary.models.map((item) => item.model)).toEqual(['gpt-4o', 'gpt-4o-mini'])
    expect(summary.models[0]).toMatchObject({ calls: 1, total: 250 })
  })

  it('近 7 天包含今天与前一天', () => {
    const summary = summarizeTokenUsage(records, 'week', now)
    expect(summary.totals.calls).toBe(3)
    expect(summary.totals.total).toBe(490)
  })

  it('近 30 天包含更早的记录并按模型消耗降序排列', () => {
    const summary = summarizeTokenUsage(records, 'month', now)
    expect(summary.totals.calls).toBe(4)
    expect(summary.totals.total).toBe(890)
    expect(summary.models[0].model).toBe('gpt-4o')
    expect(summary.models[0].total).toBe(650)
    expect(summary.models[1].model).toBe('gpt-4o-mini')
  })

  it('忽略时间戳无效的记录，空模型归为未命名模型', () => {
    const summary = summarizeTokenUsage(
      [
        { ...record(new Date(2026, 10, 23, 10, 0)), at: 'not-a-date' },
        record(new Date(2026, 10, 23, 11, 0), { model: '' })
      ],
      'today',
      now
    )
    expect(summary.totals.calls).toBe(1)
    expect(summary.models[0].model).toBe('未命名模型')
  })

  it('没有记录时返回零值', () => {
    expect(summarizeTokenUsage([], 'month', now)).toEqual({
      totals: { calls: 0, input: 0, output: 0, total: 0 },
      models: []
    })
  })
})

describe('formatTokens', () => {
  it('按本地数字格式展示千分位', () => {
    expect(formatTokens(1234)).toBe((1234).toLocaleString('zh-CN'))
    expect(formatTokens(0)).toBe('0')
  })
})
