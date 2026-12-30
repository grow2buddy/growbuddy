import { nowISO } from '@shared/date'
import type { AssistantChatMessage } from '@shared/types'
import type { BuddyDailySummary } from '@shared/buddy/summary'

/**
 * 每天一次的「近期打卡总结」投递记录。
 *
 * 两个入口各记一份，互不影响：
 * - `chat`：孩子每天第一次进首页，小芽在聊天里把总结说出来。
 *   去重认聊天里那条固定 id 的消息（落库是权威），写丢了下次进来会补；
 * - `sprout`：孩子每天第一次看到小芽助手，它简洁播报一句。
 *   播报没有落库的痕迹，所以用本机 localStorage 记日期。
 *
 * localStorage 只承载「这台设备上的孩子今天已经听过了」这类一次性状态：
 * 重开应用不清零、跨天自动失效，也不需要跟着数据同步到别的端。
 */

export type DailyBriefScope = 'chat' | 'sprout'

const PREFIX = 'growbuddy-daily-brief-v1'

function storageKey(scope: DailyBriefScope, childId: string): string {
  return `${PREFIX}:${scope}:${childId || 'all'}`
}

/** 读取本机上次投递的日期；读不到或隐私模式下一律当作没投递过 */
export function readDailyBriefDate(scope: DailyBriefScope, childId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(scope, childId))
  } catch {
    return null
  }
}

/** 记下今天已经投递过；写不进去也不影响本次展示 */
export function markDailyBriefDone(scope: DailyBriefScope, childId: string, date: string): void {
  try {
    window.localStorage.setItem(storageKey(scope, childId), date)
  } catch {
    // 隐私模式 / 配额满：最多重进时再说一次，不阻断使用
  }
}

/** 每天一条固定 id，便于重进或热更新后识别「今天这条已经发过了」 */
export function dailyBriefMessageId(date: string): string {
  return `buddy-daily-${date}`
}

/** 还要不要投递：聊天里已经有当天那条就不再重复（落库是唯一权威，写丢了下次还会补） */
export function shouldDeliverDailyBrief(input: {
  childId: string
  date: string
  hasMessage?: boolean
}): boolean {
  if (!input.childId || !input.date) return false
  return !input.hasMessage
}

/** 把总结包成小芽的一条聊天消息（角色固定为助手，不改动其他字段） */
export function buildDailyBriefMessage(
  summary: BuddyDailySummary,
  at: string = nowISO()
): AssistantChatMessage {
  return {
    id: dailyBriefMessageId(summary.date),
    role: 'assistant',
    content: summary.chat,
    at
  }
}
