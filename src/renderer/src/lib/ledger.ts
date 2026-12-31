import type { Activity, LedgerDirection, LedgerEntry } from '@shared/types'
import { activityAppliesToChild } from '@shared/activityScope'
import { addDays, endOfWeek, startOfWeek, todayKey } from './date'

/** 分 -> "5.00" */
export function formatMoney(cents: number): string {
  const value = Number(cents)
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0
  return (safe / 100).toFixed(2)
}

/** 分 -> "¥5.00" */
export function formatMoneyCN(cents: number): string {
  return `¥${formatMoney(cents)}`
}

/** 金额输入 -> 分；非法、0、超过 9999.99 元返回 null */
export function parseMoney(input: string): number | null {
  const text = input.trim()
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(text)) return null
  const cents = Math.round(Number(text) * 100)
  if (!Number.isFinite(cents) || cents <= 0 || cents > 999999) return null
  return cents
}

export function ledgerEntriesOf(entries: LedgerEntry[], childId: string): LedgerEntry[] {
  return entries.filter((entry) => entry.childId === childId)
}

export function ledgerSummary(entries: LedgerEntry[]): {
  income: number
  expense: number
  balance: number
} {
  let income = 0
  let expense = 0
  for (const entry of entries) {
    if (entry.direction === 'income') income += entry.amount
    else expense += entry.amount
  }
  return { income, expense, balance: income - expense }
}

/** month 形如 YYYY-MM */
export function monthSummary(
  entries: LedgerEntry[],
  month: string
): { income: number; expense: number; count: number } {
  const inMonth = entries.filter((entry) => entry.date.slice(0, 7) === month)
  const { income, expense } = ledgerSummary(inMonth)
  return { income, expense, count: inMonth.length }
}

/** 本周（周一至周日）记账笔数 */
export function weekCount(entries: LedgerEntry[], today = todayKey()): number {
  const start = startOfWeek(today)
  const end = endOfWeek(today)
  return entries.filter((entry) => entry.date >= start && entry.date <= end).length
}

/** 连续记账天数：今天有记录从今天数，否则从昨天数；中断即为 0。自动发放不算孩子记账 */
export function ledgerStreak(entries: LedgerEntry[], today = todayKey()): number {
  const dates = new Set(entries.filter((entry) => !entry.allowanceId).map((entry) => entry.date))
  let cursor = dates.has(today) ? today : addDays(today, -1)
  let streak = 0
  while (dates.has(cursor)) {
    streak += 1
    cursor = addDays(cursor, -1)
  }
  return streak
}

/** 日期倒序、同日按下单时间倒序 */
export function sortLedger(entries: LedgerEntry[]): LedgerEntry[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1
    return a.at < b.at ? 1 : -1
  })
}

export function groupLedgerByDate(
  entries: LedgerEntry[]
): { date: string; income: number; expense: number; entries: LedgerEntry[] }[] {
  const groups: { date: string; income: number; expense: number; entries: LedgerEntry[] }[] = []
  for (const entry of sortLedger(entries)) {
    let group = groups[groups.length - 1]
    if (!group || group.date !== entry.date) {
      group = { date: entry.date, income: 0, expense: 0, entries: [] }
      groups.push(group)
    }
    if (entry.direction === 'income') group.income += entry.amount
    else group.expense += entry.amount
    group.entries.push(entry)
  }
  return groups
}

/** 找到未归档且触发方向匹配的内置记账项目（按孩子限定范围过滤） */
export function findLedgerTriggerActivity(
  activities: Activity[],
  direction: LedgerDirection,
  childId?: string | null
): Activity | undefined {
  return activities.find(
    (activity) =>
      !activity.archived &&
      activity.ledgerTrigger === direction &&
      activityAppliesToChild(activity, childId)
  )
}
