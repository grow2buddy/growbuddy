import type { AppData } from '@shared/types'
import { addDays, dateKey, todayKey } from './date'

/** 单日勋章收支与结余 */
export interface MedalFinanceDay {
  /** YYYY-MM-DD */
  date: string
  /** 当日收入：获奖勋章 + 正向调整 */
  income: number
  /** 当日支出：兑换消耗 + 负向调整绝对值 */
  expense: number
  /** 当日净额：收入 − 支出 */
  net: number
  /** 当日末累计结余（含区间起点之前的基线） */
  balance: number
}

export interface MedalFinanceSummary {
  days: MedalFinanceDay[]
  /** 区间内收入合计 */
  income: number
  /** 区间内支出合计 */
  expense: number
  /** 区间内净额合计 */
  net: number
  /** 区间起点前一日末结余（曲线基线） */
  startBalance: number
  /** 区间最后一日末结余（应与当前余额一致） */
  endBalance: number
}

interface DayBucket {
  income: number
  expense: number
}

/**
 * 统计某个孩子在最近 `days` 天内的勋章收支与结余走势。
 *
 * 口径与 `balanceOf` 保持一致：余额 = 累计获奖 + 调整 − 兑换；
 * - 收入：打卡获奖（awards.medals，缺省 1）+ 正向调整
 * - 支出：兑换消耗（redemptions.cost）+ 负向调整绝对值
 * - 结余曲线先按全量记录滚动出基线，再在区间内逐日叠加当日净额，
 *   因此曲线末点等于当前持有余额。
 */
export function medalFinanceSeries(
  data: AppData,
  childId: string,
  days: number
): MedalFinanceSummary {
  const bucket = new Map<string, DayBucket>()
  const bump = (date: string, income: number, expense: number) => {
    const row = bucket.get(date) ?? { income: 0, expense: 0 }
    row.income += income
    row.expense += expense
    bucket.set(date, row)
  }

  for (const award of data.awards ?? []) {
    if (award.childId !== childId) continue
    bump(award.date, award.medals ?? 1, 0)
  }
  for (const adjustment of data.medalAdjustments ?? []) {
    if (adjustment.childId !== childId) continue
    // 校准/删除审计只用于展示，不参与余额与曲线
    if (adjustment.kind === 'calibration' || adjustment.kind === 'deduction') continue
    const date = adjustment.date ?? dateKey(new Date(adjustment.at))
    if (adjustment.amount >= 0) bump(date, adjustment.amount, 0)
    else bump(date, 0, -adjustment.amount)
  }
  for (const redemption of data.redemptions ?? []) {
    if (redemption.childId !== childId) continue
    bump(redemption.date, 0, redemption.cost)
  }

  // 全量按日滚动，得到每个日期末的累计结余，作为区间基线
  const allDates = [...bucket.keys()].sort()
  const balanceByDate = new Map<string, number>()
  let running = 0
  for (const date of allDates) {
    const row = bucket.get(date)!
    running += row.income - row.expense
    balanceByDate.set(date, running)
  }

  const today = todayKey()
  const start = addDays(today, -(days - 1))

  let startBalance = 0
  for (const date of allDates) {
    if (date < start) startBalance = balanceByDate.get(date)!
    else break
  }

  const dayList: MedalFinanceDay[] = []
  let prev = startBalance
  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = addDays(today, -offset)
    const row = bucket.get(date) ?? { income: 0, expense: 0 }
    const net = row.income - row.expense
    const balance = prev + net
    prev = balance
    dayList.push({ date, income: row.income, expense: row.expense, net, balance })
  }

  const income = dayList.reduce((sum, day) => sum + day.income, 0)
  const expense = dayList.reduce((sum, day) => sum + day.expense, 0)

  return {
    days: dayList,
    income,
    expense,
    net: income - expense,
    startBalance,
    endBalance: dayList.length > 0 ? dayList[dayList.length - 1].balance : startBalance
  }
}
