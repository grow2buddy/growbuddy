import type {
  ActivityType,
  AllowedDays,
  BadgeRule,
  BadgeTier,
  Category,
  LedgerDirection,
  RequiredDayMode,
  RewardCategory,
  StockReset,
  WorkGroup
} from '@shared/types'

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

/** 必打卡日类型展示文案 */
export const REQUIRED_DAY_LABEL: Record<RequiredDayMode, string> = {
  everyday: '每天',
  school: '仅上学日',
  holiday: '仅假期'
}

export const AVATARS = ['🦊', '🐰', '🐻', '🐼', '🐯', '🦁', '🐨', '🐸', '🦄', '🐙']

export const AVATAR_COLORS = ['mint', 'coral', 'sky', 'lavender', 'sun', 'pink']

export const TIMER_EMOJIS = ['⏰', '📖', '✍️', '🎹', '🧹', '🛁', '🦷', '😴', '🍚', '🏃', '🎮', '📺']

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
  goalDone: '完成指定目标',
  ledgerCount: '累计记账',
  ledgerStreak: '连续记账',
  habitCivil: '文明瞬间累计'
}

/** 记账方向展示文案 */
export const LEDGER_DIRECTIONS: Record<
  LedgerDirection,
  { label: string; emoji: string; sign: '+' | '-' }
> = {
  income: { label: '收入', emoji: '⬆️', sign: '+' },
  expense: { label: '支出', emoji: '⬇️', sign: '-' }
}

/** 记账事项说明的最大长度 */
export const LEDGER_NOTE_LIMIT = 40

/** 勋章等级对应的余额价值 */
export const TIER_MEDALS: Record<BadgeTier, number> = {
  bronze: 1,
  silver: 2,
  gold: 3,
  rainbow: 5
}

export const TIER_ORDER: BadgeTier[] = ['bronze', 'silver', 'gold', 'rainbow']

export const REPEAT_LABEL: Record<'weekly' | 'monthly', string> = {
  weekly: '每周挑战',
  monthly: '每月挑战'
}

export function deviceEmoji(device = ''): string {
  if (device.includes('电视')) return '📺'
  if (device.includes('平板')) return '📱'
  if (device.includes('手机')) return '📱'
  if (device.includes('游戏')) return '🎮'
  return '⏱️'
}

/** 奖励分类：按勋章成本分档 */
export const REWARD_CATEGORIES: Record<
  RewardCategory,
  { label: string; emoji: string; min: number; max: number; color: string }
> = {
  small: { label: '小确幸', emoji: '🍬', min: 1, max: 3, color: 'mint' },
  medium: { label: '小惊喜', emoji: '🎈', min: 4, max: 8, color: 'sun' },
  large: { label: '大心愿', emoji: '🏆', min: 9, max: Infinity, color: 'coral' }
}

export const REWARD_CATEGORY_ORDER: RewardCategory[] = ['small', 'medium', 'large']

/** 按勋章成本自动归类 */
export function rewardCategoryOf(cost: number): RewardCategory {
  const c = Math.max(1, Math.round(Number(cost) || 1))
  if (c <= REWARD_CATEGORIES.small.max) return 'small'
  if (c <= REWARD_CATEGORIES.medium.max) return 'medium'
  return 'large'
}

/** 奖励表单可选图标 */
export const REWARD_EMOJIS = [
  '🎁', '🎬', '📚', '🧺', '🍿', '📺', '📱', '🎮', '🍦', '🚲', '🎨', '⚽',
  '🍔', '🧸', '🖍️', '🎢', '✈️', '🏰', '💻', '🕹️', '🍲', '🛒', '🍜'
]

/** 库存重置周期展示文案 */
export const STOCK_RESET_LABEL: Record<StockReset, string> = {
  weekly: '每周',
  monthly: '每月',
  yearly: '每年'
}

/** 可兑换月份快捷预设 */
export const MONTH_PRESETS: { id: string; label: string; months: number[] | null }[] = [
  { id: 'all', label: '全年', months: null },
  { id: 'summer', label: '仅夏季', months: [6, 7, 8] },
  { id: 'winter', label: '仅冬季', months: [12, 1, 2] },
  { id: 'springAutumn', label: '春秋', months: [3, 4, 5, 9, 10, 11] },
  { id: 'custom', label: '自定义', months: null }
]

/** 可兑换日期类型快捷预设 */
export const DAY_PRESETS: { id: string; label: string; days: AllowedDays | null }[] = [
  { id: 'any', label: '任意日期', days: null },
  { id: 'rest', label: '仅节假日', days: 'rest' },
  { id: 'weekday', label: '仅工作日', days: 'weekday' }
]

/** 月份中文标签 */
export const MONTH_LABELS = [
  '1月', '2月', '3月', '4月', '5月', '6月',
  '7月', '8月', '9月', '10月', '11月', '12月'
]
