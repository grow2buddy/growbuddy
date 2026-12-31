import type { Activity, AppData, MedalAdjustment } from '@shared/types'
import { activityAppliesToChild } from '@shared/activityScope'
import { isExemptOn } from '@shared/exemptions'
import { addDays, dateKey, nowISO, parseKey, todayKey, uid } from './date'
import { isRestDay } from './schedule'

const DEFAULT_PENALTY = 1
const MAX_PENALTY = 99
/** 最多回溯结算 3 年，避免异常数据导致长时间遍历 */
const MAX_LOOKBACK_DAYS = 1095

export interface SettlementResult {
  data: AppData
  /** 本次新增的漏打扣减 */
  penalties: MedalAdjustment[]
  /** 本次新增的补卡退回 */
  refunds: MedalAdjustment[]
  /** 本次移除的退回记录数（撤销补记后重新变为扣减） */
  removedRefunds: number
}

/** 扣减勋章数归一化：默认 1，范围 1–99 */
export function normalizePenalty(value: unknown): number {
  const amount = Math.round(Number(value) || DEFAULT_PENALTY)
  return Math.max(DEFAULT_PENALTY, Math.min(MAX_PENALTY, amount))
}

/** 指定日期是否属于该项目的必打卡日 */
export function activityRequiredOn(
  activity: Activity,
  holidays: readonly string[],
  date: string
): boolean {
  const mode = activity.requiredDays ?? 'everyday'
  if (mode === 'everyday') return true
  const rest = isRestDay(holidays, parseKey(date))
  return mode === 'holiday' ? rest : !rest
}

function penaltyKey(childId: string, activityId: string, date: string): string {
  return `${childId}|${activityId}|${date}`
}

/**
 * 结算必打卡项目的漏打扣减：
 * - 从 requiredSince（不早于孩子创建日、最多回溯 3 年）结算到昨天；
 * - 漏打生成 penalty 记录，补记则生成 refund 记录，撤销补记会移除退回记录；
 * - 允许勋章余额为负；
 * - 幂等：无变化时返回原 data 引用。
 */
export function settleRequiredPenalties(data: AppData, today = todayKey()): SettlementResult {
  const required = data.activities.filter((activity) => activity.required)
  if (required.length === 0) {
    return { data, penalties: [], refunds: [], removedRefunds: 0 }
  }

  const yesterday = addDays(today, -1)
  const earliest = addDays(today, -MAX_LOOKBACK_DAYS)
  const holidays = data.settings?.display?.holidays ?? []
  const checkinKeys = new Set(
    data.checkins.map((checkin) => penaltyKey(checkin.childId, checkin.activityId, checkin.date))
  )

  const existingAdjustments = data.medalAdjustments ?? []
  const penaltyByKey = new Map<string, MedalAdjustment>()
  const refundByPenalty = new Map<string, MedalAdjustment>()
  for (const item of existingAdjustments) {
    if (item.kind === 'penalty' && item.activityId && item.date) {
      penaltyByKey.set(penaltyKey(item.childId, item.activityId, item.date), item)
    }
    if (item.kind === 'refund' && item.refundOf) {
      refundByPenalty.set(item.refundOf, item)
    }
  }

  const penalties: MedalAdjustment[] = []
  const refunds: MedalAdjustment[] = []
  const removedIds = new Set<string>()

  const settleDate = (childId: string, activity: Activity, date: string): void => {
    const key = penaltyKey(childId, activity.id, date)
    const hasCheckin = checkinKeys.has(key)
    const penalty = penaltyByKey.get(key)
    const refund = penalty ? refundByPenalty.get(penalty.id) : undefined

    if (
      !activity.archived &&
      activityAppliesToChild(activity, childId) &&
      !hasCheckin &&
      !penalty &&
      activityRequiredOn(activity, holidays, date) &&
      // 外出 / 生病等计划性缺勤：这几天不生成漏打扣减
      !isExemptOn(data, childId, date, activity.id)
    ) {
      const record: MedalAdjustment = {
        id: uid('adjust'),
        childId,
        amount: -normalizePenalty(activity.penalty),
        reason: `必打卡「${activity.name}」未完成，自动扣减`,
        at: nowISO(),
        by: 'system',
        activityId: activity.id,
        date,
        kind: 'penalty'
      }
      penalties.push(record)
      penaltyByKey.set(key, record)
    }

    if (penalty && hasCheckin && !refund) {
      const record: MedalAdjustment = {
        id: uid('adjust'),
        childId,
        amount: Math.abs(penalty.amount),
        reason: `补记「${activity.name}」，退回扣减`,
        at: nowISO(),
        by: 'system',
        activityId: activity.id,
        date,
        kind: 'refund',
        refundOf: penalty.id
      }
      refunds.push(record)
      refundByPenalty.set(penalty.id, record)
    } else if (penalty && !hasCheckin && refund) {
      removedIds.add(refund.id)
      refundByPenalty.delete(penalty.id)
    }
  }

  for (const child of data.children) {
    const created = child.createdAt ? dateKey(new Date(child.createdAt)) : earliest
    for (const activity of required) {
      const since = activity.requiredSince ?? today
      const start = [created, since, earliest].reduce((max, value) => (value > max ? value : max))
      if (start > yesterday) continue
      for (let date = start; date <= yesterday; date = addDays(date, 1)) {
        settleDate(child.id, activity, date)
      }
    }
  }

  if (penalties.length === 0 && refunds.length === 0 && removedIds.size === 0) {
    return { data, penalties, refunds, removedRefunds: 0 }
  }

  const medalAdjustments = [
    ...existingAdjustments.filter((item) => !removedIds.has(item.id)),
    ...penalties,
    ...refunds
  ]
  return {
    data: { ...data, medalAdjustments },
    penalties,
    refunds,
    removedRefunds: removedIds.size
  }
}
