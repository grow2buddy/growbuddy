/**
 * 星能钱包（扣款 / 退款）桌面接线（纯函数）。
 *
 * 纯规则在 `@shared/starEnergy`；本 helper 只负责把扣款 / 退款结果合并回 AppData，
 * 不碰存储、toast 与同步。余额不足时原样返回，不允许透支。
 */
import type { AppData } from '@shared/types'
import {
  applySpendStarEnergy,
  applyRefundStarEnergy,
  type SpendInput,
  type RefundInput
} from '@shared/starEnergy'

export type StarEnergySourceKind = NonNullable<SpendInput['sourceKind']>

export interface SpendOutcome {
  data: AppData
  ok: boolean
  insufficient?: boolean
  /** 本次扣款流水 id（成功时存在），撤销退款时回填 relatedLogId */
  spendLogId?: string
}

/** 扣星能；余额不足原样返回 data，ok=false */
export function spendStarEnergy(
  data: AppData,
  input: Omit<SpendInput, 'today' | 'at'>
): SpendOutcome {
  const result = applySpendStarEnergy(data.starEnergyStates ?? [], data.starEnergyLogs ?? [], input)
  if (!result.ok) {
    return { data, ok: false, insufficient: result.insufficient }
  }
  const spendLogId = result.logs[result.logs.length - 1]?.id
  return {
    data: { ...data, starEnergyStates: result.states, starEnergyLogs: result.logs },
    ok: true,
    spendLogId
  }
}

/** 退星能；按成交快照返还，返还额不计入当日产出计数 */
export function refundStarEnergy(
  data: AppData,
  input: Omit<RefundInput, 'today' | 'at'>
): AppData {
  const result = applyRefundStarEnergy(data.starEnergyStates ?? [], data.starEnergyLogs ?? [], input)
  if (!result.ok) return data
  return { ...data, starEnergyStates: result.states, starEnergyLogs: result.logs }
}

/** 查找某兑换记录最近一条星能扣款流水 id（撤销退款回填用） */
export function findSpendLogId(
  data: AppData,
  sourceKind: StarEnergySourceKind,
  sourceId: string
): string | undefined {
  const logs = data.starEnergyLogs ?? []
  for (let i = logs.length - 1; i >= 0; i--) {
    const log = logs[i]
    if (log.direction === 'spend' && log.sourceKind === sourceKind && log.sourceId === sourceId) {
      return log.id
    }
  }
  return undefined
}
