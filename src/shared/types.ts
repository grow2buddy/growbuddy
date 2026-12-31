import type { ChildStage, EpicEnrollment, EpicSettings, EpicStageRecord } from './epic'
import type { FragmentState } from './fragments/types'
import type { TtsStatus, VoiceTtsSettings } from './speech/provider'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from './study'
import type { CloudAuthResult, CloudSyncDevice, CloudSyncState } from './sync/types'
import type {
  ReciteAttempt,
  ReciteRecording,
  SpeechEvaluateInput,
  SpeechEvaluateResult,
  SpeechStatus
} from './speech'
import type { MobileOpKind } from './sync/opKinds'
import type { StoredClientLog } from './clientLogs'
import type {
  TxLogClearResult,
  TxLogExportFormat,
  TxLogExportResult,
  TxLogPinStatus,
  TxLogQueryFilter,
  TxLogQueryResult,
  TxLogRetentionDays,
  TxLogStats,
  TxLogVerifyResult
} from './txlog/types'
import type {
  HardwareAiAudit,
  HardwareAiResult,
  HardwareAiUsage,
  HardwareBridgeState,
  HardwareDevicePublic,
  HardwareDeviceActionInput,
  HardwareActionResult,
  HardwareDraft,
  HardwareEvent,
  HardwareSettings,
  HardwareTutorial,
  VoiceTurnClearResult,
  VoiceTurnsResult,
  VoiceprintRegistration,
  VoiceprintState
} from './hardware'

export type Category = 'reading' | 'sport' | 'habit' | 'chores' | 'talent' | 'create'

/** 行为型：完成即打卡；作品型：需要记录作品内容，可选配图 */
export type ActivityType = 'behavior' | 'work'

/** 记账方向 */
export type LedgerDirection = 'income' | 'expense'

/** 记账分类：收入与支出各一套固定枚举，自定义分类二期再做 */
export type LedgerIncomeCategory = 'allowance' | 'gift' | 'chore' | 'study' | 'other'
export type LedgerExpenseCategory = 'snack' | 'toy' | 'book' | 'game' | 'donation' | 'other'
export type LedgerCategory = LedgerIncomeCategory | LedgerExpenseCategory

/** 钱包：每个孩子最多 10 个活跃钱包，默认钱包不可删除/归档 */
export interface Wallet {
  id: string
  childId: string
  name: string
  emoji?: string
  color?: string
  /** 默认钱包固定 id 为 wallet_default_<childId>，可改名但不可删除/归档 */
  isDefault?: boolean
  /** 归档钱包不占 10 个上限，也不出现在孩子端余额里 */
  archived?: boolean
  /** 孩子端钱包顺序，小的在前 */
  sort?: number
  createdAt: string
  updatedAt: string
  archivedAt?: string
}

/** 同家庭内钱包转账：只移动余额，不计收支、不发勋章 */
export type TransferStatus = 'active' | 'voided'

export interface Transfer {
  /** 客户端生成的幂等 id（transferId），重复提交返回原记录 */
  id: string
  fromWalletId: string
  toWalletId: string
  fromChildId: string
  toChildId: string
  /** 金额，单位：分（整数，> 0） */
  amount: number
  note: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  status: TransferStatus
  /** 一期仅家长可建 */
  by: 'parent'
  createdAt: string
  voidedAt?: string
  voidedBy?: string
}

/** 作品型下的方向：编程 / AI / 艺术（画画、手工同属艺术） */
export type WorkGroup = 'code' | 'ai' | 'art'

/** 必打卡日类型：每天 / 仅上学日 / 仅假期 */
export type RequiredDayMode = 'everyday' | 'school' | 'holiday'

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
  | 'ledgerCount'
  | 'ledgerStreak'
  /** 文明瞬间累计（习惯提醒的正向记录），与"不文明行为"无关，只数好的 */
  | 'habitCivil'

/** 目标状态：进行中 / 已完成 / 已放弃 */
export type GoalStatus = 'active' | 'done' | 'abandoned'

export type RewardType = 'item' | 'screen' | 'game' | 'companion'

/** 内置游戏游玩规则：按时长或按局数 */
export type GamePlayMode = 'time' | 'rounds'

/** 奖励分类：按勋章成本分档，小确幸 / 小惊喜 / 大心愿 */
export type RewardCategory = 'small' | 'medium' | 'large'

/** 库存重置周期 */
export type StockReset = 'weekly' | 'monthly' | 'yearly'

/** 允许兑换的日期类型：rest=仅节假日，weekday=仅工作日，null=任意 */
export type AllowedDays = 'rest' | 'weekday'

/** 孩子年级：1–6 为小学，7–9 为初中 */
export type ChildGrade = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

export interface Child {
  id: string
  name: string
  avatar: string
  color: string
  createdAt: string
  /** 孩子人脸照片：桌面端为 child-photos 目录下的文件名，网页/平板为 dataURL */
  photo?: string
  /** 学段：用于推荐史诗关卡；缺省按小学低年级处理 */
  stage?: ChildStage
  /** 生日 YYYY-MM-DD；没有年级时用于推算年龄与学段 */
  birthday?: string
  /** 年级 1–9；学习板块据此自动匹配学科 */
  grade?: ChildGrade
  /** 各端展示开关；缺省表示五个端全部展示 */
  channels?: ChildChannels
}

/** 孩子在各端的展示渠道：手机平板、电视、投屏、电脑、书桌终端 */
export type ChildChannel = 'phone' | 'tv' | 'cast' | 'desktop' | 'desk'

/** 各端展示开关，未写或为 true 表示展示 */
export interface ChildChannels {
  phone?: boolean
  tv?: boolean
  cast?: boolean
  desktop?: boolean
  desk?: boolean
}

export interface Activity {
  id: string
  name: string
  emoji: string
  /**
   * 方块大陆主题下的像素图标 id（见 PixelIcon 的画稿表）。
   * 缺省时仍用 emoji——emoji 是跨主题的兜底，不删。
   */
  icon?: string
  category: Category
  /** 缺省或 behavior 视为行为型；work 为作品型 */
  type: ActivityType
  /** 作品型方向，用于作品集筛选与艺术勋章统计 */
  group?: WorkGroup
  weeklyGoal: number
  /** 内置记账打卡项目：记账方向命中后自动完成当天打卡 */
  ledgerTrigger?: LedgerDirection
  /** 必打卡：漏打自动扣减勋章 */
  required?: boolean
  /** 必打卡日类型，缺省 everyday */
  requiredDays?: RequiredDayMode
  /** 每次漏打扣减勋章数，缺省 1 */
  penalty?: number
  /** 必打卡生效起始日 YYYY-MM-DD；开启当天写入，避免追溯历史 */
  requiredSince?: string
  /**
   * 适用孩子：缺省或空数组 = 全家共用（所有孩子都看到）。
   * 非空时只有列出的孩子在自己的打卡页、今日安排、周目标与小芽口中看到这一项；
   * 不适用也就不会因它被必打卡扣章。
   */
  childIds?: string[]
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
  /** 已同步到电脑的时间；手机端在照片上传并删除本地文件后写入 */
  syncedAt?: string
}

/** 成长档案：手工记录的成长瞬间分类 */
export type GrowthMomentKind = 'first' | 'essay' | 'award' | 'quote' | 'milestone' | 'health' | 'custom'

/** 成长档案：自定义身体指标定义（内置指标见 renderer/lib/growth.ts） */
export interface GrowthMetric {
  id: string
  label: string
  unit: string
  emoji: string
  /** 数值越低越好，如近视度数 */
  lowerIsBetter?: boolean
  /** 展示排序，越小越靠前 */
  sort?: number
}

/** 成长档案：一次身体数据测量 */
export interface GrowthMeasurement {
  id: string
  childId: string
  metricId: string
  value: number
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  by: 'parent'
  note?: string
  /** 来源照片（如视力筛查单），最多 1 张，本体在 works 目录 */
  images?: WorkImage[]
}

/** 成长档案：一条手工成长记录 */
export interface GrowthMoment {
  id: string
  childId: string
  kind: GrowthMomentKind
  title: string
  /** 简短说明：奖状的颁发单位/奖项、作文的点评等 */
  note?: string
  /** 优秀作文正文全文，最多 5000 字 */
  content?: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  by: 'parent' | 'child'
  emoji?: string
  tags?: string[]
  /** 图片元信息，最多 3 张，本体在 works 目录 */
  images?: WorkImage[]
}

/** 录屏来源类型 */
export type RecordingKind = 'work' | 'checkin' | 'epic' | 'free'

/** 一段录屏：数据文件里只保存相对路径和元信息，视频本体存放在 recordings 目录 */
export interface Recording {
  id: string
  childId: string
  kind: RecordingKind
  /** 作品打卡项目 id（可选） */
  activityId?: string
  /** 史诗 id（可选） */
  epicId?: string
  /** 史诗关卡 id（可选） */
  stageId?: string
  title: string
  /** 相对 recordings 目录的文件名 */
  path: string
  /** 封面文件名 */
  thumb?: string
  durationSec: number
  /** 字节数 */
  size: number
  mime: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  by: 'child' | 'parent'
  /** 是否已经展示给家人 */
  shared?: boolean
  sharedAt?: string
}

/** 可录制的屏幕或窗口 */
export interface CaptureSource {
  id: string
  name: string
  kind: 'screen' | 'window'
  /** 缩略图 dataURL，仅用于选源弹窗 */
  thumbnail?: string
}

/** 渲染层交给主进程落盘的录制结果 */
export interface SaveRecordingInput {
  id: string
  mime: string
  durationSec: number
  data: ArrayBuffer
  /** 封面 dataURL（jpeg） */
  thumb?: string
}

/** 主进程落盘后的文件信息 */
export interface SavedRecording {
  path: string
  thumb?: string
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
  /** 用勋章补签出来的“打卡”：只修复连续天数，不算当天的真实打卡 */
  repair?: boolean
  /** 作品型打卡：今天做了什么（必填） */
  note?: string
  /** 计时硬件记下的今日累计分钟数（同一天同活动累加，不是单段时长） */
  minutes?: number
  /** 作品图片（可选，最多 3 张） */
  images?: WorkImage[]
  /** 作品是否已经展示给家人 */
  shared?: boolean
  sharedAt?: string
}

/** 一笔零花钱收支记录，金额以分为单位存储 */
export interface LedgerEntry {
  id: string
  childId: string
  direction: LedgerDirection
  /** 金额，单位：分（整数） */
  amount: number
  /** 事项说明，必填，最多 40 字 */
  note: string
  /** 本地日期 YYYY-MM-DD */
  date: string
  /** ISO 时间戳 */
  at: string
  by: 'child' | 'parent'
  /** 自动打卡命中的内置记账项目 */
  activityId?: string
  /** 自动生成的打卡记录 id，用于撤销时同步回退 */
  checkinId?: string
  /** 由零花钱规则自动发放时，对应规则的 id */
  allowanceId?: string
  /** 所属钱包 id；迁移时统一回填 wallet_default_<childId> */
  walletId?: string
  /** 收支分类，用于图表汇总 */
  category?: LedgerCategory
}

