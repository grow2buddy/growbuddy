import type {
  AllowancePeriod,
  AppData,
  LedgerAllowance,
  LedgerEntry
} from '@shared/types'
import {
  addDays,
  endOfMonth,
  formatCN,
  monthKey,
  nowISO,
  pad2,
  startOfMonth,
  startOfWeek,
  todayKey,
  uid
} from './date'

/** 单个周期最多往前补结算的数量，防止异常数据造成死循环 */
const MAX_SETTLE_PERIODS = 120

export const ALLOWANCE_PERIOD_LABEL: Record<AllowancePeriod, string> = {
  weekly: '每周',
  monthly: '每月'
}

function shiftMonthKey(key: string, delta: number): string {
  const [year, month] = key.split('-').map(Number)
  const date = new Date(year, month - 1 + delta, 1)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

/** 当前日期所在周期：周返回周一日期，月返回 YYYY-MM */
export function allowancePeriodOf(period: AllowancePeriod, date: string): string {
  return period === 'weekly' ? startOfWeek(date) : monthKey(date)
}

export function nextAllowancePeriod(period: AllowancePeriod, key: string): string {
  return period === 'weekly' ? addDays(key, 7) : shiftMonthKey(key, 1)
}

export function previousAllowancePeriod(period: AllowancePeriod, key: string): string {
  return period === 'weekly' ? addDays(key, -7) : shiftMonthKey(key, -1)
}

/** 周期的第一天，用于和规则生效日期比较 */
function periodStart(period: AllowancePeriod, key: string): string {
  return period === 'weekly' ? key : startOfMonth(`${key}-01`)
}

/** 周期内的所有自然日 */
export function allowancePeriodDays(period: AllowancePeriod, key: string): string[] {
  if (period === 'weekly') {
    return Array.from({ length: 7 }, (_, index) => addDays(key, index))
  }
  const start = startOfMonth(`${key}-01`)
  const end = endOfMonth(start)
  const days: string[] = []
  let cursor = start
  while (cursor <= end) {
    days.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return days
}

export function allowancePeriodLabel(period: AllowancePeriod, key: string): string {
  if (period === 'weekly') return `${formatCN(key)}–${formatCN(addDays(key, 6))}`
  return `${key.slice(0, 4)}年${Number(key.slice(5, 7))}月`
}

/** 自动发放的账目不计入“连续记账”等习惯统计 */
export function isManualLedgerEntry(entry: LedgerEntry): boolean {
  return !entry.allowanceId
}

export function manualLedgerEntries(entries: LedgerEntry[]): LedgerEntry[] {
  return entries.filter(isManualLedgerEntry)
}

export interface AllowanceGrant {
  childId: string
  amount: number
  period: AllowancePeriod
  periodKey: string
  note: string
}

export interface AllowanceSettlement {
  data: AppData
  grants: AllowanceGrant[]
}

/**
 * 结算已结束周期的零花钱。
 * 每周规则在新的一周开始时结算上一周，每月规则在月初结算上个月；
 * 开启「连续记账」时，上一周期每一天都要有孩子手动记的账才发放。
 */
export function settleAllowances(data: AppData, today = todayKey()): AllowanceSettlement {
  const rules = data.ledgerAllowances ?? []
  if (rules.length === 0) return { data, grants: [] }

  const entries = [...(data.ledger ?? [])]
  const grants: AllowanceGrant[] = []
  let ledgerChanged = false

  const recordedDatesOf = (childId: string): Set<string> => {
    const dates = new Set<string>()
    for (const entry of entries) {
      if (entry.childId === childId && isManualLedgerEntry(entry)) dates.add(entry.date)
    }
    return dates
  }

  const nextRules = rules.map((rule) => {
    if (!rule.enabled || rule.amount <= 0) return rule

    const current = allowancePeriodOf(rule.period, today)
    let settled = rule.lastSettledPeriod ?? previousAllowancePeriod(rule.period, current)
    // 异常数据（结算点落在当前周期或未来）时回退到上一周期，避免漏发或重复发放
    if (settled >= current) settled = previousAllowancePeriod(rule.period, current)

    let changed = settled !== rule.lastSettledPeriod
    let lastEntryId = rule.lastEntryId

    for (let guard = 0; guard < MAX_SETTLE_PERIODS; guard += 1) {
      const period = nextAllowancePeriod(rule.period, settled)
      if (period >= current) break
      settled = period
      changed = true

      // 连续记账规则要求整个周期都在规则生效之后，避免启用当周被算作一整周
      if (rule.requireStreak && periodStart(rule.period, period) < rule.startDate) continue

      if (rule.requireStreak) {
        const days = allowancePeriodDays(rule.period, period)
        const dates = recordedDatesOf(rule.childId)
        if (!days.every((day) => dates.has(day))) continue
      }

      const note = `自动零花钱 · ${allowancePeriodLabel(rule.period, period)}`
      const entry: LedgerEntry = {
        id: uid('ledger'),
        childId: rule.childId,
        direction: 'income',
        amount: rule.amount,
        note,
        date: today,
        at: nowISO(),
        by: 'parent',
        allowanceId: rule.id
      }
      entries.push(entry)
      grants.push({
        childId: rule.childId,
        amount: rule.amount,
        period: rule.period,
        periodKey: period,
        note
      })
      ledgerChanged = true
      lastEntryId = entry.id
    }

    if (!changed) return rule
    return { ...rule, lastSettledPeriod: settled, lastEntryId }
  })

  if (!ledgerChanged && nextRules.every((rule, index) => rule === rules[index])) {
    return { data, grants: [] }
  }

  return {
    data: {
      ...data,
      ledger: ledgerChanged ? entries : data.ledger,
      ledgerAllowances: nextRules
    },
    grants
  }
}

export interface AllowanceStatus {
  rule: LedgerAllowance
  currentPeriod: string
  recorded: number
  total: number
  nextGrantDate: string
}

/** 给界面展示当前周期的达标进度与下次发放日期 */
export function allowanceStatusOf(
  data: AppData,
  childId: string,
  today = todayKey()
): AllowanceStatus | null {
  const rule = (data.ledgerAllowances ?? []).find((item) => item.childId === childId)
  if (!rule || !rule.enabled) return null

  const currentPeriod = allowancePeriodOf(rule.period, today)
  const days = allowancePeriodDays(rule.period, currentPeriod)
  const dates = new Set(
    (data.ledger ?? [])
      .filter((entry) => entry.childId === childId && isManualLedgerEntry(entry))
      .map((entry) => entry.date)
  )
  const nextPeriod = nextAllowancePeriod(rule.period, currentPeriod)

  return {
    rule,
    currentPeriod,
    recorded: days.filter((day) => dates.has(day)).length,
    total: days.length,
    nextGrantDate: rule.period === 'weekly' ? nextPeriod : `${nextPeriod}-01`
  }
}
