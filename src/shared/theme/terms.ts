import type { TermKey, TermTable } from './types'

/**
 * 默认词表：引擎口径，任何主题缺失的 key 都回落到这里。
 * 家长端永远使用这份表，不读主题。
 */
export const DEFAULT_TERMS: TermTable = {
  checkin: '打卡',
  coin: '积分',
  streak: '连续天数',
  reward: '奖励',
  redeem: '兑换',
  medal: '勋章',
  quest: '目标',
  level: '等级',
  shop: '商店',
  fragment: '碎片',
  energy: '能量',
  pet: '养成',
  profile: '成长档案',
  report: '周报',
  homework: '作业',
  pocketMoney: '零花钱',
  rank: '排行榜',
  theme: '主题'
}

export type TermMode = 'theme' | 'plain'

/**
 * 取词。
 * - plain：始终返回默认词（家长端、或家长关掉了主题术语）。
 * - theme：优先主题词，缺失回落默认词。
 */
export function termLabel(
  key: TermKey,
  terms: Partial<TermTable> | undefined,
  mode: TermMode = 'theme'
): string {
  if (mode === 'plain') return DEFAULT_TERMS[key]
  const value = terms?.[key]
  return value && value.trim() ? value.trim() : DEFAULT_TERMS[key]
}