export type AllowancePeriod = 'weekly' | 'monthly'

/** 零花钱自动发放规则：每个孩子最多一条 */
export interface LedgerAllowance {
  id: string
  childId: string
  enabled: boolean
  period: AllowancePeriod
  /** 每次发放金额，单位：分 */
  amount: number
  /** 要求周期内记账达标才发放；每周规则按「记满 minRecords 次」判定 */
  requireStreak: boolean
  /** 达标所需的本周期记账次数，默认 2（仅每周规则使用，取值 1–7） */
  minRecords?: number
  /** 规则生效日期 YYYY-MM-DD，避免启用后补发历史周期 */
  startDate: string
  /** 已结算到的周期：周为周一 YYYY-MM-DD，月为 YYYY-MM */
  lastSettledPeriod?: string
  /** 最近一次自动发放生成的账目 id */
  lastEntryId?: string
  /** 发放到哪个钱包；迁移时统一回填 wallet_default_<childId> */
  walletId?: string
  updatedAt: string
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
  /** 重复周期：缺省为一次性勋章；weekly 按周结算，monthly 按月结算 */
  repeat?: 'weekly' | 'monthly'
  /** 等级阈值（升序，1–4 个）。有值时 threshold 恒等于 levels[0] */
  levels?: number[]
  tier: BadgeTier
  enabled: boolean
}

export interface BadgeAward {
  id: string
  childId: string
  ruleId: string
  date: string
  at: string
  /** 重复勋章的周期标识：周为周一日期 YYYY-MM-DD，月为 YYYY-MM */
  period?: string
  /** 等级（1 起），一次性勋章为 1 */
  level?: number
  /** 本次实际计入余额的勋章数快照 */
  medals?: number
}

/** 多级勋章的轮次：记录满级重新开始时的累计基线，新一轮从基线之后重新计数 */
export interface BadgeRound {
  id: string
  childId: string
  ruleId: string
  /** 第几轮，从 1 开始；每次重新开始 +1 */
  round: number
  /** 本轮开始时的累计次数基线 */
  baseline: number
  at: string
}

export interface Reward {
  id: string
  name: string
  emoji: string
  type: RewardType
  cost: number
  /** 星能成本；缺省按 0（不收星能）。与 cost 不能同时为 0，均为非负整数 */
  starCost?: number
  /** 屏幕时间奖励：设备名称，如 电视 / 平板 / 手机 */
  device?: string
  /** 屏幕时间奖励：单次时长（分钟） */
  minutes?: number
  /** 内置游戏奖励：游戏 id，如 2048 / snake / gomoku */
  gameId?: string
  /** 内置游戏奖励：游玩规则，缺省按 time */
  playMode?: GamePlayMode
  /** 内置游戏奖励：按局数时的总可玩局数 */
  plays?: number
  /** 分类：小确幸 / 小惊喜 / 大心愿，缺省时按成本推导 */
  category?: RewardCategory
  /** 剩余可兑换次数；null/缺省 = 不限量，0 = 已兑完，>0 = 剩余次数 */
  stock?: number | null
  /** 每个周期的可兑换上限；stockReset 有值时，新周期开始 stock 重置为 stockLimit */
  stockLimit?: number | null
  /** 重置周期；null/缺省 = 不重置（终身库存） */
  stockReset?: StockReset | null
  /** stock 当前所对应的周期标识，用于判断是否需要重置 */
  stockPeriod?: string | null
  /** 允许兑换的月份（1–12）；null/缺省 = 全年可兑 */
  allowedMonths?: number[] | null
  /** 允许兑换的日期类型；null/缺省 = 任意日期 */
  allowedDays?: AllowedDays | null
  /** 每个孩子每日可兑次数的通用兜底上限（不分工作日/节假日）；null/缺省 = 不限。专属字段优先于本字段 */
  dailyLimit?: number | null
  /** 工作日（学习日）每个孩子每日可兑次数上限；null/缺省 = 不限，回退 dailyLimit */
  weekdayDailyLimit?: number | null
  /** 节假日每个孩子每日可兑次数上限；null/缺省 = 不限，回退 dailyLimit */
  restDailyLimit?: number | null
  /** 每个孩子累计可兑次数上限（不按天重置）；null/缺省 = 不限 */
  perChildLimit?: number | null
  archived?: boolean
}

export interface Redemption {
  id: string
  childId: string
  reward: string
  cost: number
  /** 成交时的星能成本快照；缺省按 0。撤销时按此快照返还星能 */
  starCost?: number
  note?: string
  date: string
  at: string
  /** 关联的奖励库条目 id，用于回查图标与库存回补；自由输入兑换时缺省 */
  rewardId?: string
  /** 奖励类型；旧记录缺省视为 item */
  type?: RewardType
  /** 屏幕时间：设备名称 */
  device?: string
  /** 屏幕时间：单次时长（分钟） */
  minutes?: number
  /** 内置游戏：游戏 id */
  gameId?: string
  /** 内置游戏：游玩规则 */
  playMode?: GamePlayMode
  /** 内置游戏：按局数时的总可玩局数 */
  plays?: number
  /** 内置游戏：已完成的局数 */
  playsUsed?: number
  /** 屏幕时间券是否已核销；普通奖励与旧记录缺省视为已完成 */
  used?: boolean
  usedAt?: string
  /** 养成物兑换：关联的养成物种类 id（见 pets catalog） */
  speciesId?: string
}

/** 星能学习产出来源动作（唯一来源：学习板块） */
export type StarEnergyStudyKind =
  | 'studyHomework'
  | 'studyKnowledge'
  | 'studyScores'
  | 'reciteAttempts'

/** 星能流水来源：学习产出 + 三类消耗 */
export type StarEnergySourceKind =
  | StarEnergyStudyKind
  | 'reward'
  | 'theme'
  | 'petCare'

/** 星能孩子级读取模型：余额 + 当日计数 + 分动作计数 */
export interface StarEnergyState {
  childId: string
  starEnergy: number
  /** 当日计数所属自然日 YYYY-MM-DD */
  starEnergyDate: string
  starEnergyEarnedToday: number
  starEnergyEarnedByKind: Record<StarEnergyStudyKind, number>
}

/** 星能流水：append-only，用于幂等与对账；金额恒为正，方向由 direction 表示 */
export interface StarEnergyLog {
  id: string
  childId: string
  direction: 'earn' | 'spend' | 'refund'
  sourceKind: StarEnergySourceKind
  sourceId: string
  amount: number
  date: string
  at: string
  /** refund 对应的原 spend 流水 id */
  relatedLogId?: string
}

/** 星能产出规则（家长侧可配；非法值在规范化时回落默认值） */
export interface StarEnergyRules {
  /** 每日总产出上限，固定 5 */
  dailyCap: number
  kinds: Record<StarEnergyStudyKind, { points: number; dailyLimit: number }>
}

/** 养成物种类：宠物或植物（catalog 常量，不入库） */
export type CompanionKind = 'pet' | 'plant'

/** 养成物的一个成长阶段 */
export interface CompanionStage {
  name: string
  /** 进入该阶段所需的累计经验；首阶段为 0 */
  expRequired: number
  /** 阶段占位 emoji；正式视觉由 pets2d 位图提供 */
  emoji: string
}

/** 养成物种类定义（catalog 常量，不入库） */
export interface CompanionSpecies {
  id: string
  name: string
  kind: CompanionKind
  /** 兑换所需勋章 */
  cost: number
  stages: CompanionStage[]
}

/** 照顾动作 */
export type CareAction = 'feed' | 'water' | 'play'

/** 一只被孩子领养的养成物实例（入库） */
export interface Pet {
  id: string
  childId: string
  speciesId: string
  /** 孩子可自定义的昵称，缺省用种类名 */
  name: string
  /** 当前阶段下标，由 exp 推导 */
  stageIndex: number
  /** 累计经验 */
  exp: number
  /** 心情 0-100 */
  mood: number
  /** 最近一次照顾日期 YYYY-MM-DD，用于跨天重置每日次数 */
  lastCareDate?: string
  /** 当天已照顾次数 */
  careToday: number
  createdAt: string
  /** 关联的兑换记录 id，撤销兑换时级联清理 */
  redemptionId?: string
  /** 已播放过进化仪式的最高阶段；旧存档迁移时初始化为当前阶段，避免一次性补弹 */
  celebratedStage?: number
  /**
   * 最近一次已应用的照顾操作 id（兼容旧数据 / 快速命中）。
   * 手机端网络重试会重放同一条 `pet.care`，靠它保证 careToday / exp / mood 只加一次。
   */
  lastCareOpId?: string
  /**
   * 有界已应用照顾操作 id 集合（保留最近 16 条）。
   * 只记 `lastCareOpId` 时，A→B→A 的乱序重放会让 A 二次结算；
   * 集合可以保证任意重放顺序下都只结算一次。
   * 边界（产品已接受）：超过 16 个不同 op 后最早一条会被淘汰，
   * 若再重放会再结算一次；受每日 3 次上限约束，不会无限增长。
   */
  careOpIds?: string[]
}

/** 养成纪念册条目类型：进化里程碑 / 探险明信片 / 章节旅程奖励 */
export type PetMemoryType = 'evolve' | 'postcard' | 'chapter'

export interface PetMemory {
  id: string
  childId: string
  /** 关联的养成物（明信片由哪只宠物带回） */
  petId?: string
  speciesId?: string
  type: PetMemoryType
  /** ISO 时间戳 */
  at: string
  title: string
  text: string
  /** evolve：到达的阶段下标 */
  stageIndex?: number
  /** postcard：探险地点 id；chapter：所属主题 id */
  locationId?: string
  /** chapter：所属主题 id */
  themeId?: string
  /** chapter：所属章节 id */
  chapterId?: string
  /** 预留：明信片配图 key（主题切片等）；当前用 2D 舞台实时渲染 */
  imageKey?: string
  /** 来源行为 */
  source?: 'checkin' | 'care' | 'focus' | 'system'
}

/** 图鉴解锁进度：每个孩子 × 物种 的历史最高阶段（宠物放生后仍保留） */
export interface PetDexEntry {
  childId: string
  speciesId: string
  maxStage: number
}

/** 探险明信片里程状态：每个孩子一条，按日真实打卡幂等结算 */
export interface PetAdventureState {
  childId: string
  /** 已结算基准日期 YYYY-MM-DD；跨天不补前一天里程，避免一次爆多张 */
  settledDate?: string
  /** 该基准日期已计入里程的真实打卡条数（排除补签） */
  settledCheckins?: number
  /** 距下一张明信片的累计探险里程 */
  progress: number
  /** 累计收到的明信片数量 */
  totalPostcards: number
  updatedAt?: string
}

/** 章节奖励实际发放快照，避免后续改配置影响历史领取 */
export interface ChapterRewardSnapshot {
  /** 发放的勋章（花园主题文案为小红花）数量 */
  medals?: number
  /** 写入纪念册的章节记录 id */
  memoryId?: string
  /** 对应的勋章流水 id */
  medalAdjustmentId?: string
}

