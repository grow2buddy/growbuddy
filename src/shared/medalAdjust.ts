import type { MedalAdjustment } from './types'

export interface AdjustmentSuggestion {
  /** 建议原因（已去空格） */
  reason: string
  /** 建议金额（取该原因历史出现次数最多的数量，恒为正数） */
  amount: number
  /** 历史出现次数 */
  count: number
}

export interface ManualAdjustSummary {
  /** 高频奖励建议 */
  plus: AdjustmentSuggestion[]
  /** 高频扣减建议 */
  minus: AdjustmentSuggestion[]
  /** 最近一次家长手动调整（方向保留在 amount 正负号里） */
  last: { amount: number; reason: string } | null
}

/** 视为噪声、不进入快捷原因的记录：补偿、初始发放、压测等 */
const NOISE_REASON = /补偿|测试|初始|丢失|抵消|压测/
const DEFAULT_PLUS = ['运动锻炼', '主动做家务', '作业完成认真', '阅读打卡', '表现有进步']
const DEFAULT_MINUS = ['作业未按时完成', '未按时睡觉', '书房未收拾', '游戏超时']
const MAX_PER_SIDE = 4

function cleanReason(reason: string): string {
  return reason.trim().replace(/\s+/g, '')
}

/** 众数：并列时取较小金额，便于作为默认档位 */
function modeAmount(amounts: number[]): number {
  const freq = new Map<number, number>()
  for (const amount of amounts) freq.set(amount, (freq.get(amount) ?? 0) + 1)
  let best = amounts[0] ?? 1
  let bestCount = -1
  for (const [amount, count] of freq) {
    if (count > bestCount || (count === bestCount && amount < best)) {
      best = amount
      bestCount = count
    }
  }
  return best
}

function toSuggestions(
  map: Map<string, { amounts: number[]; count: number }>
): AdjustmentSuggestion[] {
  return [...map.entries()]
    .map(([reason, value]) => ({ reason, amount: modeAmount(value.amounts), count: value.count }))
    .sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason, 'zh'))
    .slice(0, MAX_PER_SIDE)
}

/** 历史建议在前，通用默认项去重补足 */
function mergeDefaults(
  suggestions: AdjustmentSuggestion[],
  defaults: string[]
): AdjustmentSuggestion[] {
  const seen = new Set(suggestions.map((item) => item.reason))
  for (const reason of defaults) {
    if (suggestions.length >= MAX_PER_SIDE) break
    if (seen.has(reason)) continue
    suggestions.push({ reason, amount: 1, count: 0 })
    seen.add(reason)
  }
  return suggestions
}

/**
 * 汇总家长手动勋章调整，供调整页提供快捷金额与常用原因。
 * 只统计 by === 'parent' 的记录；系统自动扣减/退回不参与建议。
 * 电脑端家长中心与手机 / 平板端共用这一份，两端的快捷原因不会漂移。
 */
export function summarizeManualAdjustments(adjustments: MedalAdjustment[]): ManualAdjustSummary {
  const manual = adjustments.filter((item) => item.by === 'parent')
  const plusMap = new Map<string, { amounts: number[]; count: number }>()
  const minusMap = new Map<string, { amounts: number[]; count: number }>()

  for (const item of manual) {
    const reason = cleanReason(item.reason)
    if (!reason || NOISE_REASON.test(reason)) continue
    const abs = Math.abs(item.amount)
    if (abs <= 0) continue
    const target = item.amount >= 0 ? plusMap : minusMap
    const entry = target.get(reason) ?? { amounts: [], count: 0 }
    entry.amounts.push(abs)
    entry.count += 1
    target.set(reason, entry)
  }

  const plus = mergeDefaults(toSuggestions(plusMap), DEFAULT_PLUS)
  const minus = mergeDefaults(toSuggestions(minusMap), DEFAULT_MINUS)

  const last = manual[0]
  return {
    plus,
    minus,
    last: last ? { amount: last.amount, reason: cleanReason(last.reason) } : null
  }
}

/** 快捷金额档位（历史众数集中在 1～3 枚） */
export const ADJUST_QUICK_AMOUNTS = [1, 2, 3]
