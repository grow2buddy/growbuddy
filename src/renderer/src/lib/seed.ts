import type {
  Activity,
  AppData,
  BadgeRule,
  Child,
  Checkin,
  Goal,
  GrowthMeasurement,
  GrowthMoment,
  LedgerEntry,
  Reward,
  TimerPreset
} from '@shared/types'
import { syncAwards } from './badges'
import { DEFAULT_HARDWARE_SETTINGS } from '@shared/hardware'
import { DEFAULT_VOICE_TTS_SETTINGS } from '@shared/speech/provider'
import { DEFAULT_SPROUT_SETTINGS } from '@shared/sprout'
export { DEFAULT_HARDWARE_SETTINGS }
import { emptyCoachSettings } from '@shared/ai/coach/stats'
import { createDefaultWallet, defaultWalletId } from '@shared/wallets'
import { addDays, todayKey, uid } from './date'

export const DEFAULT_ACTIVITIES: Activity[] = [
  { id: 'act_read', name: '亲子阅读', emoji: '📚', icon: 'book', category: 'reading', type: 'behavior', weeklyGoal: 5 },
  { id: 'act_sport', name: '户外运动', emoji: '⚽', icon: 'ball', category: 'sport', type: 'behavior', weeklyGoal: 4 },
  { id: 'act_habit', name: '睡前刷牙', emoji: '🪥', icon: 'brush', category: 'habit', type: 'behavior', weeklyGoal: 7 },
  { id: 'act_chores', name: '整理房间', emoji: '🧹', icon: 'broom', category: 'chores', type: 'behavior', weeklyGoal: 3 },
  { id: 'act_talent', name: '练习才艺', emoji: '🎨', icon: 'palette', category: 'talent', type: 'behavior', weeklyGoal: 4 },
  { id: 'act_homework', name: '写作业', emoji: '✍️', icon: 'pencil', category: 'habit', type: 'behavior', weeklyGoal: 5 },
  {
    id: 'act_ledger_income',
    name: '记一笔收入',
    emoji: '💰',
    category: 'habit',
    type: 'behavior',
    weeklyGoal: 2,
    ledgerTrigger: 'income'
  },
  {
    id: 'act_ledger_expense',
    name: '记一笔支出',
    emoji: '🧾',
    category: 'habit',
    type: 'behavior',
    weeklyGoal: 2,
    ledgerTrigger: 'expense'
  },
  {
    id: 'act_code',
    name: '编程小作品',
    emoji: '🚀',
    category: 'create',
    type: 'work',
    group: 'code',
    weeklyGoal: 2
  },
  {
    id: 'act_ai',
    name: 'AI 探索',
    emoji: '🤖',
    category: 'create',
    type: 'work',
    group: 'ai',
    weeklyGoal: 1
  },
  {
    id: 'act_draw',
    name: '画画',
    emoji: '🎨',
    category: 'create',
    type: 'work',
    group: 'art',
    weeklyGoal: 1
  },
  {
    id: 'act_craft',
    name: '手工',
    emoji: '✂️',
    category: 'create',
    type: 'work',
    group: 'art',
    weeklyGoal: 1
  }
]

