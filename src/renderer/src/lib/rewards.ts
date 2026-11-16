import type { Reward } from '@shared/types'

/**
 * 奖励库存的统一语义：
 * - null / undefined = 不限量
 * - 0 = 已兑完
 * - >0 = 剩余可兑换次数
 */

/** 返回奖励的剩余库存，不限量时返回 null */
export function getRewardStock(reward: Reward): number | null {
  return reward.stock ?? null
}

/** 奖励是否已兑完（仅有限库存会售罄） */
export function isRewardSoldOut(reward: Reward): boolean {
  const stock = getRewardStock(reward)
  return stock !== null && stock <= 0
}

/** 奖励是否设置了有限库存 */
export function hasLimitedStock(reward: Reward): boolean {
  return reward.stock !== null && reward.stock !== undefined
}

/**
 * 兑换后扣减一次库存。
 * 仅对设置了有限库存的奖励生效，不限量奖励原样返回。
 * 调用方需先通过 isRewardSoldOut 校验库存充足。
 */
export function redeemStock(rewards: Reward[], rewardId: string): Reward[] {
  return rewards.map((reward) =>
    reward.id === rewardId && hasLimitedStock(reward)
      ? { ...reward, stock: (reward.stock ?? 0) - 1 }
      : reward
  )
}

/**
 * 撤销兑换时回补一次库存。
 * 仅对设置了有限库存的奖励生效，不限量奖励原样返回。
 */
export function restoreStock(rewards: Reward[], rewardId: string): Reward[] {
  return rewards.map((reward) =>
    reward.id === rewardId && hasLimitedStock(reward)
      ? { ...reward, stock: (reward.stock ?? 0) + 1 }
      : reward
  )
}
