/**
 * 手机 / 平板发起的勋章兑换：三端共用同一套校验与落库规则。
 *
 * - 手机端在加入同步队列前先用 `redemptionBlockReason` 预检，避免白等一次同步；
 * - 电脑端收到 `redemption.create` 后用 `applyRedemptionOp` 做最终裁决：
 *   勋章余额、奖励库存、可兑月份 / 日期、每日与累计次数全部以电脑端数据为准，
 *   客户端传来的名称与价格一律不信，按奖励库重新生成记录；
 * - 手机本地缓存重放未提交操作时也走同一函数，保证离线期间看到的余额与库存一致。
 */

import type {
  BadgeAward,
  MedalAdjustment,
  RedeemSettings,
  Redemption,
  Reward,
  Timer
} from '../types'
import { medalBalanceOf } from '../habits'
import {
  isRewardDayBlocked,
  isRewardSeasonBlocked,
  isRewardSoldOut,
  redeemFrequencyBlock,
  redeemRestriction,
  redeemStock
} from '../rewards'

/** 兑换校验只依赖这些字段，桌面端 AppData 与手机端同步分区都能直接传进来 */
export interface RedemptionContext {
  children: readonly { id: string }[]
  rewards: readonly Reward[]
  redemptions: readonly Redemption[]
  awards: readonly BadgeAward[]
  medalAdjustments: readonly MedalAdjustment[]
  timers: readonly Timer[]
  settings: {
    redeem?: RedeemSettings | null
    display?: { holidays?: string[] | null } | null
  } | null
}

export interface RedemptionApplyOptions {
  /** 本地日期 YYYY-MM-DD，用于库存周期、每日次数与季节判断 */
  today: string
  /** 落库时间（ISO） */
  nowISO: string
  /** 判断兑换时段限制用的本地时间 */
  now?: Date
}

export interface AppliedRedemption {
  record: Redemption
  rewards: Reward[]
  redemptions: Redemption[]
  /** 屏幕时间兑换立即开始计时，由电脑端创建计时器 */
  startTimer: boolean
}

export type RedemptionApplyResult =
  | { ok: true; duplicate: true }
  | { ok: true; duplicate: false; applied: AppliedRedemption }
  | { ok: false; error: string }

/** 手机端支持的奖励类型：实物 / 活动与屏幕时间；内置游戏、养成物保留在电脑端。 */
export function isMobileRedeemableType(type: Reward['type'] | undefined): boolean {
  return type === 'item' || type === 'screen'
}

function hasRunningRewardTimer(
  ctx: RedemptionContext,
  childId: string,
  device: string
): boolean {
  return ctx.timers.some(
    (timer) =>
      timer.status === 'running' &&
      timer.source === 'reward' &&
      timer.childId === childId &&
      timer.device === device
  )
}

/** 奖励在手机端的展示文案：实物 / 活动、屏幕时间、但不能兑的游戏与养成物 */
export function rewardSummaryText(reward: Reward): string {
  if (reward.type === 'screen') {
    const device = reward.device?.trim() || '屏幕'
    return `${device} · ${Math.max(0, Math.round(Number(reward.minutes) || 0))} 分钟`
  }
  if (reward.type === 'game') return '内置游戏 · 到电脑上玩'
  if (reward.type === 'companion') return '养成物 · 去「养成小屋」领养'
  return '实物 / 活动奖励'
}

/**
 * 返回不能兑换的原因；null 表示可以兑换。
 * 文案直接展示给孩子，尽量口语化并说明还差多少。
 */