export const DEFAULT_RULES: BadgeRule[] = [
  {
    id: 'rule_total_1',
    name: '第一步',
    emoji: '🐣',
    description: '完成人生第一次课外打卡',
    type: 'total',
    threshold: 1,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_total_10',
    name: '小树苗',
    emoji: '🌱',
    description: '累计打卡 10 次',
    type: 'total',
    threshold: 10,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_total_30',
    name: '小星星',
    emoji: '⭐',
    description: '累计打卡 30 次',
    type: 'total',
    threshold: 30,
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_total_60',
    name: '小太阳',
    emoji: '☀️',
    description: '累计打卡 60 次',
    type: 'total',
    threshold: 60,
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_total_100',
    name: '大皇冠',
    emoji: '👑',
    description: '累计打卡 100 次',
    type: 'total',
    threshold: 100,
    tier: 'rainbow',
    enabled: true
  },
  {
    id: 'rule_streak_3',
    name: '小火苗',
    emoji: '🔥',
    description: '连续打卡 3 天',
    type: 'streak',
    threshold: 3,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_streak_7',
    name: '小火箭',
    emoji: '🚀',
    description: '连续打卡 7 天',
    type: 'streak',
    threshold: 7,
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_streak_14',
    name: '耐力王',
    emoji: '🏅',
    description: '连续打卡 14 天',
    type: 'streak',
    threshold: 14,
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_act_read',
    name: '阅读家',
    emoji: '📖',
    description: '亲子阅读累计 20 次',
    type: 'activity',
    activityId: 'act_read',
    threshold: 20,
    levels: [20, 50, 100],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_act_sport',
    name: '运动健将',
    emoji: '⚽',
    description: '户外运动累计 20 次',
    type: 'activity',
    activityId: 'act_sport',
    threshold: 20,
    levels: [20, 50, 100],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_full_week',
    name: '全勤王',
    emoji: '🗓️',
    description: '一周 7 天每天都打卡',
    type: 'fullWeek',
    threshold: 1,
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_goal_week',
    name: '全能选手',
    emoji: '🏆',
    description: '一周内每个项目的目标都达成',
    type: 'weeklyGoals',
    threshold: 1,
    tier: 'rainbow',
    enabled: true
  },
  {
    id: 'rule_work_first',
    name: '小小创造家',
    emoji: '🛠️',
    description: '完成第 1 个动手作品',
    type: 'workTotal',
    threshold: 1,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_work_10',
    name: '作品达人',
    emoji: '🎨',
    description: '累计完成 10 个作品',
    type: 'workTotal',
    threshold: 10,
    levels: [10, 30, 60],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_work_weeks_4',
    name: '四周不断更',
    emoji: '📅',
    description: '连续 4 周都有作品产出',
    type: 'workWeeks',
    threshold: 4,
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_work_shared',
    name: '家庭小明星',
    emoji: '🌟',
    description: '第一次把作品展示给家人',
    type: 'workShared',
    threshold: 1,
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_art_first',
    name: '小画家',
    emoji: '🎨',
    description: '完成第 1 幅画或第 1 件手工',
    type: 'workGroup',
    group: 'art',
    threshold: 1,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_art_5',
    name: '艺术小达人',
    emoji: '🖌️',
    description: '累计完成 5 个艺术作品（画画、手工都算）',
    type: 'workGroup',
    group: 'art',
    threshold: 5,
    levels: [5, 15, 30],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_goal_first',
    name: '目标小达人',
    emoji: '🎯',
    description: '完成第 1 个目标',
    type: 'goalTotal',
    threshold: 1,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_goal_3',
    name: '说到做到',
    emoji: '🏁',
    description: '累计完成 3 个目标',
    type: 'goalTotal',
    threshold: 3,
    levels: [3, 6, 12],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_week_total',
    name: '每周小坚持',
    emoji: '📆',
    description: '一周内累计打卡 10 次',
    type: 'total',
    threshold: 10,
    repeat: 'weekly',
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_week_full',
    name: '本周全勤星',
    emoji: '🗓️',
    description: '一周 7 天每天都打卡',
    type: 'fullWeek',
    threshold: 1,
    repeat: 'weekly',
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_week_goals',
    name: '本周全能王',
    emoji: '🏆',
    description: '一周内每个项目的目标都达成',
    type: 'weeklyGoals',
    threshold: 1,
    repeat: 'weekly',
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_month_total',
    name: '月度耐力奖',
    emoji: '🌙',
    description: '一个月内累计打卡 30 次',
    type: 'total',
    threshold: 30,
    repeat: 'monthly',
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_month_works',
    name: '月度创作奖',
    emoji: '🎁',
    description: '一个月内完成 3 个作品',
    type: 'workTotal',
    threshold: 3,
    repeat: 'monthly',
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_ledger_first',
    name: '记账第一笔',
    emoji: '💰',
    description: '记下人生第一笔零花钱',
    type: 'ledgerCount',
    threshold: 1,
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_ledger_20',
    name: '记账小能手',
    emoji: '📒',
    description: '累计记账 20 笔',
    type: 'ledgerCount',
    threshold: 20,
    levels: [20, 50, 100],
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_ledger_weekly',
    name: '记账小勤快',
    emoji: '📅',
    description: '一周内记账 3 笔',
    type: 'ledgerCount',
    threshold: 3,
    repeat: 'weekly',
    tier: 'bronze',
    enabled: true
  },
  {
    id: 'rule_ledger_monthly',
    name: '月度记账达人',
    emoji: '🧮',
    description: '一个月内记账 10 笔',
    type: 'ledgerCount',
    threshold: 10,
    repeat: 'monthly',
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_ledger_streak_7',
    name: '连续记账 7 天',
    emoji: '🗒️',
    description: '连续 7 天都记了账',
    type: 'ledgerStreak',
    threshold: 7,
    tier: 'silver',
    enabled: true
  },
  {
    id: 'rule_ledger_streak_30',
    name: '记账小管家',
    emoji: '🧾',
    description: '连续 30 天都记了账',
    type: 'ledgerStreak',
    threshold: 30,
    tier: 'gold',
    enabled: true
  },
  {
    id: 'rule_habit_civil_20',
    name: '文明小标兵',
    emoji: '🌟',
    description: '累计 20 个文明瞬间',
    type: 'habitCivil',
    threshold: 20,
    tier: 'bronze',
    enabled: true
  }
]

