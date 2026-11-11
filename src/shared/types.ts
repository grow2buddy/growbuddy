export type Category = 'reading' | 'sport' | 'habit' | 'chores' | 'talent' | 'create'

/** 行为型：完成即打卡；作品型：需要记录作品内容，可选配图 */
export type ActivityType = 'behavior' | 'work'

/** 作品型下的方向：编程 / AI / 艺术（画画、手工同属艺术） */
export type WorkGroup = 'code' | 'ai' | 'art'

export type BadgeTier = 'bronze' | 'silver' | 'gold' | 'rainbow'

export type RuleType =
  | 'total'
  | 'streak'
  | 'activity'
  | 'fullWeek'
  | 'weeklyGoals'
  | 'workTotal'
  | 'workWeeks'
  | 'workShared'
  | 'workGroup'
  | 'goalTotal'
  | 'goalDone'

/** 目标状态：进行中 / 已完成 / 已放弃 */
export type GoalStatus = 'active' | 'done' | 'abandoned'

export type RewardType = 'item' | 'screen'

export interface Child {
  id: string
  name: string
  avatar: string
  color: string
  createdAt: string
}

export interface Activity {
  id: string
  name: string
  emoji: string
  category: Category
  /** 缺省或 behavior 视为行为型；work 为作品型 */
  type: ActivityType
  /** 作品型方向，用于作品集筛选与艺术勋章统计 */
  group?: WorkGroup
  weeklyGoal: number
  archived?: boolean
}

/** 作品截图：数据文件里只保存相对路径和元信息，图片本体存放在 works 目录 */
export interface WorkImage {
  /** 相对 works 目录的文件名；网页预览下是 dataURL */
  path: string
  width: number
  height: number
  /** 字节数 */
  size: number
  mime: string
}

export interface Checkin {
  id: string
  childId: string
  activityId: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  by: 'child' | 'parent'
  /** 作品型打卡：今天做了什么（必填） */
  note?: string
  /** 作品图片（可选，最多 3 张） */
  images?: WorkImage[]
  /** 作品是否已经展示给家人 */
  shared?: boolean
  sharedAt?: string
}

export interface BadgeRule {
  id: string
  name: string
  emoji: string
  description: string
  type: RuleType
  threshold: number
  activityId?: string
  /** workGroup 规则统计的作品方向 */
  group?: WorkGroup
  /** goalDone 规则绑定的目标 id（单个目标专属勋章） */
  goalId?: string
  tier: BadgeTier
  enabled: boolean
}

export interface BadgeAward {
  id: string
  childId: string
  ruleId: string
  date: string
  at: string
}

export interface Reward {
  id: string
  name: string
  emoji: string
  type: RewardType
  cost: number
  /** 屏幕时间奖励：设备名称，如 电视 / 平板 / 手机 */
  device?: string
  /** 屏幕时间奖励：单次时长（分钟） */
  minutes?: number
  archived?: boolean
}

export interface Redemption {
  id: string
  childId: string
  reward: string
  cost: number
  note?: string
  date: string
  at: string
  /** 奖励类型；旧记录缺省视为 item */
  type?: RewardType
  /** 屏幕时间：设备名称 */
  device?: string
  /** 屏幕时间：单次时长（分钟） */
  minutes?: number
  /** 屏幕时间券是否已核销；普通奖励与旧记录缺省视为已完成 */
  used?: boolean
  usedAt?: string
}

export type ScreenSessionStatus = 'running' | 'finished' | 'stopped'

/** 一次屏幕时间计时：开始使用券时创建，到点或手动结束后保留到用户确认 */
export interface ScreenSession {
  id: string
  childId: string
  redemptionId: string
  reward: string
  device: string
  minutes: number
  /** ISO 时间戳 */
  startedAt: string
  /** ISO 时间戳，到点时间 */
  endsAt: string
  status: ScreenSessionStatus
  /** 已发送“快结束”提醒的时间 */
  warnedAt?: string
  endedAt?: string
  /** 到点时自动关电视的结果 */
  tvOff?: 'ok' | 'failed' | 'skipped'
  tvOffError?: string
}

/** 屏幕时间计时设置 */
export interface ScreenTimerSettings {
  /** 提前多少分钟提醒，0 表示不提前提醒 */
  warnMinutes: number
  /** 通过米家音箱播报提醒 */
  announce: boolean
  /** 时间到自动关闭电视 */
  autoOffTv: boolean
  /** 米家电视的 miot did */
  tvDeviceId: string
  tvDeviceName: string
}

/** 主进程推送的计时事件，渲染层据此更新计时状态 */
export interface ScreenTimerEvent {
  sessionId: string
  phase: 'warn' | 'end'
  message: string
  remainingMinutes?: number
  tvOff?: 'ok' | 'failed' | 'skipped'
  tvOffError?: string
}

export interface MedalAdjustment {
  id: string
  childId: string
  /** 正数为奖励额外勋章，负数为扣减 */
  amount: number
  reason: string
  at: string
  by: 'parent'
}

/** 目标里程碑：进度达到 at 时点亮 */
export interface GoalMilestone {
  id: string
  title: string
  at: number
}

