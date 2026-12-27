/** 全局 Store 的对外类型：从 store.tsx 拆出，便于子模块按需引用 */

import type { VoiceRole } from '@shared/voice'
import type {
  Activity,
  AiSettings,
  AllowancePeriod,
  AppData,
  AssistantSettings,
  AssistantTask,
  AssistantChatMessage,
  BadgeAward,
  BadgeRule,
  CareAction,
  CheckinSettings,
  Child,
  CoachSettings,
  DisplaySettings,
  GamePlayMode,
  Goal,
  GrowthMeasurement,
  GrowthMetric,
  GrowthMoment,
  HabitObservation,
  HabitSettings,
  HabitWeight,
  Insight,
  LedgerDirection,
  MemoryKind,
  MiSettings,
  ParentSettings,
  PetMemory,
  Recording,
  RedeemSettings,
  Reward,
  RewardType,
  Settings,
  TaskRun,
  TaskSchedule,
  Timer,
  TimerPreset,
  TimerSettings,
  TvCastSettings,
  TvClientSettings,
  TvEpicConfirmResult,
  WorkImage
} from '@shared/types'
import type { StudyHomework, StudyRating, StudyScore } from '@shared/study'
import type {
  ChildStage,
  EpicPack,
  EpicPlayResult,
  EpicSettings,
  EpicStage,
  EpicStageRecord,
  EpicTitle,
  EpicWork
} from '@shared/epic'
import type { HardwareDraft } from '@shared/hardware'
import type { EpicReciteRecord, ReciteRecording } from '@shared/speech'
import type { DigestOutcome } from '@shared/ai/digest'
import type { CoachGeneration } from '@shared/ai/coach/engine'
import type { CoachCardEvent, CoachCardVia } from '@shared/ai/coach/types'
import type { HabitRecordSkip } from '@shared/habits'
import type { DayExemptionInput } from '@shared/exemptions'
import type { ClaimChapterResult, ThemeChapter } from '@shared/theme'
import type { NewTimerInput } from '../timer'

export interface Celebration {
  activityName: string
  activityEmoji: string
  badgeRules: BadgeRule[]
  /** goal 表示目标达成，epic 表示实物装置完成 */
  kind?: 'checkin' | 'goal' | 'epic'
}