/** 旧版本升级时追加的作品型默认项目与勋章，已存在则不重复添加 */
export const WORK_ACTIVITIES: Activity[] = DEFAULT_ACTIVITIES.filter((a) => a.type === 'work')

export const WORK_RULES: BadgeRule[] = DEFAULT_RULES.filter(
  (rule) =>
    rule.type === 'workTotal' ||
    rule.type === 'workWeeks' ||
    rule.type === 'workShared' ||
    rule.type === 'workGroup'
)

/** 旧版本升级时追加的目标勋章（累计完成目标数） */
export const GOAL_RULES: BadgeRule[] = DEFAULT_RULES.filter((rule) => rule.type === 'goalTotal')

/** 内置记账打卡项目与勋章 */
export const LEDGER_ACTIVITIES: Activity[] = DEFAULT_ACTIVITIES.filter(
  (activity) => Boolean(activity.ledgerTrigger)
)

export const LEDGER_RULES: BadgeRule[] = DEFAULT_RULES.filter(
  (rule) => rule.type === 'ledgerCount' || rule.type === 'ledgerStreak'
)

/** 习惯提醒里的「文明瞬间累计」勋章（升级时按需补发） */
export const HABIT_RULES: BadgeRule[] = DEFAULT_RULES.filter((rule) => rule.type === 'habitCivil')

/** 旧版本升级时追加的周期重复勋章，保证长期都有新目标 */
export const LONG_TERM_RULES: BadgeRule[] = DEFAULT_RULES.filter((rule) => Boolean(rule.repeat))

export interface BadgeTemplate {
  id: string
  name: string
  description: string
  emoji: string
  rules: BadgeRule[]
}

/** 家长可一键套用的勋章模板 */
export const BADGE_TEMPLATES: BadgeTemplate[] = [
  {
    id: 'tpl_weekly',
    name: '每周挑战包',
    description: '每周都有新目标，适合已经拿到大部分基础勋章的孩子',
    emoji: '📆',
    rules: LONG_TERM_RULES.filter((rule) => rule.repeat === 'weekly')
  },
  {
    id: 'tpl_monthly',
    name: '每月坚持包',
    description: '用月度目标拉长坚持周期，奖励更稳定',
    emoji: '🌙',
    rules: LONG_TERM_RULES.filter((rule) => rule.repeat === 'monthly')
  },
  {
    id: 'tpl_read_advanced',
    name: '阅读进阶包',
    description: '在阅读家之后继续升级，适合阅读习惯稳定的孩子',
    emoji: '📚',
    rules: [
      {
        id: 'tpl_read_30',
        name: '阅读进阶家',
        emoji: '📖',
        description: '亲子阅读累计 30 次',
        type: 'activity',
        activityId: 'act_read',
        threshold: 30,
        levels: [30, 60, 120],
        tier: 'bronze',
        enabled: true
      }
    ]
  },
  {
    id: 'tpl_create_advanced',
    name: '创作进阶包',
    description: '鼓励持续产出作品，适合喜欢动手创造的孩子',
    emoji: '🛠️',
    rules: [
      {
        id: 'tpl_work_20',
        name: '创作达人',
        emoji: '🎨',
        description: '累计完成 20 个作品',
        type: 'workTotal',
        threshold: 20,
        levels: [20, 50, 100],
        tier: 'bronze',
        enabled: true
      }
    ]
  }
]

