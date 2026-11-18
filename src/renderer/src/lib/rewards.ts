import type { Reward, Settings, StockReset } from '@shared/types'
import { monthKey, startOfWeek, yearKey } from './date'
import { isRestDay } from './schedule'

/**
 * 奖励库存的统一语义：
 * - null / undefined = 不限量
 * - 0 = 已兑完
 * - >0 = 剩余可兑换次数
 */

/** 按重置周期返回周期标识：周为周一日期 YYYY-MM-DD，月为 YYYY-MM，年为 YYYY */
export function periodKey(reset: StockReset, date: string): string {
  if (reset === 'weekly') return startOfWeek(date)
  if (reset === 'monthly') return monthKey(date)
  return yearKey(date)
}

/**
 * 季节限制：奖励是否因月份不可兑换。
 * allowedMonths 为非空数组且当前月份不在其中时返回 true。
 */
export function isRewardSeasonBlocked(reward: Reward, today: string): boolean {
  const months = reward.allowedMonths
  if (!months || months.length === 0) return false
  const currentMonth = Number(today.slice(5, 7))
  return !months.includes(currentMonth)
}

/**
 * 日期类型限制：奖励是否因日期类型（工作日/节假日）不可兑换。
 * allowedDays === 'rest' 且当天非休息日 → 受限
 * allowedDays === 'weekday' 且当天为休息日 → 受限
 */
export function isRewardDayBlocked(
  reward: Reward,
  settings: Pick<Settings, 'display'>,
  today: string
): boolean {
  const allowed = reward.allowedDays
  if (!allowed) return false
  const rest = isRestDay(settings.display.holidays, new Date(`${today}T12:00:00`))
  if (allowed === 'rest') return !rest
  return rest // 'weekday'
}

/** 返回奖励的剩余库存，不限量时返回 null。周期奖励跨周期时返回 stockLimit（视为刚重置）。 */
export function getRewardStock(reward: Reward, today: string): number | null {
  const { stock, stockReset, stockPeriod, stockLimit } = reward
  if (stock === null || stock === undefined) return null
  if (!stockReset) return stock
  const currentPeriod = periodKey(stockReset, today)
  if (stockPeriod !== currentPeriod) {
    return stockLimit ?? stock
  }
  return stock
}

/** 奖励是否已兑完（仅有限库存会售罄） */
export function isRewardSoldOut(reward: Reward, today: string): boolean {
  const remaining = getRewardStock(reward, today)
  return remaining !== null && remaining <= 0
}

/** 奖励是否设置了有限库存 */
export function hasLimitedStock(reward: Reward): boolean {
  return reward.stock !== null && reward.stock !== undefined
}

/**
 * 兑换后扣减一次库存。
 * 仅对设置了有限库存的奖励生效，不限量奖励原样返回。
 * 周期奖励跨周期时先重置到 stockLimit 再扣减。
 * 调用方需先通过 isRewardSoldOut 校验库存充足。
 */
export function redeemStock(rewards: Reward[], rewardId: string, today: string): Reward[] {
  return rewards.map((reward) => {
    if (reward.id !== rewardId || !hasLimitedStock(reward)) return reward
    const { stock, stockReset, stockPeriod, stockLimit } = reward
    let nextStock = stock as number
    let nextPeriod = stockPeriod ?? null
    if (stockReset) {
      const currentPeriod = periodKey(stockReset, today)
      if (stockPeriod !== currentPeriod) {
        nextStock = (stockLimit ?? stock ?? 0) as number
        nextPeriod = currentPeriod
      }
    }
    if (nextStock <= 0) return reward
    return { ...reward, stock: nextStock - 1, stockPeriod: nextPeriod }
  })
}

/**
 * 撤销兑换时回补一次库存。
 * 仅对设置了有限库存的奖励生效，不限量奖励原样返回。
 * 周期奖励回补不超过 stockLimit。
 */
export function restoreStock(rewards: Reward[], rewardId: string, today: string): Reward[] {
  return rewards.map((reward) => {
    if (reward.id !== rewardId || !hasLimitedStock(reward)) return reward
    const { stock, stockReset, stockPeriod, stockLimit } = reward
    let nextStock = stock as number
    let nextPeriod = stockPeriod ?? null
    if (stockReset) {
      const currentPeriod = periodKey(stockReset, today)
      if (stockPeriod !== currentPeriod) {
        nextStock = (stockLimit ?? stock ?? 0) as number
        nextPeriod = currentPeriod
      }
    }
    const limit = stockReset ? stockLimit ?? nextStock : Infinity
    if (nextStock >= limit) return { ...reward, stockPeriod: nextPeriod }
    return { ...reward, stock: nextStock + 1, stockPeriod: nextPeriod }
  })
}
