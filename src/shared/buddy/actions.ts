import type { AssistantActionDraft, BusinessActionDraft } from '../ai/chat'

/**
 * 孩子端（AI 伙伴首页）允许小芽自动执行的草稿类型。
 * 与现有孩子语音动作集合对齐：打卡 / 查询 / 兑换 / 计时 / 背诵引导。
 */
export const CHILD_ALLOWED_DRAFT_TYPES = new Set<BusinessActionDraft['type']>([
  'checkin',
  'query',
  'redeem',
  'timer',
  'recite'
])

/**
 * 孩子端必须丢弃的家长侧动作草稿：建提醒 / 建任务 / 记记忆。
 * 这些动作不执行、不展示、不可通过提示词绕过。
 */
export const CHILD_BLOCKED_DRAFT_TYPES = new Set<AssistantActionDraft['type']>([
  'createReminder',
  'createTask',
  'addMemory'
])

/** 判断一条草稿是否允许在孩子端首页执行 */
export function isChildAllowedDraft(draft: AssistantActionDraft): boolean {
  return CHILD_ALLOWED_DRAFT_TYPES.has(draft.type as BusinessActionDraft['type'])
}

/** 判断一条草稿是否属于孩子端必须丢弃的家长侧动作 */
export function isChildBlockedDraft(draft: AssistantActionDraft): boolean {
  return CHILD_BLOCKED_DRAFT_TYPES.has(draft.type)
}