/** 示例目标：小星读完 3 本绘本，绑定亲子阅读，每次打卡自动 +1 */
export function buildSeedGoals(): Goal[] {
  const today = todayKey()
  const now = new Date().toISOString()
  return [
    {
      id: 'goal_xiaoxing_read',
      childId: 'child_xiaoxing',
      name: '读完 3 本绘本',
      description: '每天和爸爸妈妈读一点点，读完一本就前进一步',
      category: 'reading',
      startDate: addDays(today, -7),
      endDate: addDays(today, 30),
      target: 3,
      unit: '本',
      progress: 1,
      status: 'active',
      milestones: [
        { id: 'ms_read_1', title: '读完第一本', at: 1 },
        { id: 'ms_read_2', title: '读完第二本', at: 2 },
        { id: 'ms_read_3', title: '读完第三本', at: 3 }
      ],
      boundActivityId: 'act_read',
      stepPerCheckin: 1,
      badgeRuleId: 'rule_goal_read3',
      createdAt: now,
      updatedAt: now,
      history: [
        {
          id: uid('gp'),
          at: 1,
          date: addDays(today, -2),
          amount: 1,
          note: '读完《好饿的毛毛虫》',
          by: 'child'
        }
      ]
    }
  ]
}

export const SEED_GOAL_RULE: BadgeRule = {
  id: 'rule_goal_read3',
  name: '绘本读完啦',
  emoji: '📚',
  description: '完成目标：读完 3 本绘本',
  type: 'goalDone',
  goalId: 'goal_xiaoxing_read',
  threshold: 1,
  tier: 'gold',
  enabled: true
}

export const DEFAULT_REWARDS: Reward[] = [
  // 小确幸（1–3 枚）
  { id: 'reward_icecream', name: '一根冰淇淋', emoji: '🍦', type: 'item', cost: 2, category: 'small', stock: null, allowedMonths: [6, 7, 8] },
  { id: 'reward_tablet', name: '玩平板', emoji: '📱', type: 'screen', device: '平板', minutes: 15, cost: 2, category: 'small', stock: null },
  { id: 'reward_cartoon', name: '选一部动画片', emoji: '🍿', type: 'item', cost: 2, category: 'small', stock: null },
  { id: 'reward_tv', name: '看电视', emoji: '📺', type: 'screen', device: '电视', minutes: 20, cost: 3, category: 'small', stock: null },
  { id: 'reward_game_2048', name: '玩 10 分钟 2048', emoji: '🔢', type: 'game', gameId: '2048', playMode: 'time', minutes: 10, cost: 3, category: 'small', stock: null },
  { id: 'reward_game_snake', name: '贪吃蛇 2 局', emoji: '🐍', type: 'game', gameId: 'snake', playMode: 'rounds', plays: 2, cost: 2, category: 'small', stock: null },
  // 小惊喜（4–8 枚）
  { id: 'reward_toy', name: '选个小玩具', emoji: '🧸', type: 'item', cost: 5, category: 'medium', stock: null },
  { id: 'reward_book', name: '买一本新书', emoji: '📚', type: 'item', cost: 6, category: 'medium', stock: null },
  { id: 'reward_screen_extra', name: '周末多玩 30 分钟屏幕', emoji: '🎮', type: 'screen', device: '屏幕', minutes: 30, cost: 6, category: 'medium', stock: null },
  { id: 'reward_game_gomoku', name: '五子棋 1 局', emoji: '⚫', type: 'game', gameId: 'gomoku', playMode: 'rounds', plays: 1, cost: 4, category: 'medium', stock: null },
  { id: 'reward_picnic', name: '去公园野餐', emoji: '🧺', type: 'item', cost: 8, category: 'medium', stock: null },
  // 大心愿（9 枚及以上）
  { id: 'reward_movie', name: '看一场电影', emoji: '🎬', type: 'item', cost: 10, category: 'large', stock: 1 },
  { id: 'reward_amusement', name: '去一次游乐场', emoji: '🎢', type: 'item', cost: 15, category: 'large', stock: 1 },
  { id: 'reward_lego', name: '买一套乐高', emoji: '🧱', type: 'item', cost: 20, category: 'large', stock: 1 },
  { id: 'reward_travel', name: '家庭旅行日', emoji: '✈️', type: 'item', cost: 30, category: 'large', stock: 1 }
]