/** 主题章节奖励领取记录：每个孩子 × 主题 × 章节至多一条 */
export interface ChapterClaim {
  /** 稳定主键：{childId}::{themeId}::{chapterId} */
  id: string
  childId: string
  themeId: string
  chapterId: string
  /** 领取时从真实打卡历史派生的达成日期 YYYY-MM-DD */
  unlockedDate?: string
  claimedAt: string
  /** 奖励配置版本 */
  rewardVersion: string
  reward: ChapterRewardSnapshot
  createdAt: string
}

export type TimerStatus = 'running' | 'finished' | 'stopped'

/** manual 手动创建；reward 兑换屏幕时间自动创建；auto 预留自动触发 */
export type TimerSource = 'manual' | 'reward' | 'auto'

export type TimerCreatedBy = 'child' | 'parent' | 'system'

/** 到点动作：默认只提醒；turnOffTv 额外关闭电视 */
export type TimerAction = 'none' | 'turnOffTv'

export type TimerActionResult = 'ok' | 'failed' | 'skipped'

/** 一次通用倒计时：手动创建、兑换屏幕时间自动创建或系统自动触发 */
export interface Timer {
  id: string
  /** 归属孩子；null 表示不区分孩子的家庭计时 */
  childId: string | null
  /** 展示标题，如「看电视」「阅读时间」 */
  title: string
  emoji: string
  minutes: number
  /** ISO 时间戳 */
  startedAt: string
  /** ISO 时间戳，到点时间 */
  endsAt: string
  status: TimerStatus
  source: TimerSource
  createdBy: TimerCreatedBy
  /** 到点动作，默认 none */
  action: TimerAction
  /** 屏幕时间设备名，用于展示和关电视提示 */
  device?: string
  /** source=reward 时对应的兑换记录 id */
  redemptionId?: string
  /** 已发送“快结束”提醒的时间 */
  warnedAt?: string
  endedAt?: string
  /** 到点动作执行结果 */
  actionResult?: TimerActionResult
  actionError?: string
}

/** 家长可维护的快捷计时场景，孩子点一下即可开始 */
export interface TimerPreset {
  id: string
  title: string
  emoji: string
  minutes: number
  action: TimerAction
}

/** 计时器提醒设置 */
export interface TimerSettings {
  /** 提前多少分钟提醒，0 表示不提前提醒 */
  warnMinutes: number
  /** 通过米家音箱播报提醒 */
  announce: boolean
  /** 兑换屏幕时间时默认到点关电视 */
  autoOffTv: boolean
  /** 开始计时后自动打开电视并投屏（画面含计时信息） */
  autoCast: boolean
  /** 米家电视的 miot did */
  tvDeviceId: string
  tvDeviceName: string
}

/** 主进程推送的计时事件，渲染层据此更新计时状态 */
export interface TimerEvent {
  timerId: string
  phase: 'warn' | 'end'
  message: string
  remainingMinutes?: number
  actionResult?: TimerActionResult
  actionError?: string
}

export interface MedalAdjustment {
  id: string
  childId: string
  /** 正数为奖励额外勋章，负数为扣减 */
  amount: number
  reason: string
  at: string
  /** parent 手动调整；system 必打卡自动扣减/退回；child 孩子用勋章补签 */
  by: 'parent' | 'system' | 'child'
  /** 自动扣减/退回关联的打卡项目 */
  activityId?: string
  /** 自动记录归属的漏打日期 YYYY-MM-DD */
  date?: string
  /** penalty=漏打扣减；refund=补卡退回；exempt=外出豁免冲正；habit=习惯提醒超时扣减；habit_refund=补修/撤销退回；chapter_reward=章节旅程奖励；calibration=启动校准待核对；deduction=删除打卡/记账收回审计 */
  kind?: 'penalty' | 'refund' | 'exempt' | 'habit' | 'habit_refund' | 'chapter_reward' | 'calibration' | 'deduction'
  /** 审计事件实际发生时间（如原文记录的时间）；普通调整可省略，取 at */
  occurredAt?: string
  /** 审计来源记录 id（打卡 / 记账 / 勋章 id），用于删除与重新添加的幂等 */
  sourceId?: string
  /** 审计关联的勋章规则 id，用于按来源记录 + 规则做幂等 */
  ruleId?: string
  /** refund 记录对应的 penalty 记录 id，用于幂等与撤销 */
  refundOf?: string
  /** 习惯提醒：扣减/退回关联的observation id */
  habitObservationId?: string
}

/**
 * 外出 / 生病等「计划性缺勤」登记。
 * 命中区间的日子里不生成漏打扣减，连续天数不中断（单项豁免只放过该项目的扣减）。
 */
export interface DayExemption {
  id: string
  childId: string
  /** 起止日期，含两端，YYYY-MM-DD */
  startDate: string
  endDate: string
  /** 出门旅行 / 生病 / 学校活动 / 其他 */
  kind: 'trip' | 'sick' | 'school' | 'other'
  /** all=整天放过；required=只放过必打卡项；activity:<id>=只放过某个项目 */
  scope: 'all' | 'required' | `activity:${string}`
  note?: string
  createdBy: 'parent'
  createdAt: string
  /** 事后补登记（起始日期早于登记当天） */
  backfill?: boolean
}

/** 习惯提醒的场景权重：1 轻 / 2 中 / 3 重 */
export type HabitWeight = 1 | 2 | 3

/** 家庭公约条目：一条规则对应一个"什么事要怎么做" */
export interface HabitRule {
  id: string
  /** 空表示家庭共用，适用于全部孩子 */
  childId?: string
  /** socks | shoes | trash | toys | desk | dishes | custom */
  sceneId: string
  icon: string
  title: string
  expectedAction: string
  weight: HabitWeight
  /** 7 天内第 N 次起才扣章，默认 3（可 1–9） */
  repeatThreshold: number
  /** 超时扣减勋章数，默认等于 weight（可 1–99） */
  deductMedals: number
  /** 修复窗口小时，默认 12（可 2 / 12 / 24） */
  repairWindowHours: number
  enabled: boolean
  sort?: number
  createdAt: string
  updatedAt: string
}

/** 习惯记录状态；pending_* 与 disputed 一律跳过结算，宁可漏扣不可错扣 */
export type HabitObservationStatus =
  | 'pending_repair'
  | 'repaired'
  | 'pending_confirm'
  | 'pending_help'
  | 'disputed'
  | 'expired_deducted'
  | 'expired_no_deduct'
  | 'revoked'
  | 'excused'
  /** 文明瞬间只记录正向，不进修复与结算流程 */
  | 'logged'

/** 一条习惯记录，永远一人一行；多选孩子时同批共用 batchId，但互不联动 */
/**
 * 超时结算的判定原因：
 * - below_threshold：7 天内同类次数没到门槛（不算保护，只是这次没扣）
 * - rule_capped：单条规则 7 天已扣满 2 次
 * - total_capped：该孩子 7 天习惯扣章已满 5 枚
 * - no_balance：勋章余额不足，扣到 0
 */
export type HabitSettleReason = 'below_threshold' | 'rule_capped' | 'total_capped' | 'no_balance'

export interface HabitObservation {
  id: string
  childId: string
  ruleId?: string
  /** 一次多选操作生成的批次标记，仅用于整批撤销与重复提示 */
  batchId?: string
  kind: 'reminder' | 'civil'
  sceneId: string
  /** 创建时快照，后续改规则不影响历史记录 */
  title: string
  expectedAction: string
  weight: HabitWeight
  at: string
  date: string
  /** 玄关 | 客厅 | 卧室 | 书桌 | 卫生间 | 厨房 | 自定义 */
  location?: string
  /** ≤60 字 */
  note?: string
  /** 定位照相对文件名；同批多人共用一份 */
  photoName?: string
  status: HabitObservationStatus
  /** at + repairWindowHours */
  repairDeadline: string
  repairedAt?: string
  repairedBy?: 'child' | 'parent'
  /** 扣减对应 medal_adjustments.id */
  deductionId?: string
  /** 余额不足时实际扣除数 */
  actualDeducted?: number
  /** 超时结算的判定原因，仅 expired_* 记录有值；周报据此区分「次数没到」与「熔断保护」 */
  settleReason?: HabitSettleReason
  /** 孩子端可见，默认 true */
  childVisible?: boolean
  source?: 'desktop' | 'mobile' | 'tablet'
  /** 手机端离线队列幂等键；同批各行共用一个 */
  clientOpId?: string
  createdAt: string
  updatedAt: string
}