export function redemptionBlockReason(
  ctx: RedemptionContext,
  reward: Reward,
  childId: string,
  today: string,
  now = new Date()
): string | null {
  if (reward.archived) return '这个奖励已经下架啦'
  if (!isMobileRedeemableType(reward.type)) return '这类奖励请到电脑上兑换'

  const cost = Math.round(Number(reward.cost) || 0)
  const starCost = Math.round(Number(reward.starCost) || 0)
  if (cost <= 0 && starCost <= 0) return '这个奖励还没设置需要的价格'

  if (isRewardSeasonBlocked(reward, today)) {
    const months = (reward.allowedMonths ?? []).map((month) => `${month}月`).join('、')
    return `「${reward.name}」仅 ${months} 可兑换`
  }
  if (isRewardDayBlocked(reward, ctx.settings, today)) {
    return `「${reward.name}」仅${reward.allowedDays === 'rest' ? '节假日' : '工作日'}可兑换`
  }
  if (isRewardSoldOut(reward, today)) return '这个奖励已经兑完啦'

  const balance = medalBalanceOf(ctx.awards, ctx.medalAdjustments, ctx.redemptions, childId)
  if (cost > balance) return `还差 ${cost - balance} 枚勋章`

  const restriction = redeemRestriction(ctx.settings, now)
  if (restriction) return restriction

  const frequency = redeemFrequencyBlock(reward, [...ctx.redemptions], today, childId, ctx.settings)
  if (frequency) return `「${reward.name}」${frequency.message}`

  if (reward.type === 'screen') {
    const device = reward.device?.trim()
    if (!device || (Number(reward.minutes) || 0) <= 0) return '这个屏幕时间奖励还没设置好设备和时长'
    if (hasRunningRewardTimer(ctx, childId, device)) {
      return `${device}还在计时中，先结束这次再兑换吧`
    }
  }
  return null
}

/** 按奖励库生成一条规范兑换记录：名称、价格、设备、时长都以电脑端为准 */
export function buildRedemptionRecord(input: {
  id: string
  childId: string
  reward: Reward
  payload: Partial<Redemption>
  today: string
  nowISO: string
}): Redemption {
  const { id, childId, reward, payload, today, nowISO } = input
  const date =
    typeof payload.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ? payload.date
      : today
  const starCost = Math.round(Number(reward.starCost) || 0)
  const note = typeof payload.note === 'string' ? payload.note.trim().slice(0, 40) : ''
  const isScreen = reward.type === 'screen'
  return {
    id,
    childId,
    reward: reward.name,
    cost: Math.round(Number(reward.cost) || 0),
    starCost: starCost > 0 ? starCost : undefined,
    note: note || undefined,
    date,
    at: nowISO,
    rewardId: reward.id,
    type: isScreen ? 'screen' : 'item',
    device: isScreen ? reward.device?.trim() : undefined,
    minutes: isScreen ? Math.round(Number(reward.minutes) || 0) : undefined,
    // 手机端兑换后立即生效，和桌面端「立即开始」一致；屏幕时间券不再单独留待核销
    used: true,
    usedAt: nowISO
  }
}

/** 应用一条手机推送的兑换操作（幂等：同一 id 只落一条） */
export function applyRedemptionOp(
  ctx: RedemptionContext,
  payload: unknown,
  options: RedemptionApplyOptions
): RedemptionApplyResult {
  const record = payload as Partial<Redemption> | null
  if (!record || typeof record.id !== 'string' || !record.id) {
    return { ok: false, error: '兑换记录缺少编号' }
  }
  const childId = typeof record.childId === 'string' ? record.childId : ''
  if (!childId || !ctx.children.some((child) => child.id === childId)) {
    return { ok: false, error: '找不到对应的孩子' }
  }
  if (ctx.redemptions.some((item) => item.id === record.id)) {
    return { ok: true, duplicate: true }
  }

  const rewardId = typeof record.rewardId === 'string' ? record.rewardId : ''
  const reward = rewardId ? ctx.rewards.find((item) => item.id === rewardId) : undefined
  if (!reward) return { ok: false, error: '奖励已经不在货架上啦' }

  const reason = redemptionBlockReason(ctx, reward, childId, options.today, options.now)
  if (reason) return { ok: false, error: reason }

  const canonical = buildRedemptionRecord({
    id: record.id,
    childId,
    reward,
    payload: record,
    today: options.today,
    nowISO: options.nowISO
  })

  return {
    ok: true,
    duplicate: false,
    applied: {
      record: canonical,
      rewards: redeemStock([...ctx.rewards], reward.id, options.today),
      redemptions: [...ctx.redemptions, canonical],
      startTimer: canonical.type === 'screen'
    }
  }
}
