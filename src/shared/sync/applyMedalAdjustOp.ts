/**
 * 手机 / 平板端给孩子增减勋章：三端共用同一套校验与落库规则。
 *
 * - 手机端入队前先用 `medalAdjustBlockReason` 预检，避免白等一次同步；
 * - 电脑端收到 `medal.adjust` 后用 `applyMedalAdjustOp` 做最终裁决：
 *   孩子是否还在、扣减是否超过当前余额，全部以电脑端数据为准，
 *   操作人一律记成 `parent`，时间以电脑端落库时间为准；
 * - 手机本地缓存重放未提交操作时也走同一函数，保证离线期间看到的余额一致。
 */

import type { AppData, MedalAdjustment } from '../types'
import { medalBalanceOf } from '../habits'

/** 调整校验只依赖这些字段，桌面端 AppData 与手机端同步分区都能直接传进来 */
export interface MedalAdjustContext {
  children: readonly { id: string }[]
  awards: readonly AppData['awards'][number][]
  medalAdjustments: readonly MedalAdjustment[]
  redemptions: readonly AppData['redemptions'][number][]
}

export interface MedalAdjustOptions {
  /** 落库时间（ISO） */
  nowISO: string
}

export type MedalAdjustResult =
  | { ok: true; duplicate: true }
  | { ok: true; duplicate: false; record: MedalAdjustment; balance: number }
  | { ok: false; error: string }

export const MEDAL_ADJUST_REASON_LIMIT = 40
/** 单次调整上限：防止手滑多打一个零，正常奖励/扣减远低于这个数 */
export const MEDAL_ADJUST_MAX_AMOUNT = 99

/**
 * 返回不能调整的原因；null 表示可以调整。
 * 文案会显示在手机端弹层里，尽量口语化并说明还差多少。
 */
export function medalAdjustBlockReason(
  ctx: MedalAdjustContext,
  input: { childId: string; amount: number; reason: string }
): string | null {
  const childId = input.childId
  if (!childId || !ctx.children.some((child) => child.id === childId)) {
    return '找不到对应的孩子'
  }
  const amount = Math.round(Number(input.amount) || 0)
  if (amount === 0) return '调整数量不能为 0 枚'
  if (Math.abs(amount) > MEDAL_ADJUST_MAX_AMOUNT) {
    return `一次最多调整 ${MEDAL_ADJUST_MAX_AMOUNT} 枚`
  }
  if (!input.reason.trim()) return '请填写调整原因'
  if (amount < 0) {
    const balance = medalBalanceOf(
      ctx.awards,
      ctx.medalAdjustments,
      ctx.redemptions,
      childId
    )
    if (Math.abs(amount) > balance) {
      return balance > 0
        ? `现在只有 ${balance} 枚勋章，最多扣减 ${balance} 枚`
        : '孩子现在没有可扣的勋章'
    }
  }
  return null
}

/** 应用一条手机推送的勋章调整（幂等：同一 id 只落一条） */
export function applyMedalAdjustOp(
  ctx: MedalAdjustContext,
  payload: unknown,
  options: MedalAdjustOptions
): MedalAdjustResult {
  const incoming = payload as Partial<MedalAdjustment> | null
  if (!incoming || typeof incoming.id !== 'string' || !incoming.id) {
    return { ok: false, error: '调整记录缺少编号' }
  }
  if (ctx.medalAdjustments.some((item) => item.id === incoming.id)) {
    return { ok: true, duplicate: true }
  }

  const childId = typeof incoming.childId === 'string' ? incoming.childId : ''
  const amount = Math.round(Number(incoming.amount) || 0)
  const reason = (typeof incoming.reason === 'string' ? incoming.reason : '')
    .trim()
    .replace(/\s+/g, '')
    .slice(0, MEDAL_ADJUST_REASON_LIMIT)

  const blocked = medalAdjustBlockReason(ctx, { childId, amount, reason })
  if (blocked) return { ok: false, error: blocked }

  const at = typeof incoming.at === 'string' && !Number.isNaN(Date.parse(incoming.at))
    ? incoming.at
    : options.nowISO

  const record: MedalAdjustment = {
    id: incoming.id,
    childId,
    amount,
    reason,
    at,
    // 手机端只放行家长手动调整；系统扣减 / 退回由电脑端自己生成
    by: 'parent'
  }

  return {
    ok: true,
    duplicate: false,
    record,
    balance: medalBalanceOf(ctx.awards, ctx.medalAdjustments, ctx.redemptions, childId) + amount
  }
}