export interface HabitSettings {
  /** 模块总开关，关闭后孩子端卡片与家长端页签同时隐藏 */
  enabled: boolean
  /** 每人每天提醒记录上限，默认 3（可 1–9） */
  dailyLimit: number
  /** 文明瞬间每人每天上限，默认 9 */
  civilDailyLimit: number
  /** 自证即通过：孩子点"我修好了"直接转已修复，默认开启 */
  autoApproveProof: boolean
  /** 定位照保留天数，0 表示永久 */
  photoRetentionDays: number
  /** 孩子端是否展示定位照 */
  showPhotoToChild: boolean
  /**
   * 家庭空间清单（记录时「在哪儿」的候选）。全端共享，随 habits 分区同步到手机 / 平板。
   * 首次由米家家庭房间自动导入，之后可在设置页增删；手机端自定义位置也会回写到这里。
   */
  rooms?: string[]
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
  /** 绑定史诗：该史诗每确认完成一关自动推进（如 poetry = 古诗背诵） */
  boundEpicId?: string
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
  /** 工作日进入展示模式的结束时间 HH:mm；过了这个点不再自动进看板（缺失按 21:30 处理） */
  weekdayEnd?: string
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

/**
 * 进入成长看板的来源，主进程据此决定能不能动窗口：
 * - user：用户主动打开（托盘、家长中心预览），允许显示/置顶/抢焦点
 * - schedule：到点自动展示，仅在窗口已在前台时生效，绝不把后台窗口放出来
 * - idle：应用内空闲自动展示，仅在窗口已在前台时生效，不 show / 不 focus
 */
export type DisplayEntrySource = 'user' | 'schedule' | 'idle'

/** 到点把今日打卡情况推送到电视（DLNA） */
/** 电视电源处理方式：auto 米家电视直连，scene 米家手动场景，none 不处理 */
export type TvCastPowerAction = 'auto' | 'scene' | 'none'

/** 分时段引导推送的时段：晨间 / 下午闯关学习 / 傍晚习惯奖励 */
export type TvPushSlotKind = 'morning' | 'afternoon' | 'evening'

export interface TvPushSlot {
  kind: TvPushSlotKind
  /** 触发时间 HH:mm */
  time: string
  enabled: boolean
}

/** 周末（可选每天）分时段把成长引导推送到电视 */
export interface TvWeekendPushSettings {
  enabled: boolean
  /** 仅周六周日推送；关闭则每天按时段推送 */
  weekendsOnly: boolean
  /** 仅检测到有人在家时推送；未接入人体传感器时关闭即不拦截 */
  requirePresent: boolean
  slots: TvPushSlot[]
}

export interface TvCastSettings {
  enabled: boolean
  /** 每天自动投屏的时间点 HH:mm，去重排序 */
  times: string[]
  /** 单次投屏时长（分钟）；0 表示一直投到手动停止 */
  durationMinutes: number
  /** 画面刷新间隔（秒） */
  refreshSeconds: number
  /** 已选电视的 UPnP UDN */
  rendererId: string
  rendererName: string
  /** 电视上一次被发现的局域网地址，用于跳过等待扫描 */
  rendererHost: string
  /** UPnP 设备描述地址 */
  rendererLocation: string
  /** AVTransport 控制地址 */
  rendererControlUrl: string
  /** 到点投屏前如何打开电视 */
  powerOn: TvCastPowerAction
  /** powerOn=scene 时要执行的米家场景 */
  powerOnSceneId: string
  powerOnSceneName: string
  /** 投屏结束后如何关闭电视 */
  powerOff: TvCastPowerAction
  /** powerOff=scene 时要执行的米家场景 */
  powerOffSceneId: string
  powerOffSceneName: string
  /** 周末分时段成长引导推送 */
  weekendPush: TvWeekendPushSettings
}

/** 已安装的电视端（WebView 壳 + 电视 Web）连接信息 */
export interface TvClientSettings {
  /** adb 序列号，通常为 host:5555 */
  deviceId: string
  deviceName: string
  /** 电视 IP */
  host: string
  /** ADB 端口，默认 5555 */
  port: number
  /** 电视端访问电脑服务用的局域网令牌 */
  token: string
  /** 已安装的电视端版本 */
  appVersion: string
  installedAt: string | null
  lastSeenAt: string | null
  /** 电视上点亮史诗前是否要求输入家长 PIN */
  epicRequirePin: boolean
}

export type TvSetupPhase =
  | 'idle'
  | 'scanning'
  | 'connecting'
  | 'unauthorized'
  | 'connected'
  | 'installing'
  | 'launching'
  | 'verifying'
  | 'done'
  | 'error'

export interface TvSetupCandidate {
  host: string
  port: number
  name: string
  source: 'dlna' | 'adb' | 'miotv' | 'scan'
  adbState?: 'device' | 'unauthorized' | 'offline' | 'unknown'
}

export interface TvSetupState {
  phase: TvSetupPhase
  host: string
  port: number
  deviceId: string
  deviceName: string
  model: string
  androidVersion: string
  installedVersion: string
  apkVersion: string
  token: string
  error: string
  hint: string
  logs: string[]
  updatedAt: string
}

export interface TvSetupStartInput {
  host: string
  port?: number
  /** 默认 true；为 false 时只连接与启动，不安装 */
  install?: boolean
  /** 可复用设置里的 token；为空时主进程生成 */
  token?: string
}

export interface TvEpicConfirmRequest {
  requestId: string
  recordId: string
}

export interface TvEpicConfirmResult {
  ok: boolean
  error?: string
  message?: string
}

/** 局域网内发现的 DLNA 投屏设备 */
export interface TvCastDevice {
  id: string
  name: string
  model: string
  host: string
  location: string
  controlUrl: string
}

/** 主进程回传的电视投屏状态 */
export interface TvCastState {
  phase: 'idle' | 'casting' | 'error'
  /** 当前画面通道：视频通道清晰度更高，图片为编码失败时的兜底 */
  mode: 'video' | 'image' | null
  /** 是否由到点计划触发 */
  auto: boolean
  deviceName: string
  startedAt: string | null
  endsAt: string | null
  lastPushAt: string | null
  lastError: string | null
  frameCount: number
}

export type TvCastFirewallStatus = 'granted' | 'missing' | 'unsupported'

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
  /** 勋章兑换成功时播报 */
  announceRedeem: boolean
}

export interface MiDevice {
  id: string
  name: string
  model: string
  /** miot 设备 did，用于米家云属性控制 */
  miotDid?: string
  /** 根据名称/型号判断是否为电视 */
  isTv?: boolean
  /** 云端上报的在线状态；缺省表示暂未获取到 */
  online?: boolean
}

/** 米家「手动控制」场景 */
export interface MiScene {
  id: string
  name: string
  homeId: string
  homeName: string
}

/** 米家家庭下的房间及其设备 */
export interface MiHomeRoom {
  id: string
  name: string
  deviceIds: string[]
}

/** 米家家庭：用于按家庭筛选设备 */
export interface MiHome {
  id: string
  name: string
  /** 家庭下的设备 did（含未分房间与各房间内设备）；为空时不按家庭过滤 */
  deviceIds: string[]
  /** 房间列表，用于按房间分组展示 */
  rooms?: MiHomeRoom[]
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
  kind: 'checkin' | 'goal' | 'redeem'
  childName: string
  activityName?: string
  goalName?: string
  /** 兑换的奖励名称 */
  rewardName?: string
  /** 兑换消耗的勋章数 */
  cost?: number
  doneCount?: number
  totalCount?: number
  badges?: string[]
}

export interface CheckinSettings {
  /** 限制孩子端打卡、作品、记账、目标与史诗操作 */
  enabled: boolean
  /** 工作日及调休上班日允许操作的起始时间 HH:mm */
  weekdayStart: string
  /** 连续打卡断了以后，孩子可以用勋章补签；不填按默认开启 */
  repair?: StreakRepairSettings
}

/** 连续打卡补签规则 */
export interface StreakRepairSettings {
  enabled: boolean
  /** 每补一天消耗的勋章 */
  medals: number
  /** 一次最多补几天 */
  maxDays: number
}

/** 兑换时段限制：仅限制孩子端兑换，家长登记不受限 */
export interface RedeemSettings {
  enabled: boolean
  /** 工作日允许兑换的起始时间 HH:mm */
  weekdayStart: string
  /** 工作日允许兑换的结束时间 HH:mm */
  weekdayEnd: string
}

export type MemoryKind = 'habit' | 'preference' | 'interest' | 'trait' | 'event' | 'limit'
export type MemorySource = 'manual' | 'ai'

/** 孩子长期记忆：由 AI 提炼或家长手记，作为 Agent 决策与主动提醒的参考 */
export interface MemoryItem {
  id: string
  childId: string
  kind: MemoryKind
  /** 一句话，最多 80 字 */
  content: string
  tags: string[]
  /** 0–1 */
  confidence: number
  source: MemorySource
  /** 证据描述，如「2026-11-17 阅读打卡」 */
  evidence: string[]
  pinned: boolean
  status: 'active' | 'archived'
  createdAt: string
  updatedAt: string
  lastSeenAt?: string
}

export type AssistantTaskKind = 'family' | 'smart'
export type AssistantTaskStatus = 'active' | 'paused' | 'done' | 'abandoned'
export type TaskScheduleType = 'once' | 'daily' | 'weekly'

export interface TaskSchedule {
  type: TaskScheduleType
  /** once：YYYY-MM-DD */
  date?: string
  /** HH:mm */
  time?: string
  /** weekly：0=周日 … 6=周六 */
  weekdays?: number[]
}

export interface TaskStep {
  id: string
  title: string
  done: boolean
  doneAt?: string
}

/** 家庭任务 / 智能任务：带步骤、周期与执行记录，不参与打卡周目标与勋章 */
export interface AssistantTask {
  id: string
  childId: string | null
  title: string
  description?: string
  kind: AssistantTaskKind
  status: AssistantTaskStatus
  schedule: TaskSchedule
  steps: TaskStep[]
  source: 'parent' | 'agent'
  tags: string[]
  /** 来源 AI 建议（洞察）id，用于闭环追溯 */
  sourceInsightId?: string
  createdAt: string
  updatedAt: string
  lastRunAt?: string
  doneAt?: string
}

export interface TaskRun {
  id: string
  taskId: string
  childId: string | null
  /** YYYY-MM-DD */
  date: string
  at: string
  status: 'done' | 'partial' | 'skipped'
  note?: string
}

export type InsightKind =
  | 'habitSummary'
  | 'parentSuggestion'
  | 'workReview'
  | 'encouragement'
  | 'taskPlan'
  | 'homeworkReview'
  | 'schoolReminder'
  | 'deskCheck'
  | 'studyReview'
  | 'studyBrief'

/** AI 生成的洞察、总结、建议与评价 */
export interface Insight {
  id: string
  childId: string | null
  kind: InsightKind
  audience: 'parent' | 'child'
  title: string
  content: string
  /** 作品评价等结构化结果 */
  data?: unknown
  /** 关联 checkin / activity / goal / task */
  refId?: string
  /** 已采纳为任务时关联的任务 id，形成「建议→采纳→完成」闭环 */
  adoptedTaskId?: string
  date: string
  at: string
  read: boolean
  dismissed: boolean
  model?: string
}

export interface AssistantReminder {
  id: string
  title: string
  emoji: string
  childId: string | null
  /** HH:mm[] */
  times: string[]
  /** 0–6；null = 每天 */
  weekdays: number[] | null
  channel: 'system' | 'mi' | 'both'
  enabled: boolean
  createdAt: string
}

export type AssistantChatActionType =
  | 'createReminder'
  | 'createTask'
  | 'addMemory'
  | 'checkin'
  | 'redeem'
  | 'timer'

/** 对话中由小芽自动执行、且可单独撤销的一次数据变更 */
export interface AssistantChatAction {
  id: string
  type: AssistantChatActionType
  /** 展示文案，如「已创建提醒：阅读 19:00」 */
  label: string
  /** 新建实体的 id，用于撤销 */
  targetId: string
  undone: boolean
}

/** 家长与小芽的一轮对话消息，仅保存在本机 */
export interface AssistantChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  at: string
  actions?: AssistantChatAction[]
  error?: string
  model?: string
  /** 孩子端首页：待确认的兑换（确认后才扣款），仅孩子端使用 */
  pendingRedeem?: { reward: string; rewardId?: string }
  /** 孩子端首页：小芽建议、要孩子自己点一下才生效的动作（不自动执行） */
  choices?: BuddyChatChoice[]
}

/**
 * 孩子端点一下才执行的动作。
 * 孩子端对话里「打卡 / 计时」不再自动落地，改为列出来给孩子点选，
 * 避免一句话就把今天的卡片全部打掉。
 */
export interface BuddyChatChoice {
  id: string
  kind: 'checkin' | 'timer'
  /** 按钮文字，如「打卡：亲子阅读 20 分钟」 */
  label: string
  /** 打卡的活动名，原样来自模型或今日安排 */
  activity?: string
  /** 计时分钟数 */
  minutes?: number
  title?: string
  /** 孩子已经点过，按钮变成「已记录」 */
  used?: boolean
}

/** 教练卡片按「触发 + 孩子」聚合的计数 */
export interface CoachCounter {
  exposed: number
  opened: number
  adoptedTask: number
  adoptedReminder: number
  snoozed: number
  dismissed: number
  /** 模型生成且通过校验的卡片数 */
  ai: number
  /** 本地模板兜底的卡片数 */
  template: number
  /** JSON / 内容校验失败次数 */
  parseFail: number
  /** 模型调用次数（解析失败率分母） */
  genCall: number
}