export interface Actions {
  checkin: (activityId: string, date?: string, by?: 'child' | 'parent') => void
  /** 用勋章把断掉的连续打卡接回来；成功返回 true，失败会自己 toast */
  repairStreak: () => boolean
  /** 登记一段外出 / 生病豁免：命中区间不扣勋章、不断连续；成功返回 true */
  saveDayExemption: (input: DayExemptionInput) => boolean
  /** 撤销一段豁免区间（已退回的勋章不追回） */
  deleteDayExemption: (id: string) => void
  checkinWork: (input: {
    activityId: string
    note: string
    images?: WorkImage[]
    date?: string
    by?: 'child' | 'parent'
  }) => boolean
  deleteWorkCheckin: (id: string) => void
  addRecording: (recording: Recording) => void
  deleteRecording: (id: string) => void
  shareRecording: (id: string) => void
  undoCheckin: (id: string) => void
  addLedgerEntry: (input: {
    direction: LedgerDirection
    amount: number
    note: string
    date?: string
    by?: 'child' | 'parent'
  }) => boolean
  undoLedgerEntry: (id: string) => void
  saveLedgerAllowance: (input: {
    enabled: boolean
    period: AllowancePeriod
    amount: number
    requireStreak: boolean
    minRecords?: number
  }) => boolean
  shareWork: (id: string) => void
  addChild: (input: {
    name: string
    avatar: string
    color: string
    photo?: string
    birthday?: string
    grade?: Child['grade']
    stage?: Child['stage']
    channels?: Child['channels']
  }) => void
  updateChild: (id: string, patch: Partial<Child>) => void
  deleteChild: (id: string) => void
  switchChild: (id: string) => void
  saveActivity: (activity: Activity) => void
  archiveActivity: (id: string) => void
  applyHabitTemplate: (selectedKeys: string[]) => void
  restartBadge: (ruleId: string, childId: string) => void
  saveGoal: (goal: Goal, badge?: { name: string; emoji: string }) => void
  addGoals: (goals: Goal[]) => void
  deleteGoal: (id: string) => void
  addGoalProgress: (
    id: string,
    options?: { amount?: number; note?: string; by?: 'child' | 'parent' }
  ) => boolean
  completeGoal: (id: string, by?: 'child' | 'parent') => boolean
  abandonGoal: (id: string) => void
  saveRule: (rule: BadgeRule) => void
  deleteRule: (id: string) => void
  saveReward: (reward: Reward) => void
  archiveReward: (id: string) => void
  redeem: (input: {
    reward: string
    cost: number
    note?: string
    date?: string
    type?: RewardType
    device?: string
    minutes?: number
    /** 内置游戏：游戏 id */
    gameId?: string
    /** 内置游戏：游玩规则 */
    playMode?: GamePlayMode
    /** 内置游戏：按局数时的总局数 */
    plays?: number
    /** 屏幕时间/游戏时间：兑换后是否立即开始（默认是） */
    startNow?: boolean
    /** 关联的奖励库条目 id，用于扣减库存 */
    rewardId?: string
  }) => string | null
  useVoucher: (id: string) => void
  /** 开始或继续一次内置游戏；无法开始时返回 false */
  startGame: (id: string) => boolean
  /** 局数模式完成一局后记录进度 */
  recordGameRound: (id: string) => void
  /** 标记内置游戏全屏层打开/关闭，用于隐藏全局计时浮条等 */
  setGameOpen: (open: boolean) => void
  addTimer: (input: NewTimerInput) => boolean
  stopTimer: (id: string) => void
  ackTimer: (id: string) => void
  saveTimerPreset: (input: {
    id?: string
    title: string
    emoji: string
    minutes: number
    action: TimerPreset['action']
  }) => boolean
  deleteTimerPreset: (id: string) => void
  undoRedeem: (id: string) => void
  /** 用勋章领养一只养成物（宠物/植物），返回新宠物 id；失败返回 null */
  adoptCompanion: (speciesId: string) => string | null
  /** 照顾一只养成物（喂食/浇水/玩耍），每日限次、免费 */
  carePet: (petId: string, action: CareAction) => void
  /** 关闭进化仪式：记录已庆祝阶段、图鉴与进化纪念 */
  dismissPetEvolution: (petId: string, stageIndex: number) => void
  /** 声音图鉴：记一句听过的台词（内部按 role + 文本指纹去重） */
  markVoiceHeard: (role: VoiceRole, text: string) => void
  /** 幂等结算今日探险明信片，返回本次新收到的明信片 */
  syncPetAdventures: (petId?: string) => PetMemory[]
  adjustMedals: (input: { amount: number; reason: string }) => boolean
  /** 习惯提醒：记一条（或一次记多个孩子），返回创建结果；全部被跳过时返回 null */
  recordHabit: (input: {
    childIds: string[]
    ruleId?: string
    kind?: 'reminder' | 'civil'
    title?: string
    expectedAction?: string
    weight?: HabitWeight
    sceneId?: string
    location?: string
    note?: string
    photoName?: string
    source?: HabitObservation['source']
    at?: string
  }) => { created: HabitObservation[]; skipped: HabitRecordSkip[]; batchId?: string } | null
  repairHabit: (id: string, by?: 'child' | 'parent') => void
  /** 超时后补修（7 天内，每周 3 次），成功提示退回 */
  makeupHabit: (id: string) => void
  confirmHabitProof: (id: string) => void
  rejectHabitProof: (id: string) => void
  requestHabitHelp: (id: string) => void
  disputeHabit: (id: string) => void
  resolveHabitDispute: (id: string, decision: 'keep' | 'excuse') => void
  excuseHabit: (id: string) => void
  revokeHabit: (id: string) => void
  revokeHabitBatch: (batchId: string) => void
  saveHabitRule: (input: {
    id?: string
    childId?: string
    icon: string
    title: string
    expectedAction: string
    weight: HabitWeight
    deductMedals?: number
    repairWindowHours?: number
    repeatThreshold?: number
    enabled?: boolean
  }) => boolean
  deleteHabitRule: (id: string) => void
  toggleHabitRule: (id: string, enabled: boolean) => void
  updateHabitSettings: (patch: Partial<HabitSettings>) => void
  updateSettings: (patch: Partial<Settings>) => void
  updateParentSettings: (patch: Partial<ParentSettings>) => void
  updateCheckin: (patch: Partial<CheckinSettings>) => void
  updateRedeemSettings: (patch: Partial<RedeemSettings>) => void
  updateDisplay: (patch: Partial<DisplaySettings>) => void
  updateTvCast: (patch: Partial<TvCastSettings>) => void
  updateTvClient: (patch: Partial<TvClientSettings>) => void
  updateMi: (patch: Partial<MiSettings>) => void
  updateTimerSettings: (patch: Partial<TimerSettings>) => void
  updateEpicSettings: (patch: Partial<EpicSettings>) => void
  startEpic: (epicId: string, band?: ChildStage) => void
  completeEpicStage: (input: {
    pack: EpicPack
    stage: EpicStage
    play: EpicPlayResult
    work?: EpicWork
    assist?: EpicStageRecord['assist']
    hw?: EpicStageRecord['hw']
    recite?: EpicStageRecord['recite']
  }) => { newTitles: EpicTitle[]; epicJustDone: boolean; medals: number; pendingTell: boolean; blocked?: boolean }
  saveHardwareDraft: (input: {
    epicId: string
    stageId: string
    patch: Partial<Omit<HardwareDraft, 'id' | 'childId' | 'epicId' | 'stageId' | 'updatedAt'>>
  }) => void
  confirmEpicTelling: (recordId: string) => TvEpicConfirmResult
  /** 记一次脱稿背诵评测（过没过都记），家长端据此看趋势、排复背 */
  logReciteAttempt: (input: {
    epicId: string
    stageId: string
    stageTitle: string
    poemTitle: string
    record: EpicReciteRecord
    missCount?: number
    recordingId?: string | null
    source?: 'desktop' | 'archive'
  }) => void
  /** 把服务端录音归档里带分数的背诵同步进本地，返回新写入条数 */
  syncReciteAttempts: (items: ReciteRecording[]) => number
  resetEpic: (epicId: string, childId?: string) => void
  resetDemo: () => void
  clearAll: () => void
  showToast: (message: string) => void
  dismissCelebration: () => void
  saveMemory: (input: {
    id?: string
    childId?: string
    kind: MemoryKind
    content: string
    tags?: string[]
    pinned?: boolean
  }) => boolean
  archiveMemory: (id: string) => void
  deleteMemory: (id: string) => void
  pinMemory: (id: string, pinned: boolean) => void
  saveAssistantTask: (task: AssistantTask) => boolean
  deleteAssistantTask: (id: string) => void
  toggleTaskStep: (taskId: string, stepId: string, done: boolean) => void
  recordTaskRun: (taskId: string, status: TaskRun['status'], note?: string) => void
  adoptTaskIdea: (idea: {
    title: string
    reason?: string
    steps: string[]
    schedule: TaskSchedule
  }) => string | void
  /** 把一条建议采纳为任务并回写闭环关联；可由组件传入构造好的任务想法 */
  adoptInsightIdea: (
    insightId: string,
    idea?: { title: string; reason?: string; steps: string[]; schedule: TaskSchedule }
  ) => void
  recordDigestResult: (outcome: DigestOutcome) => void
  saveInsight: (insight: Insight) => void
  dismissInsight: (id: string) => void
  markInsightRead: (id: string) => void
  updateAssistantSettings: (patch: Partial<AssistantSettings>) => void
  /** 孩子端伙伴首页：追加指定孩子的本机对话历史（分孩子隔离、60 条截断） */
  appendBuddyChat: (childId: string, messages: AssistantChatMessage[]) => void
  /** 孩子端伙伴首页：清空指定孩子的本机对话历史 */
  clearBuddyChat: (childId: string) => void
  /** 小芽（文字对话与终端语音共用同一套业务规则）算出的整份数据落库 */
  applyData: (next: AppData) => void
  updateAiSettings: (patch: Partial<AiSettings>) => void
  markReminderFired: (key: string) => void
  markDigestRun: (scope: 'daily' | 'weekly', date: string) => void
  /** 保存一次教练评估生成的卡片，写入 insights 与 coach.stats，返回洞察 id */
  saveCoachGenerations: (input: {
    generations: CoachGeneration[]
    date: string
    slot: string
  }) => string[]
  /** 卡片事件：曝光/打开/稍后/不再提示；via 区分卡片内操作与通知点击 */
  coachCardEvent: (insightId: string, event: CoachCardEvent, via?: CoachCardVia) => void
  /** 采纳为任务，返回任务 id；同名未完成任务直接复用 */
  adoptCoachTask: (insightId: string) => string | null
  /** 采纳为提醒，返回提醒 id */
  adoptCoachReminder: (insightId: string) => string | null
  /** 10 秒内撤销采纳，清理关联 id 与刚创建的任务/提醒 */
  undoCoachAdoption: (insightId: string) => void
  /** 记录通知发送结果：sent 计入频次，suppressed 单列 */
  recordCoachNotify: (date: string, sent: boolean, reason?: string) => void
  /** 通知真正发出后补 notifiedAt，供 M4 与曝光时间取较早者 */
  markCoachNotified: (insightId: string) => void
  /** 教练开关（含通知开关）：状态变更写 append-only 事件 */
  updateCoachSettings: (patch: Partial<CoachSettings>) => void
  saveGrowthMoment: (moment: GrowthMoment) => boolean
  deleteGrowthMoment: (id: string) => void
  saveGrowthMeasurement: (measurement: GrowthMeasurement) => boolean
  deleteGrowthMeasurement: (id: string) => void
  saveGrowthMetric: (metric: GrowthMetric) => boolean
  deleteGrowthMetric: (id: string) => void
  saveStudyHomework: (homework: StudyHomework) => boolean
  deleteStudyHomework: (id: string) => void
  saveStudyScore: (score: StudyScore) => boolean
  deleteStudyScore: (id: string) => void
  /** 按 FSRS 复习一个知识点，只更新记忆卡片 */
  reviewStudyKnowledge: (input: {
    childId: string
    subject: string
    name: string
    rating: StudyRating
    at?: string
  }) => void

