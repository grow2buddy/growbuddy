import type { AssistantChatMessage } from '../types'

/** 每个孩子每端保留的对话条数上限 */
export const BUDDY_CHAT_LIMIT = 60

/** 取指定孩子的本机伙伴对话历史；无记录返回空数组 */
export function getBuddyChatMessages(
  byChild: Record<string, AssistantChatMessage[]> | undefined,
  childId: string
): AssistantChatMessage[] {
  if (!childId) return []
  return byChild?.[childId] ?? []
}

/**
 * 追加若干条消息到指定孩子的历史，按孩子隔离、截断到上限。
 * 返回新的 `buddyChatMessagesByChild` 记录（不可变更新）；不改动其他孩子的历史。
 */
export function appendBuddyChatMessages(
  byChild: Record<string, AssistantChatMessage[]> | undefined,
  childId: string,
  next: AssistantChatMessage[],
  limit: number = BUDDY_CHAT_LIMIT
): Record<string, AssistantChatMessage[]> {
  const base = byChild ?? {}
  const current = getBuddyChatMessages(base, childId)
  const merged = [...current, ...next].slice(-limit)
  return { ...base, [childId]: merged }
}

/** 清空指定孩子的本机伙伴对话历史；其他孩子不受影响 */
export function clearBuddyChatMessages(
  byChild: Record<string, AssistantChatMessage[]> | undefined,
  childId: string
): Record<string, AssistantChatMessage[]> {
  const base = byChild ?? {}
  if (!(childId in base)) return base
  const rest = { ...base }
  delete rest[childId]
  return rest
}
