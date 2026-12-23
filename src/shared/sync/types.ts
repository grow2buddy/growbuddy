import type {
  Activity,
  BadgeAward,
  BadgeRule,
  Checkin,
  CheckinSettings,
  Child,
  Goal,
  HabitObservation,
  HabitRule,
  HabitSettings,
  Insight,
  LedgerAllowance,
  LedgerEntry,
  MedalAdjustment,
  MobileOp,
  MobileOpResult,
  Pet,
  PetAdventureState,
  PetDexEntry,
  PetMemory,
  RedeemSettings,
  Redemption,
  Reward,
  SproutSettings,
  StarEnergyLog,
  StarEnergyState,
  Timer,
  VoiceHeardRow,
  Wallet
} from '../types'
import type { EpicSettings } from '../epic'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '../study'

export type SyncPartName =
  | 'meta'
  | 'checkins'
  | 'ledger'
  | 'awards'
  | 'redemptions'
  | 'medalAdjustments'
  | 'timers'
  | 'study'
  | 'habits'
  | 'pets'
  | 'voice'
  | 'starEnergy'

export const SYNC_PART_NAMES: SyncPartName[] = [
  'meta',
  'checkins',
  'ledger',
  'awards',
  'redemptions',
  'medalAdjustments',
  'timers',
  'study',
  'habits',
  'pets',
  'voice',
  'starEnergy'
]

export interface SyncSettings {
  checkin: CheckinSettings
  redeem: RedeemSettings
  epic: EpicSettings
  /**
   * 节假日清单：手机 / 平板据此判断「工作日 / 节假日」与兑换时段限制。
   * 旧版桌面端没有这个字段，读取方按空数组处理。
   */
  display?: { holidays: string[] }
  /**
   * 孩子端小芽 / 角色语音偏好（静音、免打扰、三个角色开关、音量）。
   * 手机端据此决定播不播、能不能回听；旧版桌面端没有该字段时按默认值处理。
   */
  sprout?: SproutSettings
}

export interface SyncMeta {
  children: Child[]
  activities: Activity[]
  goals: Goal[]
  rules: BadgeRule[]
  rewards: Reward[]
  settings: SyncSettings
  hasParentPin: boolean
  activeChildId: string | null
}

export interface SyncWalletSummary {
  childId: string
  /** 全部活跃钱包总余额（分），由桌面端按全量 ledger + transfers 推导 */
  total: number
  /** 每个活跃钱包的余额，供选中单个钱包时展示 */
  balances: Record<string, number>
}

export interface SyncLedgerPart {
  entries: LedgerEntry[]
  allowances: LedgerAllowance[]
  /** 一期只下发钱包定义；转账列表二期再同步 */
  wallets: Wallet[]
  /** 余额摘要：不受 90 天 ledger 裁剪影响（Q6） */
  walletSummary: SyncWalletSummary[]
}

/** 学习数据分区：作业、成绩、知识点，按孩子维度过滤后整体下发 */
export interface SyncStudyPart {
  homework: StudyHomework[]
  scores: StudyScore[]
  knowledge: StudyKnowledgeCard[]
  /** 作业 AI 点评 / 解读结果（未隐藏的近期记录），手机端只读展示 */
  insights?: Insight[]
}

/** 习惯提醒分区：公约、记录与设置，手机端只做记录与修复，不做结算 */
export interface SyncHabitsPart {
  rules: HabitRule[]
  observations: HabitObservation[]
  settings: HabitSettings
}

/**
 * 养成分区：宠物本体、图鉴、纪念册与探险里程。
 * 章节奖励（chapter_claims）为桌面专属，不在这里下发。
 */
export interface SyncPetsPart {
  pets: Pet[]
  petDex: PetDexEntry[]
  /** 最近 50 条纪念（进化 / 明信片），手机端只读展示 */
  petMemories: PetMemory[]
  petAdventures: PetAdventureState[]
}

/** 声音图鉴分区：每个孩子一行已听台词（只存 role|hash 弱标识） */
export interface SyncVoicePart {
  heard: VoiceHeardRow[]
}

/** 星能分区：孩子级余额 / 当日计数与产出 / 兑换 / 退款流水，按孩子维度过滤后整体下发 */
export interface SyncStarEnergyPart {
  states: StarEnergyState[]
  logs: StarEnergyLog[]
}

export interface SyncParts {
  meta: SyncMeta
  checkins: Checkin[]
  ledger: SyncLedgerPart
  awards: BadgeAward[]
  redemptions: Redemption[]
  medalAdjustments: MedalAdjustment[]
  timers: Timer[]
  study: SyncStudyPart
  habits: SyncHabitsPart
  pets: SyncPetsPart
  voice: SyncVoicePart
  starEnergy: SyncStarEnergyPart
}

export type SyncPartPayload = SyncParts[SyncPartName]

export interface SyncManifest {
  /** 内容总版本：所有分区哈希的组合，手机只用于展示与日志 */
  rev: string
  generatedAt: string
  parts: Record<SyncPartName, string>
  /**
   * 电脑端版本号（如 1.19.2）。
   * 手机包与电脑端版本不一致时，界面要给「以电脑为准」提示，不静默用旧包的数据分母。
   */
  desktopVersion?: string
  /** 电脑端声音图鉴总句数，用于识别手机旧包的 bundle 差异 */
  voiceTotal?: number
  /**
   * 电脑端当前可用的局域网入口。
   *
   * 手机先走云端拿到这份清单，再逐个单播探测；UDP 广播被路由器
   * 或系统拦掉时，仍能靠它切到局域网直连。
   */
  lan?: {
    port: number
    hosts: string[]
  }
}

export type SyncOpKind = MobileOp['kind']
export type SyncOp = MobileOp
export type SyncOpResult = MobileOpResult

export interface SyncOpsResponse {
  ok: boolean
  results: SyncOpResult[]
  error?: string
}

export type CloudSyncStatus =
  | 'disabled'
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error'

export interface CloudSyncDevice {
  id: string
  name: string
  kind: 'desktop' | 'mobile'
  pairedAt: string
  lastSeenAt: string | null
  revoked: boolean
}

export interface CloudSyncState {
  enabled: boolean
  serverUrl: string
  familyId: string
  email: string
  deviceId: string
  deviceName: string
  status: CloudSyncStatus
  error: string | null
  lastConnectedAt: string | null
  lanEnabled: boolean
  lanRunning: boolean
  lanPort: number
  lanError: string | null
  lanFirewall: 'granted' | 'missing' | 'unsupported'
  devices: CloudSyncDevice[]
  pairingCode: string | null
  pairingCodeExpiresAt: string | null
}

export interface CloudAuthResult {
  ok: boolean
  error?: string
  code?: string
  token?: string
  familyId?: string
  familyName?: string
  email?: string
  deviceId?: string
  deviceName?: string
}

export interface PairResult {
  ok: boolean
  error?: string
  token?: string
  familyId?: string
  familyName?: string
  deviceId?: string
  deviceName?: string
}

export interface DesktopStatus {
  online: boolean
  lastSeenAt: string | null
}

export interface LanDiscoveryInfo {
  host: string
  port: number
  name: string
  version: string
}

export type LanFirewallStatus = 'granted' | 'missing' | 'unsupported'

export interface SyncOpsRequest {
  requestId: string
  ops: SyncOp[]
}

export const SYNC_LIMITS = {
  maxOps: 200,
  maxOpsBytes: 256 * 1024,
  maxMediaBytes: 10 * 1024 * 1024,
  chunkBytes: 256 * 1024
} as const
