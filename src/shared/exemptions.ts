import type { AppData, DayExemption, MedalAdjustment } from './types'
import { addDays, nowISO, todayKey, uid } from './date'

/** 一个月的豁免额度（天）。超出后家长要再确认一次，防止把「请假」当日常 */
export const EXEMPT_MONTHLY_QUOTA = 10
/** 允许回溯补登记的天数：当天及之前 7 天，再往前只能人工处理 */
export const EXEMPT_BACKFILL_DAYS = 7
/** 单次最多登记多久的外出 */
export const EXEMPT_MAX_SPAN = 60

export const EXEMPT_KIND_LABEL: Record<DayExemption['kind'], string> = {
  trip: '出门旅行',
  sick: '生病在家',
  school: '学校活动',
  other: '其他'
}

/**
 * 豁免范围：
 * - all：这天彻底不算缺勤（罚扣、连续天数、周目标都放过）
 * - required：只放过必打卡项，普通项目照常
 * - activity:<id>：只放过某一个项目（例如只豁免「运动」，刷牙照样要打）
 */
export type DayExemptionScope = 'all' | 'required' | `activity:${string}`

export interface DayExemptionInput {
  childId: string
  startDate: string
  endDate: string
  kind: DayExemption['kind']
  scope: DayExemptionScope
  note?: string
}

export interface ExemptionValidation {
  ok: boolean
  /** 不通过时给家长看的一句话 */
  reason?: string
  /** 起始日期早于今天时，标记为事后补登记 */
  backfill?: boolean
}