/** 一次进度推进记录 */
export interface GoalProgress {
  id: string
  /** 推进后的进度值 */
  at: number
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** 本次增加的进度 */
  amount: number
  note?: string
  by: 'child' | 'parent' | 'checkin'
}

/**
 * 目标类条目：长周期、有终点，与行为型/作品型打卡并列。
 * 不参与每周目标统计，也不产生屏幕时间券。
 */
export interface Goal {
  id: string
  childId: string
  name: string
  description?: string
  category: Category
  /** 起止日期 YYYY-MM-DD */
  startDate: string
  endDate: string
  /** 目标总量 */
  target: number
  unit: string
  /** 当前进度，不会超过 target */
  progress: number
  status: GoalStatus
  milestones?: GoalMilestone[]
  /** 绑定打卡项目：该项目每次打卡自动推进 */
  boundActivityId?: string
  /** 每次打卡增加多少进度，缺省 1 */
  stepPerCheckin?: number
  /** 完成后颁发的专属勋章规则 id */
  badgeRuleId?: string
  createdAt: string
  updatedAt: string
  completedAt?: string
  abandonedAt?: string
  history: GoalProgress[]
}

export interface DisplaySettings {
  enabled: boolean
  /** 工作日进入展示模式的起始时间 HH:mm */
  weekdayStart: string
  /** 法定假期全天进入展示模式 */
  holidayAllDay: boolean
  /** 法定假期日期列表 YYYY-MM-DD */
  holidays: string[]
  /** 无操作后自动进入，分钟；0 表示关闭 */
  idleMinutes: number
  /** 多孩子看板轮播间隔（秒）；0 表示关闭轮播 */
  carouselSeconds: number
  /** 退出展示模式需要长按的秒数 */
  exitHoldSeconds: number
}

/** 米家小爱音箱联动设置 */
export interface MiSettings {
  enabled: boolean
  deviceId: string
  deviceName: string
  reminderEnabled: boolean
  /** 每天提醒时间点 HH:mm，去重排序 */
  reminderTimes: string[]
  /** 孩子打卡成功时播报 */
  announceCheckin: boolean
  /** 打卡播报里追加新勋章 */
  announceBadge: boolean
  /** 目标达成时播报 */
  announceGoal: boolean
}

export interface MiDevice {
  id: string
  name: string
  model: string
  /** miot 设备 did，用于米家云属性控制 */
  miotDid?: string
  /** 根据名称/型号判断是否为电视 */
  isTv?: boolean
}

/** 主进程回传的米家连接状态，不包含任何登录凭证 */
export interface MiState {
  loggedIn: boolean
  loginPending: boolean
  deviceId: string
  deviceName: string
  lastError: string | null
  lastSpokenAt: string | null
}

export interface MiAnnounceInput {
  kind: 'checkin' | 'goal'
  childName: string
  activityName?: string
  goalName?: string
  doneCount?: number
  totalCount?: number
  badges?: string[]
}

export interface Settings {
  parentPin: string
  autoLaunch: boolean
  display: DisplaySettings
  mi: MiSettings
  screenTimer: ScreenTimerSettings
}

export interface AppData {
  schemaVersion: number
  children: Child[]
  activities: Activity[]
  /** 目标类条目：长周期、有终点，不参与每周目标统计 */
  goals: Goal[]
  checkins: Checkin[]
  rules: BadgeRule[]
  awards: BadgeAward[]
  rewards: Reward[]
  redemptions: Redemption[]
  /** 屏幕时间计时会话 */
  screenSessions: ScreenSession[]
  medalAdjustments: MedalAdjustment[]
  settings: Settings
  activeChildId: string | null
}

export interface BabyAPI {
  loadData: () => Promise<AppData | null>
  saveData: (data: AppData) => Promise<boolean>
  setAutoLaunch: (enabled: boolean) => Promise<boolean>
  getAutoLaunch: () => Promise<boolean>
  saveWorkImage: (dataUrl: string) => Promise<{ path: string; size: number; mime: string } | null>
  deleteWorkImage: (relativePath: string) => Promise<boolean>
  clearWorkImages: () => Promise<boolean>
  isPackaged: () => Promise<boolean>
  isHiddenLaunch: () => Promise<boolean>
  onAutoLaunchChanged: (callback: (enabled: boolean) => void) => () => void
  onOpenBoard: (callback: () => void) => () => void
  enterDisplayMode: () => Promise<void>
  exitDisplayMode: () => Promise<void>
  quit: () => void
  miGetState: () => Promise<MiState>
  miLogin: () => Promise<{ ok: boolean; error?: string }>
  miLogout: () => Promise<void>
  miListDevices: () => Promise<MiDevice[]>
  miListAllDevices: () => Promise<MiDevice[]>
  miTestSpeak: () => Promise<{ ok: boolean; error?: string }>
  miAnnounce: (input: MiAnnounceInput) => void
  onMiStateChanged: (callback: (state: MiState) => void) => () => void
  onScreenTimer: (callback: (event: ScreenTimerEvent) => void) => () => void
}
