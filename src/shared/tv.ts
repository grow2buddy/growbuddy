import type { SlimProfile } from './profile'

export interface TvBoardItem {
  emoji: string
  name: string
  done: boolean
}

export interface TvBoardAward {
  emoji: string
  name: string
}

export interface TvBoardGoal {
  name: string
  progress: number
  target: number
  unit: string
}

/** 电视上展示的「待收拾」任务：只带展示所需字段，不暴露习惯记录的内部状态 */
export interface TvBoardTidy {
  emoji: string
  title: string
  /** 修复窗口剩余时间，例如「还剩 2 小时」 */
  deadlineLabel: string
}

/** 近 7 天打卡趋势中的一天，label 为「一」…「日」，今天固定为「今」 */
export interface TvTrendDay {
  date: string
  label: string
  count: number
  isToday: boolean
}

export interface TvBoardChild {
  id?: string
  name: string
  avatar: string
  color: string
  stageLabel: string
  done: number
  total: number
  percent: number
  streak: number
  weekCount: number
  lastCheckinLabel: string
  /** 今天打卡次数（同一项目重复打卡也算） */
  todayCount?: number
  /** 今天最早一次打卡时间 HH:mm */
  firstCheckinLabel?: string
  /** 当前持有勋章余额（累计获得 + 调整 − 已兑换） */
  badgeBalance?: number
  /** 累计作品件数（带照片的打卡） */
  workCount?: number
  /** 近 7 天打卡趋势，今天在最后一位 */
  trend?: TvTrendDay[]
  /**
   * 今日学习概况：孩子卡片上「学习情况」那一行（作业进度 + 最近一条 AI 点评）。
   * 实际数据由 tvcast/frame.ts 的 TvFrameChild 构造后带出来，这里保留同名字段，
   * 电视端读 JSON 时才能拿到。
   */
  study?: {
    total: number
    done: number
    subject: string
    title: string
    status: 'assigned' | 'done' | 'reviewed'
    comment?: string
  }
  /** 已开营的史诗进度（最多 2 个），孩子卡片上显示「第几关 · 几有待确认」 */
  epic?: TvEpicCard[]
  /** 待收拾任务：只有「收拾」板块里确实有任务时才带出来 */
  tidy?: TvBoardTidy[]
  items: TvBoardItem[]
  awards: TvBoardAward[]
  goals: TvBoardGoal[]
}

/** 家庭维度的今日概览，用于投屏左栏 */
export interface TvBoardFamily {
  done: number
  total: number
  percent: number
  /** 本周（周一起）全家打卡次数 */
  weekCheckins: number
  /** 今天全家打卡次数 */
  todayCheckins: number
  /** 今天新获得的勋章总数 */
  badgesToday: number
  /** 全家最长的连续打卡天数 */
  longestStreak: number
  longestStreakName: string
  /** 本周打卡最多的孩子 */
  topChildName: string
  topChildAvatar: string
  topChildCount: number
  /** 全家作品件数 */
  workCount: number
  /** 全家录屏段数 */
  recordingCount: number
  /** 今天完成全部项目的孩子数 */
  allDoneChildren: number
  /** 近 7 天全家打卡趋势 */
  trend: TvTrendDay[]
}

export interface TvBoardHighlight {
  emoji: string
  title: string
  detail: string
  timeLabel: string
  /** 事件发生时间，用于排序 */
  at: string
}

export interface TvBoardTimer {
  emoji: string
  title: string
  childName: string
  minutes: number
  endsAtLabel: string
  endsAt?: string
}

/** 首页「全家快照」里的一块：学习 / 亲子点亮 / 成长看板 / 作品展厅各一格 */
export interface TvBoardModule {
  /** 对应左侧频道的 key，点一下可以跳过去 */
  key: 'study' | 'epic' | 'growth' | 'gallery'
  emoji: string
  title: string
  /** 主数字，例如「3/5 项」「2 个待点亮」 */
  headline: string
  /** 副说明，例如「本周 12/18 · 待复习 3」 */
  caption: string
  /** 0-100 的小进度条，没有就不画 */
  progress?: number
}

export interface TvQuote {
  text: string
  source: string
  theme?: string
}

export interface TvBoardPayload {
  now: string
  dateLabel: string
  weekdayLabel: string
  children: TvBoardChild[]
  timers: TvBoardTimer[]
  totalChildren: number
  family: TvBoardFamily
  highlights: TvBoardHighlight[]
  /** 其他频道的综合快照，首页顶部一排四格 */
  modules?: TvBoardModule[]
  quote?: TvQuote
}

export interface TvGrowthMetricPoint {
  date: string
  value: number
}

export interface TvGrowthMetric {
  id: string
  label: string
  unit: string
  emoji: string
  lowerIsBetter?: boolean
  points: TvGrowthMetricPoint[]
}

export interface TvGrowthAward {
  id: string
  name: string
  emoji: string
  tier: string
  level: number
  /** 本次获奖实际计入余额的勋章数 */
  medals: number
  date: string
}