function isDateKey(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** 一条豁免是否覆盖某天 */
export function exemptionCovers(exemption: DayExemption, date: string): boolean {
  return exemption.startDate <= date && date <= exemption.endDate
}

/** 一条豁免是否对某个打卡项目生效 */
export function exemptionExemptsActivity(
  exemption: DayExemption,
  activity: { id: string; required?: boolean } | undefined
): boolean {
  if (exemption.scope === 'all') return true
  if (exemption.scope === 'required') return Boolean(activity?.required)
  if (!activity) return false
  return exemption.scope === `activity:${activity.id}`
}

/** 严重级别：all > required > 单项，用于同一天多条豁免时取最强的一条做展示 */
function scopeWeight(scope: DayExemptionScope): number {
  if (scope === 'all') return 3
  if (scope === 'required') return 2
  return 1
}

export function listExemptions(data: AppData, childId: string): DayExemption[] {
  return (data.dayExemptions ?? []).filter((item) => item.childId === childId)
}

/** 某天对某个项目是否处于豁免中；不传项目就是「整天是否豁免」 */
export function isExemptOn(
  data: AppData,
  childId: string,
  date: string,
  activityId?: string
): boolean {
  const activity = activityId
    ? data.activities.find((item) => item.id === activityId)
    : undefined
  return listExemptions(data, childId).some((exemption) => {
    if (!exemptionCovers(exemption, date)) return false
    if (activityId === undefined) return true
    // 项目找不到时只能按 all 兜底，避免因为项目被删就白扣
    if (!activity) return exemption.scope === 'all'
    return exemptionExemptsActivity(exemption, activity)
  })
}

/**
 * 这一天是否整日豁免（连续天数用的口径）。
 * 只认 all / required：单项豁免（只放过运动）不影响「今天算不算有记录」。
 */
export function isDayNeutral(data: AppData, childId: string, date: string): boolean {
  return listExemptions(data, childId).some(
    (exemption) =>
      (exemption.scope === 'all' || exemption.scope === 'required') &&
      exemptionCovers(exemption, date)
  )
}

/** 孩子所有整日豁免的日期集合，连续天数和补签都用它 */
export function neutralDateSet(data: AppData, childId: string): Set<string> {
  const dates = new Set<string>()
  for (const exemption of listExemptions(data, childId)) {
    if (exemption.scope !== 'all' && exemption.scope !== 'required') continue
    for (let date = exemption.startDate; date <= exemption.endDate; date = addDays(date, 1)) {
      dates.add(date)
      // 防御异常数据：区间超过上限就停，避免死循环
      if (dates.size > 3650) return dates
    }
  }
  return dates
}

/** 展开一条豁免覆盖的所有日期，按时间正序 */
export function expandExemptionDates(exemption: DayExemption): string[] {
  const dates: string[] = []
  for (let date = exemption.startDate; date <= exemption.endDate; date = addDays(date, 1)) {
    dates.push(date)
    if (dates.length >= 366) break
  }
  return dates
}

/** 某个月（YYYY-MM）里已经占用的豁免天数，同一天多条只算一天 */
export function monthExemptDays(
  exemptions: readonly DayExemption[],
  childId: string,
  month: string
): number {
  const days = new Set<string>()
  for (const exemption of exemptions) {
    if (exemption.childId !== childId) continue
    for (const date of expandExemptionDates(exemption)) {
      if (date.startsWith(month)) days.add(date)
    }
  }
  return days.size
}

/** 校验一条新登记的豁免；不通过时把原因写成人话 */
export function validateExemption(
  input: DayExemptionInput,
  options: {
    today?: string
    exemptions?: readonly DayExemption[]
  } = {}
): ExemptionValidation {
  const today = options.today ?? todayKey()
  if (!isDateKey(input.startDate) || !isDateKey(input.endDate)) {
    return { ok: false, reason: '日期格式不对，需要 YYYY-MM-DD' }
  }
  if (input.startDate > input.endDate) {
    return { ok: false, reason: '开始日期不能晚于结束日期' }
  }
  const span = expandExemptionDates({
    id: 'probe',
    childId: input.childId,
    startDate: input.startDate,
    endDate: input.endDate,
    kind: input.kind,
    scope: input.scope,
    createdBy: 'parent',
    createdAt: nowISO()
  }).length
  if (span > EXEMPT_MAX_SPAN) {
    return { ok: false, reason: `一次最多登记 ${EXEMPT_MAX_SPAN} 天，长时间外出请分段登记` }
  }
  const backfill = input.startDate < today
  if (input.startDate < addDays(today, -EXEMPT_BACKFILL_DAYS)) {
    return {
      ok: false,
      reason: `只能补登记最近 ${EXEMPT_BACKFILL_DAYS} 天内的外出，更早的请手动说明`
    }
  }
  if (options.exemptions) {
    const month = input.startDate.slice(0, 7)
    const existing = monthExemptDays(options.exemptions, input.childId, month)
    if (existing + span > EXEMPT_MONTHLY_QUOTA) {
      return {
        ok: false,
        reason: `${month} 已经豁免 ${existing} 天，再加 ${span} 天会超过每月 ${EXEMPT_MONTHLY_QUOTA} 天的额度`
      }
    }
  }
  return { ok: true, backfill }
}

/** 新建一条豁免记录（未落库，由 store 提交） */
export function makeDayExemption(input: DayExemptionInput, backfill = false): DayExemption {
  return {
    id: uid('exempt'),
    childId: input.childId,
    startDate: input.startDate,
    endDate: input.endDate,
    kind: input.kind,
    scope: input.scope,
    note: input.note?.trim() || undefined,
    createdBy: 'parent',
    createdAt: nowISO(),
    ...(backfill ? { backfill: true } : {})
  }
}

function scopeMatchesExemption(scope: DayExemptionScope, activityId: string | undefined): boolean {
  if (scope === 'all') return true
  if (scope === 'required') return true
  return Boolean(activityId) && scope === `activity:${activityId}`
}

/**
 * 补登记过去的豁免时，把已经扣掉的勋章用「冲正」记录补回来。
 * 不删除原 penalty 记录，保持账本可审计；同一条 penalty 只冲正一次。
 */
export function reverseExemptPenalties(
  data: AppData,
  exemption: DayExemption
): { data: AppData; reversals: MedalAdjustment[] } {
  const existing = data.medalAdjustments ?? []
  const alreadyReversed = new Set(
    existing.filter((item) => item.kind === 'exempt' && item.refundOf).map((item) => item.refundOf)
  )
  const reversals: MedalAdjustment[] = []
  for (const item of existing) {
    if (item.kind !== 'penalty') continue
    if (item.childId !== exemption.childId) continue
    if (!item.date || !exemptionCovers(exemption, item.date)) continue
    if (!scopeMatchesExemption(exemption.scope, item.activityId)) continue
    if (alreadyReversed.has(item.id)) continue
    reversals.push({
      id: uid('adjust'),
      childId: item.childId,
      amount: Math.abs(item.amount),
      reason: `${EXEMPT_KIND_LABEL[exemption.kind]}豁免，退回漏打扣减`,
      at: nowISO(),
      by: 'system',
      activityId: item.activityId,
      date: item.date,
      kind: 'exempt',
      refundOf: item.id
    })
  }
  if (reversals.length === 0) return { data, reversals }
  return { data: { ...data, medalAdjustments: [...existing, ...reversals] }, reversals }
}

/** 某天正在生效的最强豁免，给界面写文案用 */
export function activeExemptionOn(
  data: AppData,
  childId: string,
  date: string
): DayExemption | undefined {
  return listExemptions(data, childId)
    .filter((exemption) => exemptionCovers(exemption, date))
    .sort((a, b) => scopeWeight(b.scope) - scopeWeight(a.scope))[0]
}

/** 行程区间文案：同月写「12月24日～26日」，跨月写全 */
export function exemptionRangeLabel(exemption: DayExemption): string {
  const [sy, sm, sd] = exemption.startDate.split('-').map(Number)
  const [ey, em, ed] = exemption.endDate.split('-').map(Number)
  if (exemption.startDate === exemption.endDate) return `${sm}月${sd}日`
  if (sy === ey && sm === em) return `${sm}月${sd}日～${ed}日`
  return `${sm}月${sd}日～${em}月${ed}日`
}

export function exemptionScopeLabel(scope: DayExemptionScope, activityName?: string): string {
  if (scope === 'all') return '全天豁免'
  if (scope === 'required') return '只放过必打卡项'
  return `只放过「${activityName ?? '指定项目'}」`
}

/** 孩子端一句话：「在外婆家，回来再打卡也不掉连续」 */
export function exemptionKidText(exemption: DayExemption): string {
  const where = exemption.note?.trim()
  return where ? `${where}，回来再打卡也不掉连续` : '这几天在外，回来再打卡也不掉连续'
}