/** 教练按日聚合：保留 90 天，控制 settings 体积 */
export interface CoachDayStats {
  notifySent: number
  notifySuppressed: number
  /** `${trigger}|${childId}` → 计数 */
  cards: Record<string, CoachCounter>
}

/** append-only 状态变更事件：关闭通知率不能只看终态快照 */
export interface CoachStateEvent {
  type:
    | 'notify_off'
    | 'notify_on'
    | 'coach_off'
    | 'coach_on'
    | 'assistant_off'
    | 'assistant_on'
    | 'task_removed'
  at: string
  /** task_removed 记录关联的任务 id */
  refId?: string
}

/** 主动式成长教练设置：全部走 settings JSON，不新增表 */
export interface CoachSettings {
  /** 总开关，默认关闭，灰度开启 */
  enabled: boolean
  /** 教练系统通知开关，关闭后卡片仍可见 */
  notify: boolean
  /** `${date}|${slot}`：同一评估时点不重复评估 */
  lastEvaluateSlot: string
  /** 最近一次成功发送教练通知的日期，每户每日最多 1 条 */
  lastNotifyDate: string
  /** 按日聚合，保留 90 天 */
  days: Record<string, CoachDayStats>
  /** append-only 状态变更事件，保留 90 天 */
  events: CoachStateEvent[]
}

/** 渲染层请求主进程发送教练通知 */
export interface CoachNotifyRequest {
  insightId: string
  trigger: string
  /** 1–7，只有 1–2 允许发通知 */
  priority: number
  title: string
  body: string
  childId: string
}

export interface CoachNotifyResult {
  sent: boolean
  /** sent=false 时的抑制原因，写入 coach.notify.suppressed */
  reason?: string
}

export interface AssistantSettings {
  enabled: boolean
  reminders: AssistantReminder[]
  /** 每日总结时间 HH:mm */
  digestTime: string
  /** 每周总结日 0–6 */
  weeklyDigestDay: number
  autoWorkReview: boolean
  /** 允许把作品图发送给模型厂商 */
  allowImageToCloud: boolean
  lastDigestDate: string
  /** YYYY-Www */
  lastWeeklyDigest: string
  /** `${key}|${date}|${time}` → ISO；只保留 7 天 */
  reminderFires: Record<string, string>
  /** 上学提醒（Phase 2） */
  schoolReminder: SchoolReminderSettings
  /** 书桌检查（Phase 2） */
  deskCheck: DeskCheckSettings
  /** 上次上学提醒触发日期 YYYY-MM-DD，避免同日重复 */
  lastSchoolReminderDate: string
  /** 小芽对话记录，仅本机保存，最多 60 条 */
  chatMessages: AssistantChatMessage[]
  /** 主动式成长教练（v1.18） */
  coach: CoachSettings
}

export interface SchoolReminderSettings {
  enabled: boolean
  /** HH:mm */
  time: string
  /** 天气城市，留空则只给通用建议 */
  city: string
  /** 0–6，默认周一到周五 */
  weekdays: number[]
  /** 家长追加的清单项 */
  customItems: string[]
}

export interface DeskCheckSettings {
  /** 使用的摄像头设备 id */
  deviceId: string
  /** 需要在画面中看到的物品 */
  checklist: string[]
}

export interface AiSettings {
  enabled: boolean
  activeProviderId: string
  model: string
  visionModel: string
  temperature: number
  maxTokens: number
}

/** 渲染层可见的模型厂商配置，不含 API Key 明文 */
export interface AiProviderPublic {
  id: string
  presetId: string
  label: string
  baseUrl: string
  model: string
  visionModel: string
  hasKey: boolean
}

export interface AiProviderInput {
  id?: string
  presetId: string
  label: string
  baseUrl: string
  model: string
  visionModel?: string
  /** 只在保存瞬间经 IPC 传入，主进程加密后丢弃 */
  apiKey?: string
}

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiChatRequest {
  providerId?: string
  model?: string
  messages: AiChatMessage[]
  /** works 目录下的相对文件名 */
  imagePaths?: string[]
  temperature?: number
  maxTokens?: number
  /** 单次请求超时（毫秒），缺省走网关默认 60 秒；教练卡片用 20 秒 */
  timeoutMs?: number
  /** 失败重试次数，缺省 1 次；教练卡片固定 0 次，避免重复计费 */
  maxRetries?: number
}

export interface AiChatResult {
  ok: boolean
  text?: string
  model?: string
  /** 结束原因，length 表示输出被截断（例如思考过程耗尽了 token） */
  finishReason?: string
  usage?: { inputTokens?: number; outputTokens?: number; totalTokens?: number }
  error?: string
}

/** 一次模型调用的 Token 消耗记录 */
export interface TokenUsageRecord {
  id: string
  /** ISO 时间戳 */
  at: string
  providerId: string
  model: string
  inputTokens: number
  outputTokens: number
  totalTokens: number
}

export type AssistantDigestScope = 'daily' | 'weekly'

export interface AssistantReminderEvent {
  kind: 'reminder' | 'task'
  id: string
  title: string
  message: string
  at: string
  /** 去重键，渲染层用于写入 settings.assistant.reminderFires */
  key: string
}

/**
 * 孩子端全局小芽伙伴（Global Sprout）的界面与语音偏好。
 * 保存在桌面 SQLite，并随 `meta.settings.sprout` 下发到手机 / 平板：
 * 静音、免打扰与角色开关属于家长设置，必须多端一致；手机端只覆盖尺寸与位置。
 */
export interface SproutSettings {
  /** 总开关；关掉后孩子端不再渲染小芽 */
  enabled: boolean
  /** 尺寸档位：64 / 96 / 128 px */
  size: 's' | 'm' | 'l'
  /** 贴哪一边 */
  edge: 'left' | 'right'
  /** 竖直位置，0–1 的屏高比例 */
  offsetY: number
  /** 静音：不播报、不出音效，只留气泡文字 */
  muted: boolean
  /** 是否允许语音对话（麦克风）；手机端默认关闭 */
  voiceEnabled: boolean
  /** 播报音量 0–1 */
  voiceVolume: number
  /**
   * 角色声音开关：小芽、宠物、植物各管一类。
   * 关掉后该类角色只出气泡不出声，另一类不受影响。
   */
  voiceRoles: { sprout: boolean; pet: boolean; plant: boolean }
  /** 每天主动说话上限（被动回应不计） */
  dailyBubbles: number
  /** 主动引导：进页面介绍、剩余项提醒 */
  guideEnabled: boolean
  /** 免打扰开始 HH:mm */
  sleepFrom: string
  /** 免打扰结束 HH:mm */
  sleepTo: string
  /** 皮肤：默认绘本 / 方块大陆像素 / 养成园 */
  skin: 'default' | 'block-world' | 'pet-garden'
  /** 轻量模式：只保留淡入淡出，不做动作 */
  reduceMotion: boolean
}

/** 小芽语音回合要执行的动作；结构与 ai/business.ts 的 VoiceAction 一致，可直接透传 */
export type SproutAction =
  | { type: 'checkin'; activity: string }
  | { type: 'query'; kind: 'today' | 'medals' | 'rewards' | 'timers' }
  | { type: 'redeem'; reward: string }
  | { type: 'timer'; minutes: number; title?: string }
  | { type: 'recite'; title: string }

/** 小芽语音状态：主进程回、渲染层播 */
export interface SproutStatusResult {
  /** 云端语音是否可用（未登录 / 服务端未配腾讯云时为 false） */
  cloudReady: boolean
  /** 是否有可用模型；只影响闲聊，不影响查询与办事 */
  modelReady: boolean
  /** 今天已用轮次与上限 */
  turnsToday: number
  turnsPerDay: number
  /** 冷却剩余毫秒；0 表示可以聊 */
  cooldownMs: number
}

/** 一段录音的识别 + 意图结果；业务动作由渲染层执行 */
export interface SproutListenResult {
  ok: boolean
  transcript?: string
  kind?: 'answer' | 'action' | 'blocked' | 'error'
  /** 直接要念的话（answer / blocked / 本地直答） */
  say?: string
  /** 交给渲染层执行的动作（kind=action 时有值） */
  action?: SproutAction
  emotion?: 'happy' | 'calm' | 'thinking'
  /** 失败原因：TooShort / NoSpeech / AsrFailed / NotConfigured / Limited / NoModel / TerminalBusy */
  code?: string
  /** 分段耗时（毫秒），只用于埋点，缺字段就当没测 */
  timings?: { asr?: number; intent?: number; total?: number }
}

/** 只做语音转写的结果：学习录入用，不判意图、不占小芽轮次 */
export interface SproutTranscribeResult {
  ok: boolean
  transcript?: string
  /** 失败原因：TooShort / NoSpeech / AsrFailed / NotConfigured / TerminalBusy */
  code?: string
  /** 转写耗时（毫秒），只用于埋点 */
  ms?: number
}

/** 文本一轮对话结果：手机端 AI 伙伴首页经中转打到电脑端同一套提示词与动作裁决 */
export interface SproutChatResult {
  ok: boolean
  /** 直接回复孩子的文字 */
  reply: string
  /** 交给手机端落地的动作（checkin / query / redeem / timer / recite）；redeem 由手机端挂起待确认 */
  action?: SproutAction
  kind?: 'answer' | 'action' | 'blocked' | 'error'
  emotion?: 'happy' | 'calm' | 'thinking'
  code?: string
  error?: string
}

/** 合成结果：一段 16k 单声道 WAV */export interface SproutSpeakResult {
  ok: boolean
  wavBase64?: string
  /** 失败原因：Empty / NotConfigured / SynthFailed / TerminalBusy */
  code?: string
  /** 走的是云端音色还是本地兜底 */
  source?: 'cloud' | 'local'
  /** 合成耗时（毫秒），只用于埋点 */
  ttsMs?: number
}

/** 家长模式的安全策略 */
export interface ParentSettings {
  /** 家长端无操作多少分钟后自动退出回到孩子端；0 表示关闭 */
  idleMinutes: number
}

export interface Settings {
  parentPin: string
  /** 是否由用户显式设置过 PIN；区分默认 1234 与用户自设 1234 */
  pinConfigured?: boolean
  autoLaunch: boolean
  /** 家长模式空闲自动退出 */
  parent: ParentSettings
  checkin: CheckinSettings
  display: DisplaySettings
  /** 到点把打卡情况投屏到电视 */
  tvCast: TvCastSettings
  /** 已安装的电视端连接信息 */
  tvClient: TvClientSettings
  mi: MiSettings
  timer: TimerSettings
  redeem: RedeemSettings
  /** 史诗打卡：拼音显示与朗读语速 */
  epic: EpicSettings
  /** 主动智能：提醒、总结与任务 */
  assistant: AssistantSettings
  /** LLM 网关偏好（API Key 不在这里） */
  ai: AiSettings
  /** 智能硬件家庭桥、设备与 AI 限额 */
  hardware: HardwareSettings
  /** 习惯提醒（家庭公约与修复闭环），缺失时按默认值处理 */
  habit?: HabitSettings
  /** 孩子端全局小芽伙伴，缺失时按默认值处理 */
  sprout?: SproutSettings
  /** 语音合成：统一 provider 链、试听与离线语音包；缺失时按默认值处理 */
  voice?: {
    tts?: VoiceTtsSettings
  }
  /** 星能产出规则；缺失或非法时按默认值处理 */
  starEnergy?: StarEnergyRules
}