/** 家长可一键套用的奖励模板（包含默认项及额外常用奖励） */
export const REWARD_TEMPLATES: Reward[] = [
  ...DEFAULT_REWARDS,
  { id: 'tpl_burger', name: '吃一次汉堡', emoji: '🍔', type: 'item', cost: 4, category: 'medium', stock: null },
  { id: 'tpl_crayon', name: '买一盒彩笔', emoji: '🖍️', type: 'item', cost: 5, category: 'medium', stock: null },
  { id: 'tpl_bike', name: '一起骑自行车', emoji: '🚲', type: 'item', cost: 6, category: 'medium', stock: null },
  { id: 'tpl_draw', name: '买一本绘画本', emoji: '🎨', type: 'item', cost: 4, category: 'medium', stock: null },
  { id: 'tpl_game', name: '玩 30 分钟游戏', emoji: '🎮', type: 'screen', device: '游戏', minutes: 30, cost: 5, category: 'medium', stock: null },
  { id: 'tpl_castle', name: '去一次主题乐园', emoji: '🏰', type: 'item', cost: 25, category: 'large', stock: 1 },
  { id: 'tpl_computer', name: '电脑 30 分钟', emoji: '💻', type: 'screen', device: '电脑', minutes: 30, cost: 6, category: 'medium', stock: 2, stockLimit: 2, stockReset: 'weekly' },
  { id: 'tpl_arcade', name: '去电玩城', emoji: '🕹️', type: 'item', cost: 12, category: 'large', stock: 1, stockLimit: 1, stockReset: 'monthly', allowedDays: 'rest' },
  { id: 'tpl_haidilao', name: '吃海底捞', emoji: '🍲', type: 'item', cost: 15, category: 'large', stock: 1, stockLimit: 1, stockReset: 'monthly', allowedMonths: [10, 11, 12, 1, 2, 3] },
  { id: 'tpl_hotpot', name: '吃火锅', emoji: '🍜', type: 'item', cost: 12, category: 'large', stock: 1, stockLimit: 1, stockReset: 'monthly', allowedMonths: [11, 12, 1, 2, 3] },
  { id: 'tpl_mall', name: '逛商场买东西', emoji: '🛒', type: 'item', cost: 8, category: 'medium', stock: 2, stockLimit: 2, stockReset: 'monthly' }
]

export const DEFAULT_TIMER_PRESETS: TimerPreset[] = [
  { id: 'preset_tv', title: '看电视', emoji: '📺', minutes: 20, action: 'turnOffTv' },
  { id: 'preset_read', title: '阅读时间', emoji: '📖', minutes: 20, action: 'none' },
  { id: 'preset_homework', title: '写作业', emoji: '✍️', minutes: 30, action: 'none' },
  { id: 'preset_practice', title: '练琴', emoji: '🎹', minutes: 20, action: 'none' },
  { id: 'preset_bath', title: '洗澡', emoji: '🛁', minutes: 15, action: 'none' },
  { id: 'preset_brush', title: '刷牙', emoji: '🦷', minutes: 2, action: 'none' }
]

export const DEFAULT_SETTINGS: AppData['settings'] = {
  parentPin: '1234',
  pinConfigured: false,
  autoLaunch: false,
  parent: {
    idleMinutes: 10
  },
  checkin: {
    enabled: true,
    weekdayStart: '18:00',
    repair: { enabled: true, medals: 3, maxDays: 3 }
  },
  display: {
    enabled: true,
    weekdayStart: '16:30',
    holidayAllDay: true,
    holidays: [],
    idleMinutes: 0,
    carouselSeconds: 20,
    exitHoldSeconds: 3
  },
  tvCast: {
    enabled: false,
    times: ['19:00'],
    durationMinutes: 30,
    refreshSeconds: 30,
    rendererId: '',
    rendererName: '',
    rendererHost: '',
    rendererLocation: '',
    rendererControlUrl: '',
    powerOn: 'auto',
    powerOnSceneId: '',
    powerOnSceneName: '',
    powerOff: 'auto',
    powerOffSceneId: '',
    powerOffSceneName: '',
    weekendPush: {
      enabled: false,
      weekendsOnly: true,
      requirePresent: false,
      slots: [
        { kind: 'morning', time: '09:00', enabled: true },
        { kind: 'afternoon', time: '15:00', enabled: true },
        { kind: 'evening', time: '18:30', enabled: true }
      ]
    }
  },
  tvClient: {
    deviceId: '',
    deviceName: '',
    host: '',
    port: 5555,
    token: '',
    appVersion: '',
    installedAt: null,
    lastSeenAt: null,
    epicRequirePin: true
  },
  mi: {
    enabled: false,
    deviceId: '',
    deviceName: '',
    reminderEnabled: true,
    reminderTimes: ['19:30'],
    announceCheckin: true,
    announceBadge: true,
    announceGoal: true,
    announceRedeem: true
  },
  timer: {
    warnMinutes: 3,
    announce: true,
    autoOffTv: false,
    autoCast: false,
    tvDeviceId: '',
    tvDeviceName: ''
  },
  redeem: {
    enabled: false,
    weekdayStart: '16:30',
    weekdayEnd: '21:30'
  },
  epic: {
    showPinyin: true,
    speakRate: 0.9,
    autoCast: true
  },
  assistant: {
    enabled: true,
    reminders: [
      {
        id: 'rem_vitd',
        title: '吃维生素 D',
        emoji: '💊',
        childId: null,
        times: ['19:00'],
        weekdays: null,
        channel: 'system',
        enabled: false,
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        id: 'rem_eyes',
        title: '护眼休息',
        emoji: '👀',
        childId: null,
        times: ['20:30'],
        weekdays: null,
        channel: 'system',
        enabled: false,
        createdAt: '2026-01-01T00:00:00.000Z'
      },
      {
        id: 'rem_water',
        title: '喝水',
        emoji: '💧',
        childId: null,
        times: ['10:00'],
        weekdays: null,
        channel: 'system',
        enabled: false,
        createdAt: '2026-01-01T00:00:00.000Z'
      }
    ],
    digestTime: '20:30',
    weeklyDigestDay: 0,
    autoWorkReview: false,
    allowImageToCloud: false,
    lastDigestDate: '',
    lastWeeklyDigest: '',
    reminderFires: {},
    schoolReminder: {
      enabled: false,
      time: '07:20',
      city: '',
      weekdays: [1, 2, 3, 4, 5],
      customItems: []
    },
    deskCheck: {
      deviceId: '',
      checklist: ['课本', '作业本', '文具盒', '水杯']
    },
    lastSchoolReminderDate: '',
    chatMessages: [],
    coach: emptyCoachSettings()
  },
  ai: {
    enabled: false,
    activeProviderId: '',
    model: '',
    visionModel: '',
    temperature: 0.4,
    maxTokens: 1200
  },
  hardware: DEFAULT_HARDWARE_SETTINGS,
  // 语音合成：默认 cache → cloud → sherpa → system-sapi，可调可删
  voice: { tts: { ...DEFAULT_VOICE_TTS_SETTINGS, chain: [...DEFAULT_VOICE_TTS_SETTINGS.chain] } },
  // 全局小芽：默认开、静音关、语音开，位置靠右下
  sprout: { ...DEFAULT_SPROUT_SETTINGS }
}

