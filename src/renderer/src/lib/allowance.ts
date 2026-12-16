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

/** 每周规则默认要求本周期记满 2 次才发放 */
export const DEFAULT_ALLOWANCE_MIN_RECORDS = 2

/** 每周规则的达标记账次数（1–7，缺省 2） */
export function allowanceMinRecords(rule: LedgerAllowance): number {
  const raw = Number(rule.minRecords)
  if (!Number.isFinite(raw)) return DEFAULT_ALLOWANCE_MIN_RECORDS
  return Math.min(7, Math.max(1, Math.round(raw)))
}

/** 周期内孩子手动记账的笔数（自动发放的账目不计入） */
export function allowanceRecordedCount(
  entries: LedgerEntry[],
  childId: string,
  period: AllowancePeriod,
  key: string
): number {
  const start = periodStart(period, key)
  const end = period === 'weekly' ? addDays(key, 6) : endOfMonth(start)
  let count = 0
  for (const entry of entries) {
    if (entry.childId !== childId || !isManualLedgerEntry(entry)) continue
    if (entry.date < start || entry.date > end) continue
    count += 1
  }
  return count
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
 * 开启「记账达标」时，每周规则要求上一周至少记满 minRecords 次（默认 2）才发放；
 * 未达标的周期直接按已结算推进、不做补发，只打一条 info 日志留痕。
 */
export function settleAllowances(data: AppData, today = todayKey()): AllowanceSettlement {
  const rules = data.ledgerAllowances ?? []
  if (rules.length === 0) return { data, grants: [] }

  const entries = [...(data.ledger ?? [])]
  const grants: AllowanceGrant[] = []
  let ledgerChanged = false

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

      // 规则生效当周不参与判定，避免启用后被算作一整周
      if (rule.requireStreak && periodStart(rule.period, period) < rule.startDate) continue

      if (rule.requireStreak) {
        const required = allowanceMinRecords(rule)
        const recorded = allowanceRecordedCount(entries, rule.childId, rule.period, period)
        if (recorded < required) {
          // 未达标也推进结算点：已错过的周期不回头补发，这里留痕便于排查
          console.info('[零花钱] 周期未达标，未发放', {
            childId: rule.childId,
            period,
            recorded,
            required
          })
          continue
        }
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

export interface AllowancePeriodResult {
  /** 周期键：周为周一日期，月为 YYYY-MM */
  period: string
  label: string
  recorded: number
  required: number
  /** 该周期是否已按规则发放 */
  granted: boolean
}

export interface AllowanceStatus {
  rule: LedgerAllowance
  currentPeriod: string
  /** 本周期孩子手动记账笔数 */
  recorded: number
  /** 达标所需笔数（未开启达标要求时为 0） */
  required: number
  /** 周期总天数，用于文案里的「本周 / 本月」 */
  total: number
  qualified: boolean
  /** 还差几笔达标 */
  remaining: number
  nextGrantDate: string
  /** 上一周期结果：已结算但没发放时用来告诉孩子原因 */
  lastPeriod: AllowancePeriodResult | null
}

/** 给界面展示当前周期的达标进度、上次发放结果与下次发放日期 */
export function allowanceStatusOf(
  data: AppData,
  childId: string,
  today = todayKey()
): AllowanceStatus | null {
  const rule = (data.ledgerAllowances ?? []).find((item) => item.childId === childId)
  if (!rule || !rule.enabled) return null

  const entries = data.ledger ?? []
  const currentPeriod = allowancePeriodOf(rule.period, today)
  const required = rule.requireStreak ? allowanceMinRecords(rule) : 0
  const recorded = allowanceRecordedCount(entries, childId, rule.period, currentPeriod)
  const total = allowancePeriodDays(rule.period, currentPeriod).length
  const nextPeriod = nextAllowancePeriod(rule.period, currentPeriod)

  const previous = previousAllowancePeriod(rule.period, currentPeriod)
  const settled = rule.lastSettledPeriod
  let lastPeriod: AllowancePeriodResult | null = null
  if (settled && settled >= previous && periodStart(rule.period, previous) >= rule.startDate) {
    const lastRecorded = allowanceRecordedCount(entries, childId, rule.period, previous)
    // 是否真的发放过，以账本里该周期的自动发放条目为准（note 带周期标签）
    const label = allowancePeriodLabel(rule.period, previous)
    const granted = entries.some(
      (entry) =>
        entry.childId === childId && entry.allowanceId === rule.id && entry.note.includes(label)
    )
    lastPeriod = {
      period: previous,
      label,
      recorded: lastRecorded,
      required,
      granted
    }
  }

  return {
    rule,
    currentPeriod,
    recorded,
    required,
    total,
    qualified: required === 0 || recorded >= required,
    remaining: Math.max(0, required - recorded),
    nextGrantDate: rule.period === 'weekly' ? nextPeriod : `${nextPeriod}-01`,
    lastPeriod
  }
}