export interface AppData {
  schemaVersion: number
  children: Child[]
  activities: Activity[]
  /** 目标类条目：长周期、有终点，不参与每周目标统计 */
  goals: Goal[]
  checkins: Checkin[]
  /** 作品与打卡过程录屏 */
  recordings?: Recording[]
  /** 零花钱收支账目 */
  ledger: LedgerEntry[]
  /** 零花钱自动发放规则 */
  ledgerAllowances?: LedgerAllowance[]
  /** 多钱包：每个孩子一个默认钱包 + 最多 9 个自建钱包 */
  wallets?: Wallet[]
  /** 钱包转账：一期仅家长端写、本地不同步 */
  transfers?: Transfer[]
  rules: BadgeRule[]
  awards: BadgeAward[]
  rewards: Reward[]
  redemptions: Redemption[]
  /** 通用倒计时 */
  timers: Timer[]
  /** 孩子端快捷场景 */
  timerPresets: TimerPreset[]
  medalAdjustments: MedalAdjustment[]
  /** 外出 / 生病等计划性缺勤：这几天不算漏打，连续天数照旧 */
  dayExemptions?: DayExemption[]
  /** 多级勋章重新开始的轮次记录 */
  badgeRounds?: BadgeRound[]
  /** 史诗开营记录：每个孩子每首史诗一条 */
  epicEnrollments?: EpicEnrollment[]
  /** 史诗关卡通关记录，同时承载作品证据 */
  epicStageRecords?: EpicStageRecord[]
  /** 每一次脱稿背诵的评测留痕（含没过的尝试，手机端成绩回流也写这里） */
  reciteAttempts?: ReciteAttempt[]
  /** 智能硬件事件，只保留最近 200 条 */
  hardwareEvents?: HardwareEvent[]
  /** 教程步骤、协助与提示次数草稿 */
  hardwareDrafts?: HardwareDraft[]
  /** 主进程维护的每日硬件 AI 调用计数 */
  hardwareAiUsage?: HardwareAiUsage
  /** 硬件 AI 审计，不含提示词与图片 */
  hardwareAiAudit?: HardwareAiAudit[]
  /** 孩子长期记忆 */
  memories: MemoryItem[]
  /** 家庭任务与智能任务 */
  assistantTasks: AssistantTask[]
  /** 任务执行记录 */
  taskRuns: TaskRun[]
  /** AI 洞察、总结与建议 */
  insights: Insight[]
  /** 成长档案：自定义指标 */
  growthMetrics?: GrowthMetric[]
  /** 成长档案：身体数据 */
  growthMeasurements?: GrowthMeasurement[]
  /** 成长档案：手工成长瞬间 */
  growthMoments?: GrowthMoment[]
  /** 作业与学习：作业记录 */
  studyHomework?: StudyHomework[]
  /** 作业与学习：成绩记录 */
  studyScores?: StudyScore[]
  /** 作业与学习：知识点记忆卡片 */
  studyKnowledge?: StudyKnowledgeCard[]
  /** 养成物：孩子领养的宠物与植物 */
  pets?: Pet[]
  /** 习惯提醒：家庭公约条目 */
  habitRules?: HabitRule[]
  /** 习惯提醒：提醒与文明瞬间记录，永远一人一行 */
  habitObservations?: HabitObservation[]
  /** 主题碎片：每个孩子一条，记录碎片、矿能与已装备主题 */
  fragmentStates?: FragmentState[]
  /** 星能：孩子级余额与当日计数（按孩子隔离） */
  starEnergyStates?: StarEnergyState[]
  /** 星能流水：产出 / 消耗 / 退款，append-only，用于幂等与对账 */
  starEnergyLogs?: StarEnergyLog[]
  /** 孩子端 AI 伙伴聊天历史：按孩子隔离，每端各保留最近 60 条，不上云、不与家长对话混写 */
  buddyChatMessagesByChild?: Record<string, AssistantChatMessage[]>
  /** 养成纪念册：进化里程碑与探险明信片 */
  petMemories?: PetMemory[]
  /** 图鉴解锁进度（按孩子 × 物种） */
  petDex?: PetDexEntry[]
  /** 声音图鉴：已听过的台词（按孩子一行，只存 role|hash 弱标识） */
  voiceHeard?: VoiceHeardRow[]
  /** 探险明信片里程状态（按孩子） */
  petAdventures?: PetAdventureState[]
  /** 主题章节奖励领取记录（按孩子 × 主题 × 章节幂等） */
  chapterClaims?: ChapterClaim[]
  settings: Settings
  activeChildId: string | null
}

/** 声音图鉴的收集进度：一个孩子一行，`keys` 是 `role|textHash` */
export interface VoiceHeardRow {
  childId: string
  keys: string[]
}

export interface RendererErrorReport {
  source: 'error' | 'unhandledrejection' | 'bootstrap'
  message: string
  stack?: string
}

/** 手机端待同步到电脑的操作类型（清单定义见 ./sync/opKinds，唯一事实来源） */
export type { MobileOpKind }

export interface MobileOp {
  id: string
  kind: MobileOpKind
  /** 记录本身（create）或 { id }（delete） */
  payload: unknown
}

export interface MobileOpResult {
  id: string
  ok: boolean
  error?: string
  /** 电脑端已存在同 id 记录 */
  duplicate?: boolean
  /** 业务规则拒绝（如勋章不足、库存已空），重试也不会成功，手机端应丢弃该操作 */
  fatal?: boolean
}

export interface MobileOpsRequest {
  requestId: string
  ops: MobileOp[]
}

/** 需要按需下载的附加资源：手机安装包、adb、go2rtc、ffmpeg 与古诗词素材包 */
export type ArtifactKind = 'adb' | 'mobile-apk' | 'go2rtc' | 'ffmpeg' | 'poetry'

export type ArtifactPhase = 'resolving' | 'downloading' | 'extracting' | 'verifying' | 'done'

export type ArtifactSource = 'gitee' | 'google' | 'cache' | 'local'

export interface ArtifactProgress {
  kind: ArtifactKind
  phase: ArtifactPhase
  received: number
  /** 未知总大小时为 null */
  total: number | null
  source: ArtifactSource
  message?: string
}

export interface ArtifactStatus {
  adb: { ready: boolean; path?: string }
  mobileApk: { ready: boolean; path?: string; versionName?: string }
  go2rtc: { ready: boolean; path?: string }
  poetry: { ready: boolean; path?: string }
  ffmpeg: { ready: boolean; path?: string }
  releaseUrl: string
}

export interface ArtifactEnsureResult {
  ok: boolean
  path?: string
  source?: ArtifactSource
  versionName?: string
  error?: string
}

export type AppUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'installing'
  | 'error'

/** 桌面应用更新状态；安装包路径只保留在主进程。 */
export interface AppUpdateState {
  status: AppUpdateStatus
  supported: boolean
  currentVersion: string
  latestVersion?: string
  notes?: string
  downloadedBytes: number
  totalBytes: number | null
  source: 'gitee'
  releaseUrl: string
  lastCheckedAt?: number
  error?: string
}

/** 自动备份配置：只保存在本机（backup-config.json），不随家庭数据同步 */
export interface BackupConfig {
  /** 是否启用每日自动备份 */
  enabled: boolean
  /** 备份目标目录的绝对路径，空字符串表示还没选择 */
  dir: string
  /** 每天自动备份的时间 HH:mm */
  time: string
  /** 是否连同作品照片、孩子照片与录屏一起备份 */
  includeMedia: boolean
  /** 保留最近多少份备份 */
  keep: number
}

export type BackupPhase =
  | 'idle'
  | 'database'
  | 'media'
  | 'cleanup'
  | 'restore'
  | 'done'
  | 'failed'

/** 最近一次备份结果，写入 backup-status.json，重启后仍可展示 */
export interface BackupStatus {
  /** 最近一次备份（自动或手动）完成时间，ISO 字符串 */
  lastAt: string | null
  /** 最近一次成功的自动备份时间，用于判断当天是否已跑过 */
  lastAutoAt: string | null
  lastMode: 'auto' | 'manual' | null
  lastResult: 'ok' | 'fail' | null
  /** 成功摘要或失败原因 */
  lastMessage: string
  /** 最近一次备份目录的绝对路径 */
  lastPath: string
  /** 最近一次备份的字节总量 */
  lastBytes: number
}

export interface BackupState {
  config: BackupConfig
  status: BackupStatus
  /** 是否有备份任务正在执行 */
  running: boolean
  phase: BackupPhase
  /** 正在执行时的阶段性说明 */
  message: string
}

/** 备份目录里的一份历史备份（读 manifest.json 得到，供设置页展示最近几天的情况） */
export interface BackupHistoryEntry {
  /** 目录名，形如 GrowBuddy-Backup-20261130-210509 */
  name: string
  /** 备份目录的绝对路径 */
  path: string
  /** 备份创建时间，ISO 字符串 */
  createdAt: string
  mode: 'auto' | 'manual'
  /** 这份备份的字节总量 */
  bytes: number
  /** 文件数 */
  files: number
  /** 是否包含照片与录屏 */
  includeMedia: boolean
}

export interface BackupRunResult {
  ok: boolean
  /** 本次备份目录；失败时为空 */
  path?: string
  message: string
}

/** 从某份备份恢复的结果 */
export interface BackupRestoreResult {
  ok: boolean
  message: string
  /** 恢复前留存的当前数据快照目录，后悔时可以再恢复回来 */
  safetyPath?: string
  /** 一并恢复的媒体目录名 */
  media?: string[]
  /** 已经停过库，调用方会重启应用 */
  closedDatabase?: boolean
}

/** 图形加速的三档偏好：auto 自动判定、on 强制显卡、off 强制软件 */
export type GpuAccelerationMode = 'auto' | 'on' | 'off'

export interface GpuPreferenceState {
  mode: GpuAccelerationMode
  /** 本次进程实际生效的渲染方式 */
  effective: 'on' | 'off'
  /** 给人看的一句话说明 */
  reason: string
}

/** 钱包写操作统一返回；失败带稳定错误码，便于 UI 显示与测试断言 */
export type WalletOpResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; error: string }

