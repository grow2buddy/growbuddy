/**
 * 奖励与兑换规则：电脑端、手机、平板共用同一套纯函数。
 *
 * 奖励库存的统一语义：
 * - null / undefined = 不限量
 * - 0 = 已兑完
 * - >0 = 剩余可兑换次数
 *
 * 桌面端 `renderer/src/lib/rewards.ts`、`renderer/src/lib/redeem.ts`
 * 都从这里 re-export；手机 / 平板直接引用本文件，保证三端判定一致。
 */

import type { RedeemSettings, Redemption, Reward, StockReset } from './types'
import { isRestDayKey } from './calendar'
import { dateKey, startOfWeek } from './date'

/** 只关心「节假日清单」的设置视图，兼容同步分区里可能缺省 display 的旧数据 */
export type DaySettings = {
  display?: { holidays?: string[] | null } | null
} | null

/**
 * 兑换时段限制：返回非空文案表示当前时间不允许兑换。
 * - redeem.enabled 为 false 时不限制；
 * - 休息日（周末 + 法定假日）全天允许；
 * - 工作日需在 weekdayStart ~ weekdayEnd 之间。
 *
 * 仅用于孩子端兑换前置拦截，家长手动登记不受此限制。
 */
export type RedeemRestrictionSettings =
  | ({
      display?: { holidays?: string[] | null } | null
    } & { redeem?: RedeemSettings | null })
  | null
  | undefined

function parseHHmm(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

export function redeemRestriction(
  settings: RedeemRestrictionSettings,
  now = new Date()
): string | null {
  const redeem = settings?.redeem
  if (!redeem?.enabled) return null
  const holidays = settings?.display?.holidays ?? []
  if (isRestDayKey(holidays, dateKey(now))) return null

  const start = parseHHmm(redeem.weekdayStart)
  const end = parseHHmm(redeem.weekdayEnd)
  const current = now.getHours() * 60 + now.getMinutes()

  if (current < start) {
    return `工作日 ${redeem.weekdayStart} 后才能兑换哦`
  }
  if (current > end) {
    return `工作日兑换截止到 ${redeem.weekdayEnd}，明天再来吧`
  }
  return null
}

/** 按重置周期返回周期标识：周为周一日期 YYYY-MM-DD，月为 YYYY-MM，年为 YYYY */
export function periodKey(reset: StockReset, date: string): string {
  if (reset === 'weekly') return startOfWeek(date)
  if (reset === 'monthly') return date.slice(0, 7)
  return date.slice(0, 4)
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
export function isRewardDayBlocked(reward: Reward, settings: DaySettings, today: string): boolean {
  const allowed = reward.allowedDays
  if (!allowed) return false
  const rest = isRestDayKey(settings?.display?.holidays ?? [], today)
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

/** 某奖励在指定日期被全家（所有孩子合计）兑换的次数 */
export function countRedeemedOn(
  redemptions: Redemption[],
  rewardId: string,
  date: string
): number {
  return redemptions.filter((r) => r.rewardId === rewardId && r.date === date).length
}

/** 某奖励在指定日期被指定孩子兑换的次数（按孩子各自统计） */
export function countRedeemedByChildOn(
  redemptions: Redemption[],
  rewardId: string,
  childId: string,
  date: string
): number {
  return redemptions.filter(
    (r) => r.rewardId === rewardId && r.childId === childId && r.date === date
  ).length
}

/** 某奖励被指定孩子累计兑换的次数（不限日期，含历史全部记录） */
export function countRedeemedByChild(
  redemptions: Redemption[],
  rewardId: string,
  childId: string
): number {
  return redemptions.filter((r) => r.rewardId === rewardId && r.childId === childId).length
}

/** 取指定日期类型对应的每人每日上限；专属字段优先，缺省回退通用 dailyLimit；都未设置返回 null（不限） */
export function dailyLimitFor(reward: Reward, isRest: boolean): number | null {
  const specific = isRest ? reward.restDailyLimit : reward.weekdayDailyLimit
  const limit = specific ?? reward.dailyLimit
  return limit === null || limit === undefined ? null : limit
}

/** 某孩子当日剩余可兑次数；不限每日上限时返回 null */
export function dailyRemaining(
  reward: Reward,
  redemptions: Redemption[],
  today: string,
  childId: string,
  settings: DaySettings
): number | null {
  const isRest = isRestDayKey(settings?.display?.holidays ?? [], today)
  const limit = dailyLimitFor(reward, isRest)
  if (limit === null) return null
  return Math.max(0, limit - countRedeemedByChildOn(redemptions, reward.id, childId, today))
}

/** 单人累计剩余可兑次数；不限单人上限时返回 null */
export function perChildRemaining(
  reward: Reward,
  redemptions: Redemption[],
  childId: string
): number | null {
  if (reward.perChildLimit === null || reward.perChildLimit === undefined) return null
  return Math.max(0, reward.perChildLimit - countRedeemedByChild(redemptions, reward.id, childId))
}

export interface FrequencyBlock {
  reason: 'daily' | 'perChild'
  message: string
}

/**
 * 频次限制校验：先校验该孩子当日（按工作日/节假日取上限）次数，再校验单人累计上限。
 * 未受限返回 null；命中限制返回拦截文案。
 */
export function redeemFrequencyBlock(
  reward: Reward,
  redemptions: Redemption[],
  today: string,
  childId: string,
  settings: DaySettings
): FrequencyBlock | null {
  const isRest = isRestDayKey(settings?.display?.holidays ?? [], today)
  const dayLimit = dailyLimitFor(reward, isRest)
  const dayUsed = countRedeemedByChildOn(redemptions, reward.id, childId, today)
  if (dayLimit !== null && dayUsed >= dayLimit) {
    return {
      reason: 'daily',
      message: `${isRest ? '节假日' : '学习日'}你今天最多兑 ${dayLimit} 次，已兑满`
    }
  }
  if (perChildRemaining(reward, redemptions, childId) === 0) {
    return { reason: 'perChild', message: `累计最多兑 ${reward.perChildLimit} 次，你已兑满` }
  }
  return null
}