interface SeedDay {
  daysAgo: number
  acts: string[]
}

const XIAOXING_PLAN: SeedDay[] = [
  { daysAgo: 1, acts: ['act_read', 'act_sport', 'act_habit', 'act_ledger_income'] },
  { daysAgo: 2, acts: ['act_read', 'act_habit'] },
  {
    daysAgo: 3,
    acts: ['act_read', 'act_sport', 'act_talent', 'act_habit', 'act_ledger_expense']
  },
  { daysAgo: 4, acts: ['act_read', 'act_chores'] },
  { daysAgo: 5, acts: ['act_read', 'act_sport', 'act_habit', 'act_ledger_income'] },
  { daysAgo: 6, acts: ['act_read', 'act_talent'] },
  { daysAgo: 7, acts: ['act_read', 'act_sport', 'act_habit', 'act_chores'] },
  { daysAgo: 8, acts: ['act_read', 'act_habit'] },
  { daysAgo: 9, acts: ['act_sport', 'act_talent'] },
  { daysAgo: 10, acts: ['act_read', 'act_habit'] },
  { daysAgo: 11, acts: ['act_read', 'act_sport', 'act_chores'] },
  { daysAgo: 12, acts: ['act_read', 'act_habit'] },
  { daysAgo: 13, acts: ['act_read', 'act_sport', 'act_talent'] },
  { daysAgo: 14, acts: ['act_read', 'act_habit'] }
]

const XIAOYUE_PLAN: SeedDay[] = [
  { daysAgo: 1, acts: ['act_read', 'act_habit'] },
  { daysAgo: 2, acts: ['act_read', 'act_ledger_income'] },
  { daysAgo: 4, acts: ['act_read', 'act_talent', 'act_ledger_expense'] },
  { daysAgo: 6, acts: ['act_read', 'act_habit'] },
  { daysAgo: 8, acts: ['act_sport'] },
  { daysAgo: 10, acts: ['act_read'] }
]

interface SeedWork {
  daysAgo: number
  act: string
  note: string
}

const XIAOXING_WORKS: SeedWork[] = [
  { daysAgo: 2, act: 'act_code', note: '我用积木式编程做了一个会跳的小恐龙' },
  { daysAgo: 6, act: 'act_draw', note: '画了一只住在云朵上的鲸鱼' },
  { daysAgo: 9, act: 'act_ai', note: '和爸爸一起问 AI：为什么天上的云不会掉下来' },
  { daysAgo: 16, act: 'act_code', note: '做了一个加法小游戏，答对会放烟花' }
]

