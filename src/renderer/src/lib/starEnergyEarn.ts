/**
 * 学习事件 → 星能产出的桌面接线（纯函数）。
 *
 * 纯规则在 `@shared/starEnergy`；本 helper 只负责：
 *  - 读取当前孩子的产出规则（非法 / 缺失回落默认）；
 *  - 调用产出纯函数，把更新后的状态与流水合并回 AppData；
 *  - 不碰存储、toast 与同步，桌面 action 拿到结果后自行提交。
 *
 * 计奖口径见 docs/buddy.md §7：唯一来源是学习板块，
 * 以 (childId, kind, sourceId) 幂等，分类日限 + 总日限 5。
 */
import type { AppData } from '@shared/types'
import type { StarEnergyRules, StarEnergyStudyKind } from '@shared/types'
import {
  applyEarnStarEnergy,
  normalizeStarEnergyRules,
  type EarnBlockReason
} from '@shared/starEnergy'

export interface StudyEarnInput {
  childId: string
  kind: StarEnergyStudyKind
  /** 来源事件唯一 id；复习类可用 `卡片id:复习时间戳` 区分不同次 */
  sourceId: string
  /** 计奖自然日 YYYY-MM-DD（按事件发生时间，非提交时间）；缺省今天 */
  today?: string
  /** 发生时间 ISO；缺省现在 */
  at?: string
}

export interface StudyEarnOutcome {
  /** 合并了星能状态 / 流水的新 data（未提交） */
  data: AppData
  earned: number
  reason?: EarnBlockReason
}

/** 对单个学习事件结算星能；不满足条件时原样返回 data，不抛错 */
export function earnStudyStarEnergy(data: AppData, input: StudyEarnInput): StudyEarnOutcome {
  const rules: StarEnergyRules = normalizeStarEnergyRules(data.settings?.starEnergy)
  const result = applyEarnStarEnergy(data.starEnergyStates ?? [], data.starEnergyLogs ?? [], {
    childId: input.childId,
    kind: input.kind,
    sourceId: input.sourceId,
    rules,
    today: input.today,
    at: input.at
  })
  return {
    data: {
      ...data,
      starEnergyStates: result.states,
      starEnergyLogs: result.logs
    },
    earned: result.earned,
    reason: result.reason
  }
}
