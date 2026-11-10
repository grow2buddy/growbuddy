import type { ActivityType, BadgeAward, BadgeRule, Category, WorkGroup } from '@shared/types'

export const WORK_GROUPS: Record<WorkGroup, { label: string; emoji: string }> = {
  code: { label: '编程', emoji: '💻' },
  ai: { label: 'AI', emoji: '🤖' },
  art: { label: '艺术', emoji: '🎨' }
}

export const WORK_GROUP_ORDER: WorkGroup[] = ['code', 'ai', 'art']

export const CATEGORIES: Record<Category, { label: string; emoji: string; color: string }> = {
  reading: { label: '阅读', emoji: '📖', color: 'sky' },
  sport: { label: '运动', emoji: '⚽', color: 'mint' },
  habit: { label: '生活习惯', emoji: '🪥', color: 'sun' },
  chores: { label: '家务', emoji: '🧹', color: 'coral' },
  talent: { label: '才艺', emoji: '🎨', color: 'lavender' },
  create: { label: '动手创造', emoji: '🚀', color: 'pink' }
}

export const ACTIVITY_TYPE_LABEL: Record<ActivityType, string> = {
  behavior: '行为型',
  work: '作品型'
}

export const AVATARS = ['🦊', '🐰', '🐻', '🐼', '🐯', '🦁', '🐨', '🐸', '🦄', '🐙']

export const AVATAR_COLORS = ['mint', 'coral', 'sky', 'lavender', 'sun', 'pink']

export const RULE_TYPE_LABEL: Record<BadgeRule['type'], string> = {
  total: '累计打卡',
  streak: '连续打卡',
  activity: '单项目累计',
  fullWeek: '一周全勤',
  weeklyGoals: '一周目标全达成',
  workTotal: '累计作品',
  workWeeks: '连续有作品产出',
  workShared: '展示给家人',
  workGroup: '作品方向累计',
  goalTotal: '累计完成目标',
  goalDone: '完成指定目标'
}

export function deviceEmoji(device = ''): string {
  if (device.includes('电视')) return '📺'
  if (device.includes('平板')) return '📱'
  if (device.includes('手机')) return '📱'
  if (device.includes('游戏')) return '🎮'
  return '⏱️'
}

export function balanceOf(childId: string, awards: BadgeAward[], redemptions: { childId: string; cost: number }[]): number {
  const earned = awards.filter((a) => a.childId === childId).length
  const spent = redemptions.filter((r) => r.childId === childId).reduce((sum, r) => sum + r.cost, 0)
  return earned - spent
}