const XIAOYUE_WORKS: SeedWork[] = [
  { daysAgo: 3, act: 'act_ai', note: '用 AI 画了一只有彩虹尾巴的小猫' },
  { daysAgo: 5, act: 'act_craft', note: '用纸盒和瓶盖做了一个小房子' }
]

function buildWorks(plan: SeedWork[], childId: string, startHour = 19): Checkin[] {
  const today = todayKey()
  return plan.map((day, index) => {
    const date = addDays(today, -day.daysAgo)
    const at = new Date(`${date}T${String(startHour).padStart(2, '0')}:${String(10 + index * 5).padStart(2, '0')}:00`)
    return {
      id: uid('chk'),
      childId,
      activityId: day.act,
      date,
      at: at.toISOString(),
      by: 'child',
      note: day.note,
      shared: false
    }
  })
}

function buildCheckins(plan: SeedDay[], childId: string, startHour = 17): Checkin[] {
  const today = todayKey()
  const result: Checkin[] = []
  for (const day of plan) {
    const date = addDays(today, -day.daysAgo)
    day.acts.forEach((activityId, index) => {
      const at = new Date(`${date}T${String(startHour + index).padStart(2, '0')}:15:00`)
      result.push({
        id: uid('chk'),
        childId,
        activityId,
        date,
        at: at.toISOString(),
        by: 'child'
      })
    })
  }
  return result
}

interface SeedLedger {
  daysAgo: number
  direction: LedgerEntry['direction']
  amount: number
  note: string
  activityId?: string
}

const XIAOXING_LEDGER: SeedLedger[] = [
  { daysAgo: 1, direction: 'income', amount: 500, note: '帮奶奶拿报纸', activityId: 'act_ledger_income' },
  { daysAgo: 3, direction: 'expense', amount: 300, note: '买贴纸', activityId: 'act_ledger_expense' },
  { daysAgo: 5, direction: 'income', amount: 1000, note: '存钱罐里的零花钱', activityId: 'act_ledger_income' }
]

const XIAOYUE_LEDGER: SeedLedger[] = [
  { daysAgo: 2, direction: 'income', amount: 500, note: '自己整理玩具', activityId: 'act_ledger_income' },
  { daysAgo: 4, direction: 'expense', amount: 200, note: '买橡皮', activityId: 'act_ledger_expense' }
]

function buildLedger(plan: SeedLedger[], childId: string): LedgerEntry[] {
  const today = todayKey()
  return plan.map((item, index) => {
    const date = addDays(today, -item.daysAgo)
    const at = new Date(`${date}T18:${String(20 + index * 5).padStart(2, '0')}:00`)
    return {
      id: uid('ledger'),
      childId,
      direction: item.direction,
      amount: item.amount,
      note: item.note,
      date,
      at: at.toISOString(),
      by: 'child',
      activityId: item.activityId,
      walletId: defaultWalletId(childId),
      category: item.direction === 'income' ? 'allowance' : 'other'
    }
  })
}

export function buildSeedLedger(): LedgerEntry[] {
  return [
    ...buildLedger(XIAOXING_LEDGER, 'child_xiaoxing'),
    ...buildLedger(XIAOYUE_LEDGER, 'child_xiaoyue')
  ]
}

/** 示例成长数据：只给示例孩子小星准备少量身高体重与瞬间 */
export function buildSeedGrowthMeasurements(): GrowthMeasurement[] {
  const today = todayKey()
  const plan: { daysAgo: number; metricId: string; value: number }[] = [
    { daysAgo: 180, metricId: 'height', value: 128 },
    { daysAgo: 90, metricId: 'height', value: 131 },
    { daysAgo: 7, metricId: 'height', value: 133 },
    { daysAgo: 180, metricId: 'weight', value: 26 },
    { daysAgo: 7, metricId: 'weight', value: 28 }
  ]
  return plan.map((item) => {
    const date = addDays(today, -item.daysAgo)
    return {
      id: uid('grow_m'),
      childId: 'child_xiaoxing',
      metricId: item.metricId,
      value: item.value,
      date,
      at: new Date(`${date}T09:00:00`).toISOString(),
      by: 'parent'
    }
  })
}