export interface BabyAPI {
  reportError?: (report: RendererErrorReport) => void
  /** 渲染层上报关键操作日志（清空数据、删除孩子等），写入当天日志文件 */
  logEvent?: (level: 'info' | 'warn' | 'error', message: string) => void
  /** 启动耗时埋点：把渲染层的时刻交给主进程换算成 [perf] 日志 */
  perfMark?: (name: string, at: number) => void
  loadData: () => Promise<AppData | null>
  saveData: (data: AppData) => Promise<boolean>
  /** v1.22 事务日志：只读查询/统计/校验与导出/清空（导出/清空需家长 PIN） */
  txlogStats?: () => Promise<TxLogStats | null>
  txlogQuery?: (filter: TxLogQueryFilter) => Promise<TxLogQueryResult>
  txlogCount?: (filter: TxLogQueryFilter) => Promise<number>
  txlogGetByDate?: (date: string) => Promise<unknown[]>
  txlogVerify?: () => Promise<TxLogVerifyResult | null>
  txlogExport?: (input: {
    format: TxLogExportFormat
    filter: TxLogQueryFilter
    pin: string
  }) => Promise<TxLogExportResult>
  txlogClear?: (input: { pin: string }) => Promise<TxLogClearResult>
  txlogSetRetention?: (days: TxLogRetentionDays) => Promise<TxLogRetentionDays | null>
  txlogPinStatus?: (action: 'enter' | 'export' | 'clear') => Promise<TxLogPinStatus>
  txlogVerifyParentPin?: (pin: string) => Promise<{
    ok: boolean
    error?: string
    lockedUntil?: number | null
  }>
  /** v1.23 多钱包：写操作仅家长会话可用，孩子端只读 */
  walletCreate?: (input: {
    childId: string
    name: string
    emoji?: string
    color?: string
    id?: string
  }) => Promise<WalletOpResult<Wallet>>
  walletUpdate?: (input: {
    walletId: string
    name?: string
    emoji?: string
    color?: string
    sort?: number
  }) => Promise<WalletOpResult<Wallet>>
  walletArchive?: (input: { walletId: string }) => Promise<WalletOpResult<Wallet>>
  walletRestore?: (input: { walletId: string }) => Promise<WalletOpResult<Wallet>>
  walletTransfer?: (input: {
    id?: string
    fromWalletId: string
    toWalletId: string
    amount: number
    note?: string
    date?: string
    at?: string
  }) => Promise<WalletOpResult<{ transfer: Transfer; duplicate: boolean }>>
  walletVoidTransfer?: (input: { transferId: string }) => Promise<WalletOpResult<Transfer>>
  setAutoLaunch: (enabled: boolean) => Promise<boolean>
  getAutoLaunch: () => Promise<boolean>
  /** 图形加速偏好：下次启动生效 */
  getGpuPreference?: () => Promise<GpuPreferenceState>
  setGpuPreference?: (mode: GpuAccelerationMode) => Promise<GpuPreferenceState>
  saveWorkImage: (dataUrl: string) => Promise<{ path: string; size: number; mime: string } | null>
  deleteWorkImage: (relativePath: string) => Promise<boolean>
  clearWorkImages: () => Promise<boolean>
  /** 习惯提醒定位照：保存到 habit-photos 目录，返回文件名 */
  saveHabitPhoto?: (dataUrl: string) => Promise<{ path: string; size: number } | null>
  deleteHabitPhoto?: (name: string) => Promise<boolean>
  /** 按保留期清理定位照；keep 为仍被记录引用的文件名，drop 为已过保留期该删的（含手机上传到 works 的） */
  pruneHabitPhotos?: (days: number, keep: string[], drop?: string[]) => Promise<number>
  /** 把渲染层算好的史诗摘要推给主进程，投屏看板据此展示史诗进度 */
  pushTvEpicSummary?: (summary: Record<string, import('./tv').TvEpicCard[]>) => void
  /** 上报当前进行中的史诗闯关（null 表示已退出），主进程据此自动开关投屏 */
  pushTvEpicActive?: (active: import('./tv').TvActiveEpic | null) => void
  /** 保存孩子照片，返回 child-photos 目录下的文件名 */
  saveChildPhoto?: (dataUrl: string) => Promise<{ path: string; size: number } | null>
  recorderListSources: () => Promise<CaptureSource[]>
  recorderSelectSource: (id: string) => Promise<boolean>
  saveRecording: (input: SaveRecordingInput) => Promise<SavedRecording | null>
  deleteRecording: (path: string, thumb?: string) => Promise<boolean>
  clearRecordings: () => Promise<boolean>
  isPackaged: () => Promise<boolean>
  isHiddenLaunch: () => Promise<boolean>
  /** 查询整机键鼠空闲状态：active 表示全局仍有操作；idle/locked 表示无全局输入；unknown 为平台不可判定 */
  getSystemIdleState?: (thresholdSeconds: number) => Promise<{
    state: 'active' | 'idle' | 'locked' | 'unknown'
    idleSeconds: number
  }>
  onAutoLaunchChanged: (callback: (enabled: boolean) => void) => () => void
  onOpenBoard: (callback: () => void) => () => void
  enterDisplayMode: (source?: DisplayEntrySource) => Promise<void>
  exitDisplayMode: () => Promise<void>
  quit: () => void
  miGetState: () => Promise<MiState>
  miLogin: () => Promise<{ ok: boolean; error?: string }>
  miLogout: () => Promise<void>
  miListDevices: () => Promise<MiDevice[]>
  miListAllDevices: () => Promise<MiDevice[]>
  miListHomes?: () => Promise<MiHome[]>
  miListScenes: () => Promise<MiScene[]>
  miRunScene: (sceneId: string) => Promise<{ ok: boolean; error?: string }>
  miTestSpeak: () => Promise<{ ok: boolean; error?: string }>
  miAnnounce: (input: MiAnnounceInput) => void
  onMiStateChanged: (callback: (state: MiState) => void) => () => void
  /** 小爱播报没送达时的本地提醒（未登录、没选音箱、超时或失败都会推送） */
  onMiReminderFallback?: (
    callback: (event: { message: string; reason?: string; at: string }) => void
  ) => () => void
  tvCastGetState: () => Promise<TvCastState>
  tvCastScan: () => Promise<TvCastDevice[]>
  tvCastStart: (device?: TvCastDevice) => Promise<{ ok: boolean; error?: string }>
  tvCastStop: () => Promise<void>
  tvCastTest: (device?: TvCastDevice) => Promise<{ ok: boolean; error?: string }>
  /** 生成电视上会看到的画面预览（PNG data URL） */
  tvCastPreview: () => Promise<{ ok: boolean; image?: string; error?: string }>
  tvCastFirewallStatus: () => Promise<TvCastFirewallStatus>
  tvCastAuthorizeFirewall: () => Promise<{ ok: boolean; canceled?: boolean; error?: string }>
  onTvCastState: (callback: (state: TvCastState) => void) => () => void
  tvSetupScan: () => Promise<TvSetupCandidate[]>
  tvSetupStart: (
    input: TvSetupStartInput
  ) => Promise<{ ok: boolean; error?: string; state: TvSetupState }>
  tvSetupCancel: () => Promise<void>
  tvSetupGetState: () => Promise<TvSetupState>
  tvSetupApkInfo: () => Promise<{
    available: boolean
    versionName?: string
    path?: string
    error?: string
  }>
  tvSetupDiagnose: (input?: {
    host?: string
    port?: number
  }) => Promise<{ items: { label: string; ok: boolean; detail: string }[] }>
  onTvSetupState: (callback: (state: TvSetupState) => void) => () => void
  onTvSetupCandidates: (callback: (list: TvSetupCandidate[]) => void) => () => void
  /** 各端（电视、投屏、手机）回传的异常记录，最新的在前 */
  clientLogs?: () => Promise<StoredClientLog[]>
  /** 打开日志目录，便于家长或开发者查看原始文件 */
  openLogsFolder?: () => Promise<{ ok: boolean; error?: string }>
  /** 导出脱敏诊断包（只含技术元数据与日志摘要，不含业务数据） */
  exportDiagnostics?: () => Promise<{
    ok: boolean
    path?: string
    bytes?: number
    error?: string
    cancelled?: boolean
  }>
  onClientLogsChanged?: (callback: (list: StoredClientLog[]) => void) => () => void
  onTvEpicConfirm: (callback: (request: TvEpicConfirmRequest) => void) => () => void
  replyTvEpicConfirm: (requestId: string, result: TvEpicConfirmResult) => void
  /** 手机 / 平板云同步（仅桌面端提供） */
  cloudSyncGetState?: () => Promise<CloudSyncState>
  cloudSyncRegister?: (input: {
    serverUrl: string
    email: string
    password: string
    familyName: string
    inviteCode?: string
  }) => Promise<CloudAuthResult>
  cloudSyncLogin?: (input: {
    serverUrl: string
    email: string
    password: string
    takeover?: boolean
  }) => Promise<CloudAuthResult>
  cloudSyncLogout?: () => Promise<{ ok: boolean }>
  cloudSyncNewPairCode?: () => Promise<{
    ok: boolean
    code?: string
    expiresAt?: string
    error?: string
  }>
  cloudSyncRefreshDevices?: () => Promise<{ ok: boolean; devices: CloudSyncDevice[] }>
  cloudSyncRevokeDevice?: (deviceId: string) => Promise<{ ok: boolean; error?: string }>
  cloudSyncSetLanEnabled?: (enabled: boolean) => Promise<{ ok: boolean }>
  cloudSyncAuthorizeFirewall?: () => Promise<{
    ok: boolean
    canceled?: boolean
    error?: string
  }>
  cloudSyncSyncNow?: () => Promise<{ ok: boolean }>
  /** 古诗脱稿背诵自动测评：服务端是否已配好密钥 */
  speechStatus?: () => Promise<SpeechStatus>
  /** 把 16k WAV 录音交给服务端调用腾讯云 SOE 评测 */
  speechEvaluate?: (input: SpeechEvaluateInput) => Promise<SpeechEvaluateResult>
  /** 家长重听：孩子已经存档的背诵录音 */
  speechRecordings?: (query?: { limit?: number; poemId?: string; childId?: string }) => Promise<{
    ok: boolean
    archive: boolean
    items: ReciteRecording[]
    error?: string
  }>
  /** 取一条录音的音频（data URL，可直接给 <audio src>） */
  speechRecordingAudio?: (
    id: string
  ) => Promise<{ ok: boolean; dataUrl?: string; error?: string }>
  onCloudSyncState?: (callback: (state: CloudSyncState) => void) => () => void
  onCloudSyncOps?: (callback: (request: MobileOpsRequest) => void) => () => void
  replyCloudSyncOps?: (requestId: string, results: MobileOpResult[]) => void
  /** 手机 / 平板 adb 网络安装调试（仅桌面端提供） */
  androidListDevices?: () => Promise<{
    adb: boolean
    devices: {
      serial: string
      host: string | null
      state: string
      model: string
      manufacturer: string
      androidVersion: string
      isUsb: boolean
      usbSerial: string | null
      wirelessSerial: string | null
      installedVersion: string | null
      hasApp: boolean
    }[]
  }>
  androidConnectWireless?: (serial: string) => Promise<{
    ok: boolean
    serial?: string
    error?: string
  }>
  /** 按「手机IP:端口」直连无线调试 */
  androidConnectAddress?: (address: string) => Promise<{
    ok: boolean
    serial?: string
    error?: string
  }>
  /** 用配对弹窗里的「IP:端口 + 6 位码」配对一台新手机 */
  androidPairAddress?: (
    address: string,
    code: string
  ) => Promise<{
    ok: boolean
    serial?: string
    error?: string
  }>
  androidInstallApk?: (serial: string) => Promise<{
    ok: boolean
    installedVersion?: string
    error?: string
    hint?: string
  }>
  /** 桌面应用更新：状态与安装任务均由主进程统一管理 */
  appUpdateGetState?: () => Promise<AppUpdateState>
  appUpdateCheck?: () => Promise<AppUpdateState>
  appUpdateDownload?: () => Promise<AppUpdateState>
  appUpdateInstall?: () => Promise<AppUpdateState>
  appUpdateOpenInstaller?: () => Promise<AppUpdateState>
  appUpdateOpenReleasePage?: () => Promise<void>
  onAppUpdateState?: (callback: (state: AppUpdateState) => void) => () => void
  /** 按需下载的附加资源：adb 与手机安装包（仅桌面端提供） */
  artifactsStatus?: () => Promise<ArtifactStatus>
  artifactsEnsureAdb?: () => Promise<ArtifactEnsureResult>
  artifactsEnsureMobileApk?: () => Promise<ArtifactEnsureResult>
  artifactsEnsurePoetry?: () => Promise<ArtifactEnsureResult>
  artifactsOpenReleasePage?: () => Promise<void>
  onArtifactsProgress?: (callback: (progress: ArtifactProgress) => void) => () => void
  onTimer: (callback: (event: TimerEvent) => void) => () => void
  aiListProviders: () => Promise<AiProviderPublic[]>
  aiSaveProvider: (input: AiProviderInput) => Promise<{ ok: boolean; error?: string; id?: string }>
  aiDeleteProvider: (id: string) => Promise<boolean>
  aiTestProvider: (id: string) => Promise<{ ok: boolean; error?: string; latencyMs?: number }>
  aiChat: (input: AiChatRequest) => Promise<AiChatResult>
  /** 硬件 AI 由主进程调用并做白名单校验；设备端不接触 Key */
  hardwareAi?: (input: {
    mode: NonNullable<HardwareTutorial['ai']>['mode']
    input: string
    imagePath?: string
  }) => Promise<HardwareAiResult>
  hardwareBridgeGetState?: () => Promise<HardwareBridgeState>
  hardwareBridgeSetEnabled?: (enabled: boolean) => Promise<HardwareBridgeState>
  hardwareBridgePair?: () => Promise<HardwareBridgeState>
  hardwareBridgeCancelPair?: () => Promise<HardwareBridgeState>
  hardwareBridgeSetDeviceEnabled?: (id: string, enabled: boolean) => Promise<HardwareBridgeState>
  hardwareBridgeDeleteDevice?: (id: string) => Promise<HardwareBridgeState>
  hardwareBridgeDevices?: () => Promise<HardwareDevicePublic[]>
  /** 小芽对话记录：家长端查看与清空（只存文本） */
  voiceTurns?: (limit?: number) => Promise<VoiceTurnsResult>
  /** 语音桥 + 合成链状态（家长端语音页显示引擎与语音包） */
  voiceBridgeState?: () => Promise<VoiceBridgeRuntimeState>
  clearVoiceTurns?: () => Promise<VoiceTurnClearResult>
  setVoiceLog?: (enabled: boolean) => Promise<{ enabled: boolean }>
  /** 声纹认人：状态、开关、给孩子录声音、清除档案 */
  voiceprintState?: () => Promise<VoiceprintState>
  setVoiceprintEnabled?: (enabled: boolean) => Promise<{ enabled: boolean }>
  /** 调认人阈值：越高越严，0.45–0.9 */
  setVoiceprintThreshold?: (threshold: number) => Promise<{ threshold: number; uncertainFloor: number }>
  startVoiceprintRegister?: (childId: string) => Promise<{
    ok: boolean
    error?: string
    registration?: VoiceprintRegistration | null
  }>
  cancelVoiceprintRegister?: () => Promise<{ ok: boolean }>
  clearVoiceprint?: (childId: string) => Promise<{ ok: boolean; profiles: VoiceprintState['profiles'] }>
  /** 家长确认后的固定高层动作；主进程映射到白名单设备路径 */
  hardwareDeviceAction?: (input: HardwareDeviceActionInput) => Promise<HardwareActionResult>
  onHardwareEvent?: (callback: (event: HardwareEvent) => void) => () => void
  onHardwareBridgeState?: (callback: (state: HardwareBridgeState) => void) => () => void
  /** 查询指定时间之后的 Token 用量记录 */
  aiTokenUsage?: (since?: string) => Promise<TokenUsageRecord[]>
  assistantNotify: (input: { title: string; body: string }) => void
  onAssistantReminder: (callback: (event: AssistantReminderEvent) => void) => () => void
  onAssistantDigest: (
    callback: (event: { scope: AssistantDigestScope; date: string }) => void
  ) => () => void
  onAssistantOpen: (callback: (payload: { section: 'assistant' }) => void) => () => void
  onAssistantSchool: (callback: (event: { date: string }) => void) => () => void
  /** 主进程评估时点（07:30 / 17:30）：渲染层负责规则、模型、校验与落库 */
  onCoachEvaluate?: (
    callback: (event: { date: string; slot: string; notify: boolean }) => void
  ) => () => void
  /** 通知点击：打开家长中心今日动态并定位卡片 */
  onCoachOpen?: (callback: (event: { insightId: string }) => void) => () => void
  /** 请求发送教练通知；主进程校验每日上限、安静时段与开关 */
  coachNotify?: (input: CoachNotifyRequest) => Promise<CoachNotifyResult>
  /** 教练结构化日志：只写本地日志，不上传，字段白名单由主进程处理 */
  coachLog?: (event: string, data?: Record<string, string | number | boolean>) => void
  /** 导出最近 7 天的 main-*.log 到用户选择的位置（灰度期每周复盘用） */
  coachExportLogs?: () => Promise<{ ok: boolean; path?: string; error?: string }>
  cameraListDevices: () => Promise<RtspPublic[]>
  cameraListMiDevices: () => Promise<MiCameraListResult>
  cameraSaveDevice: (input: RtspSaveInput) => Promise<RtspPublic>
  cameraDeleteDevice: (id: string) => Promise<boolean>
  cameraCapture: (deviceId: string) => Promise<CameraCaptureResult>
  cameraHasFfmpeg: () => Promise<boolean>
  cameraFirewallStatus: () => Promise<CameraFirewallStatus>
  cameraAuthorizeFirewall: () => Promise<CameraFirewallAuthorizeResult>
  weatherFetch: (city: string) => Promise<WeatherResult>
  /**
   * 书桌终端语音试听：用当前音色合成一句 WAV，只在电脑上播放，不写设备队列。
   * 仅桌面端提供。
   */
  voicePreview?: (text: string) => Promise<VoicePreviewResult>
  /**
   * 孩子端小芽：一段录音交给主进程识别与判意图。
   * 业务动作不在这里执行，渲染层拿到 action 后按界面同一份规则办。
   * 仅桌面端提供；手机端走服务端中转。
   */
  sproutListen?: (input: {
    wavBase64: string
    childId?: string | null
  }) => Promise<SproutListenResult>
  /** 孩子端小芽：把一句话合成成 WAV（复用云端音色与缓存，失败回落本地） */
  sproutSpeak?: (input: { text: string; childId?: string | null }) => Promise<SproutSpeakResult>
  /** 学习录入的语音转写：只识别不判意图，也不计入小芽每日轮次 */
  sproutTranscribe?: (input: { wavBase64: string }) => Promise<SproutTranscribeResult>
  /** 孩子端小芽：云端是否可用、今天还能聊几轮 */
  sproutStatus?: () => Promise<SproutStatusResult>
  /** 本机数据自动备份（仅桌面端提供） */
  backupGetState?: () => Promise<BackupState>
  /** 备份目录里已有的历史备份，按时间倒序（最多 keep 份） */
  backupHistory?: () => Promise<BackupHistoryEntry[]>
  backupUpdateConfig?: (patch: Partial<BackupConfig>) => Promise<BackupState>
  /** 弹目录选择框；取消返回 null */
  backupPickDir?: () => Promise<string | null>
  backupRun?: () => Promise<BackupRunResult>
  /** 从指定备份目录恢复；成功后应用会重启 */
  backupRestore?: (path: string) => Promise<BackupRestoreResult>
  /** 在资源管理器里打开备份目录 */
  backupOpenFolder?: (path?: string) => Promise<boolean>
  onBackupState?: (callback: (state: BackupState) => void) => () => void
}