export interface TvGrowthMoment {
  id: string
  kind: string
  title: string
  note?: string
  date: string
  emoji?: string
  images: string[]
}

export interface TvGrowthPayload {
  child: {
    id: string
    name: string
    avatar: string
    color: string
    stageLabel: string
  }
  children: { id: string; name: string; avatar: string }[]
  stats: {
    height?: { value: number; unit: string; date: string }
    weight?: { value: number; unit: string; date: string }
    visionLeft?: { value: number; unit: string; date: string }
    visionRight?: { value: number; unit: string; date: string }
    badgeBalance: number
    workCount: number
    recordingCount: number
    streak: number
  }
  metrics: TvGrowthMetric[]
  awards: TvGrowthAward[]
  moments: TvGrowthMoment[]
  profile?: SlimProfile
}

export interface TvGalleryWork {
  id: string
  title: string
  note?: string
  date: string
  shared: boolean
  images: string[]
}

export interface TvGalleryRecording {
  id: string
  title: string
  date: string
  durationSec: number
  video: string
  thumb?: string
}

export interface TvGalleryPayload {
  children: { id: string; name: string; avatar: string }[]
  works: TvGalleryWork[]
  recordings: TvGalleryRecording[]
}

export interface TvStudyHomeworkItem {
  id: string
  subject: string
  emoji: string
  title: string
  status: 'assigned' | 'done' | 'reviewed'
  statusLabel: string
  /** 布置日期 YYYY-MM-DD */
  date: string
  /** 截止日期，没有截止日时为空 */
  dueLabel: string
  /** 已过截止日仍未完成 */
  overdue: boolean
  /** 老师给的评价，如「优」「良」，未批阅为空 */
  teacherGradeLabel: string
  knowledgePoints: string[]
}

export interface TvStudySubjectStat {
  subject: string
  emoji: string
  total: number
  done: number
}

export interface TvStudyScoreItem {
  id: string
  subject: string
  emoji: string
  examName: string
  date: string
  score: number
  fullScore: number
  /** 班级排名的展示文案，没有填写时为空 */
  rankLabel: string
}

/** 电视「学习」频道：作业进度、知识点复习、近期成绩，全部只读 */
export interface TvStudyPayload {
  child: {
    id: string
    name: string
    avatar: string
    color: string
    stageLabel: string
  }
  children: { id: string; name: string; avatar: string }[]
  todayLabel: string
  stats: {
    todayTotal: number
    todayDone: number
    weekTotal: number
    weekDone: number
    pending: number
    overdue: number
    reviewDue: number
    /** 近 30 天完成率，0–100，没有作业时为 null */
    monthRate: number | null
    lastScore?: { subject: string; score: number; fullScore: number; date: string }
  }
  homework: TvStudyHomeworkItem[]
  subjects: TvStudySubjectStat[]
  scores: TvStudyScoreItem[]
}

/**
 * 投屏看板上每个孩子的史诗摘要。史诗包定义与进度计算都在渲染层，
 * 由渲染层算好后经 IPC 推给主进程，不落库、不同步。
 */
export interface TvEpicCard {
  packId: string
  title: string
  emoji: string
  /** 本学段必达关卡完成数 */
  done: number
  /** 本学段必达关卡总数 */
  total: number
  /** 当前推进到的章节名，全部通关后为空 */
  chapter?: string
  /** 待家长确认的关卡数（只统计本学段必达关） */
  pending?: number
  /** 今天新确认通关的关卡数 */
  todayDone?: number
  /** 本学段必达关是否全部通关 */
  finished?: boolean
}

/** 投屏看板上正在进行的史诗闯关；渲染层进入/退出关卡时推送，不落库、不同步 */
export interface TvActiveEpic {
  childId: string
  childName: string
  packId: string
  packTitle: string
  packEmoji: string
  stageId: string
  stageTitle: string
  stageEmoji: string
  startedAt: string
}

export interface TvEpicPendingItem {
  recordId: string
  childId: string
  childName: string
  stageTitle: string
  stageEmoji: string
  date: string
  requestedAt: string
}

export interface TvEpicPendingPayload {
  requirePin: boolean
  children: { id: string; name: string; avatar: string }[]
  items: TvEpicPendingItem[]
}

export interface TvMediaFileInfo {
  title: string
  date: string
  kind: 'image' | 'video'
  url: string
}

/** 是否为家庭局域网常用的私有 IPv4（10/8、172.16/12、192.168/16） */
export function isPrivateIPv4(value: string): boolean {
  const parts = value.split('.')
  if (parts.length !== 4 || !parts.every((part) => /^\d{1,3}$/.test(part))) return false
  const octets = parts.map(Number)
  if (octets.some((octet) => octet < 0 || octet > 255)) return false
  const [first, second] = octets
  if (first === 10) return true
  if (first === 172 && second >= 16 && second <= 31) return true
  return first === 192 && second === 168
}