export function buildSeedGrowthMoments(): GrowthMoment[] {
  const today = todayKey()
  const plan: {
    daysAgo: number
    kind: GrowthMoment['kind']
    title: string
    note?: string
    emoji: string
  }[] = [
    { daysAgo: 12, kind: 'first', title: '第一次自己系鞋带', note: '出门前自己蹲下来系好啦', emoji: '👟' },
    { daysAgo: 20, kind: 'award', title: '阅读之星', note: '学校 · 阅读之星', emoji: '🏆' },
    { daysAgo: 5, kind: 'quote', title: '云朵是天空的棉花糖', note: '睡前看着窗外说的', emoji: '💬' }
  ]
  return plan.map((item) => {
    const date = addDays(today, -item.daysAgo)
    return {
      id: uid('grow_e'),
      childId: 'child_xiaoxing',
      kind: item.kind,
      title: item.title,
      note: item.note,
      date,
      at: new Date(`${date}T20:00:00`).toISOString(),
      by: 'parent',
      emoji: item.emoji
    }
  })
}

export function createSeedData(): AppData {
  const now = new Date().toISOString()
  const children: Child[] = [
    { id: 'child_xiaoxing', name: '小星', avatar: '🦊', color: 'mint', createdAt: now },
    { id: 'child_xiaoyue', name: '小月', avatar: '🐰', color: 'pink', createdAt: now }
  ]

  const base: AppData = {
    schemaVersion: 31,
    children,
    activities: DEFAULT_ACTIVITIES.map((a) => ({ ...a })),
    goals: buildSeedGoals(),
    checkins: [
      ...buildCheckins(XIAOXING_PLAN, 'child_xiaoxing'),
      ...buildCheckins(XIAOYUE_PLAN, 'child_xiaoyue'),
      ...buildWorks(XIAOXING_WORKS, 'child_xiaoxing'),
      ...buildWorks(XIAOYUE_WORKS, 'child_xiaoyue')
    ],
    recordings: [],
    ledger: buildSeedLedger(),
    ledgerAllowances: [],
    wallets: children.map((child) => createDefaultWallet(child.id, now)),
    transfers: [],
    rules: [...DEFAULT_RULES.map((r) => ({ ...r })), { ...SEED_GOAL_RULE }],
    awards: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    redemptions: [],
    pets: [],
    timers: [],
    timerPresets: DEFAULT_TIMER_PRESETS.map((preset) => ({ ...preset })),
    medalAdjustments: [],
    badgeRounds: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    growthMetrics: [],
    growthMeasurements: buildSeedGrowthMeasurements(),
    growthMoments: buildSeedGrowthMoments(),
    studyHomework: [],
    studyScores: [],
    studyKnowledge: [],
    settings: { ...DEFAULT_SETTINGS, display: { ...DEFAULT_SETTINGS.display, holidays: [] } },
    activeChildId: 'child_xiaoxing'
  }

  const synced = syncAwards(base).data
  // 示例勋章归到最近一次打卡那天，避免看板显示成"今天刚获得一堆勋章"
  const latestDate = new Map<string, string>()
  for (const checkin of synced.checkins) {
    const prev = latestDate.get(checkin.childId)
    if (!prev || checkin.date > prev) latestDate.set(checkin.childId, checkin.date)
  }
  return {
    ...synced,
    awards: synced.awards.map((award) => ({
      ...award,
      date: latestDate.get(award.childId) ?? award.date
    }))
  }
}

export function createEmptyData(settings?: AppData['settings']): AppData {
  return {
    schemaVersion: 31,
    children: [],
    activities: DEFAULT_ACTIVITIES.map((a) => ({ ...a })),
    goals: [],
    checkins: [],
    recordings: [],
    ledger: [],
    ledgerAllowances: [],
    wallets: [],
    transfers: [],
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    awards: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    redemptions: [],
    pets: [],
    timers: [],
    timerPresets: DEFAULT_TIMER_PRESETS.map((preset) => ({ ...preset })),
    medalAdjustments: [],
    badgeRounds: [],
    epicEnrollments: [],
    epicStageRecords: [],
    hardwareEvents: [],
    hardwareDrafts: [],
    hardwareAiUsage: { date: todayKey(), count: 0 },
    hardwareAiAudit: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    growthMetrics: [],
    growthMeasurements: [],
    growthMoments: [],
    studyHomework: [],
    studyScores: [],
    studyKnowledge: [],
    settings: settings
      ? { ...settings, display: { ...settings.display, holidays: [...settings.display.holidays] } }
      : { ...DEFAULT_SETTINGS, display: { ...DEFAULT_SETTINGS.display, holidays: [] } },
    activeChildId: null
  }
}