  // ---------- 主题 ----------
  /** 领取已达成的主题章节奖励；领取表与勋章/纪念在同一数据提交中落库 */
  claimChapterReward: (input: {
    themeId: string
    chapterId: string
    chapters: readonly ThemeChapter[]
    themeName?: string
  }) => ClaimChapterResult | null
  /** 整套兑换一个可收集主题（星能扣款，解锁全部碎片） */
  redeemTheme: (themeId: string) => boolean
  /** 装备已集齐的主题 */
  equipTheme: (themeId: string) => boolean
  /** 家长验证 PIN 后开始 5 分钟试看 */
  startParentPreview: (themeId: string) => boolean
  /** 结束家长试看，立刻回到原来的主题 */
  stopParentPreview: () => boolean
  /** 清理过期试穿（启动与定时调用） */
  pruneThemeTrial: () => void
  /** 切换孩子端术语模式 */
  setTermMode: (mode: 'theme' | 'plain') => void
}

export interface StoreValue {
  data: AppData | null
  /** 全部孩子（含被电脑端隐藏的），孩子档案页用来管理各端开关 */
  allChildren: Child[]
  ready: boolean
  activeChild: Child | null
  celebration: Celebration | null
  toast: string | null
  /** 内置游戏全屏层是否打开；打开时隐藏全局浮条，避免遮挡游戏界面 */
  gameOpen: boolean
  actions: Actions
}
