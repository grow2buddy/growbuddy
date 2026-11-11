import type { Activity, AppData, BadgeRule, Child, Checkin, Goal, Reward } from '@shared/types'
import { syncAwards } from './badges'
import { addDays, todayKey, uid } from './date'

export const DEFAULT_ACTIVITIES: Activity[] = [
  { id: 'act_read', name: '亲子阅读', emoji: '📚', category: 'reading', type: 'behavior', weeklyGoal: 5 },
  { id: 'act_sport', name: '户外运动', emoji: '⚽', category: 'sport', type: 'behavior', weeklyGoal: 4 },
  { id: 'act_habit', name: '睡前刷牙', emoji: '🪥', category: 'habit', type: 'behavior', weeklyGoal: 7 },
  { id: 'act_chores', name: '整理房间', emoji: '🧹', category: 'chores', type: 'behavior', weeklyGoal: 3 },
  { id: 'act_talent', name: '练习才艺', emoji: '🎨', category: 'talent', type: 'behavior', weeklyGoal: 4 },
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
    tier: 'silver',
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
  { id: 'reward_movie', name: '看一场电影', emoji: '🎬', type: 'item', cost: 3 },
  { id: 'reward_book', name: '买一本新书', emoji: '📚', type: 'item', cost: 4 },
  { id: 'reward_picnic', name: '去公园野餐', emoji: '🧺', type: 'item', cost: 5 },
  { id: 'reward_cartoon', name: '选一部动画片', emoji: '🍿', type: 'item', cost: 2 },
  { id: 'reward_tv', name: '看电视', emoji: '📺', type: 'screen', device: '电视', minutes: 20, cost: 1 },
  { id: 'reward_tablet', name: '玩平板', emoji: '📱', type: 'screen', device: '平板', minutes: 15, cost: 1 }
]

export const DEFAULT_SETTINGS: AppData['settings'] = {
  parentPin: '1234',
  autoLaunch: false,
  display: {
    enabled: true,
    weekdayStart: '16:30',
    holidayAllDay: true,
    holidays: [],
    idleMinutes: 0,
    carouselSeconds: 20,
    exitHoldSeconds: 3
  },
  mi: {
    enabled: false,
    deviceId: '',
    deviceName: '',
    reminderEnabled: true,
    reminderTimes: ['19:30'],
    announceCheckin: true,
    announceBadge: true,
    announceGoal: true
  },
  screenTimer: {
    warnMinutes: 3,
    announce: true,
    autoOffTv: false,
    tvDeviceId: '',
    tvDeviceName: ''
  }
}

interface SeedDay {
  daysAgo: number
  acts: string[]
}

const XIAOXING_PLAN: SeedDay[] = [
  { daysAgo: 1, acts: ['act_read', 'act_sport', 'act_habit'] },
  { daysAgo: 2, acts: ['act_read', 'act_habit'] },
  { daysAgo: 3, acts: ['act_read', 'act_sport', 'act_talent', 'act_habit'] },
  { daysAgo: 4, acts: ['act_read', 'act_chores'] },
  { daysAgo: 5, acts: ['act_read', 'act_sport', 'act_habit'] },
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
  { daysAgo: 2, acts: ['act_read'] },
  { daysAgo: 4, acts: ['act_read', 'act_talent'] },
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

export function createSeedData(): AppData {
  const now = new Date().toISOString()
  const children: Child[] = [
    { id: 'child_xiaoxing', name: '小星', avatar: '🦊', color: 'mint', createdAt: now },
    { id: 'child_xiaoyue', name: '小月', avatar: '🐰', color: 'pink', createdAt: now }
  ]

  const base: AppData = {
    schemaVersion: 6,
    children,
    activities: DEFAULT_ACTIVITIES.map((a) => ({ ...a })),
    goals: buildSeedGoals(),
    checkins: [
      ...buildCheckins(XIAOXING_PLAN, 'child_xiaoxing'),
      ...buildCheckins(XIAOYUE_PLAN, 'child_xiaoyue'),
      ...buildWorks(XIAOXING_WORKS, 'child_xiaoxing'),
      ...buildWorks(XIAOYUE_WORKS, 'child_xiaoyue')
    ],
    rules: [...DEFAULT_RULES.map((r) => ({ ...r })), { ...SEED_GOAL_RULE }],
    awards: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    redemptions: [],
    screenSessions: [],
    medalAdjustments: [],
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
    schemaVersion: 6,
    children: [],
    activities: DEFAULT_ACTIVITIES.map((a) => ({ ...a })),
    goals: [],
    checkins: [],
    rules: DEFAULT_RULES.map((r) => ({ ...r })),
    awards: [],
    rewards: DEFAULT_REWARDS.map((r) => ({ ...r })),
    redemptions: [],
    screenSessions: [],
    medalAdjustments: [],
    settings: settings
      ? { ...settings, display: { ...settings.display, holidays: [...settings.display.holidays] } }
      : { ...DEFAULT_SETTINGS, display: { ...DEFAULT_SETTINGS.display, holidays: [] } },
    activeChildId: null
  }
}