/** 米家账号下自动发现的摄像头 */
export interface MiCameraDevice {
  /** mi:<did>，与手动 RTSP 配置共用同一套抓帧接口 */
  id: string
  label: string
  model: string
  /** 局域网地址，用于拼出 RTSP 地址 */
  ip: string
  online: boolean
  /** 摄像头是否与电脑处于同一 IPv4 网段，跨网段无法本地直连 */
  sameNetwork?: boolean
  /** 默认 RTSP 地址，可在配置中覆盖 */
  url: string
  username?: string
  passwordSet: boolean
}

export interface MiCameraListResult {
  ok: boolean
  devices: MiCameraDevice[]
  /** 本地 go2rtc 是否可用；缺失时米家摄像头无法直连（首次使用时按需下载） */
  go2rtc?: boolean
  error?: string
}

export interface CameraCaptureResult {
  ok: boolean
  path?: string
  /** 抓帧预览（data URL），仅用于界面确认画面 */
  preview?: string
  error?: string
  hasFfmpeg?: boolean
}

/** 摄像头本机取流的防火墙授权状态 */
export type CameraFirewallStatus = 'granted' | 'missing' | 'unsupported'

export interface CameraFirewallAuthorizeResult {
  ok: boolean
  /** 用户在 UAC 弹窗里点了「否」 */
  canceled?: boolean
  error?: string
}

export interface RtspPublic {
  id?: string
  label: string
  url: string
  username?: string
  passwordSet: boolean
  enabled: boolean
}

export interface RtspSaveInput {
  id?: string
  label: string
  url: string
  username?: string
  password?: string
  enabled?: boolean
}

export interface WeatherResult {
  ok: boolean
  error?: string
  city?: string
  tempC?: number
  condition?: string
  /** 中文短句（≤8 字），与书桌终端 /state 下发的文案同源 */
  text?: string
  iconUrl?: string
  windKph?: number
  humidity?: number
  forecastC?: number[]
}

/** 语音试听结果：成功时带一段可直接播放的 WAV data URL */
export type VoicePreviewResult =
  | {
      ok: true
      dataUrl: string
      seconds: number
      voice?: string
      /** 这次实际用的合成引擎，家长端据此解释声音来源 */
      provider?: 'cloud' | 'sherpa' | 'system-sapi'
      /** 离线语音包 id（用云端 / 系统语音时不返回） */
      model?: string
    }
  | { ok: false; error: string }

/** 语音桥运行状态 + TTS 合成链状态（家长端语音页用） */
export interface VoiceBridgeRuntimeState {
  running: boolean
  devices: Array<{ id: string; state: string }>
  tts?: TtsStatus
}
