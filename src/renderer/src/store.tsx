import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type {
  Activity,
  AiSettings,
  AllowancePeriod,
  AppData,
  AssistantSettings,
  AssistantTask,
  BadgeAward,
  BadgeRule,
  Checkin,
  Child,
  CheckinSettings,
  CoachSettings,
  DisplaySettings,
  GamePlayMode,
  Goal,
  GrowthMeasurement,
  GrowthMetric,
  GrowthMoment,
  Insight,
  LedgerAllowance,
  LedgerDirection,
  LedgerEntry,
  MedalAdjustment,
  MemoryItem,
  MemoryKind,
  MiSettings,
  ParentSettings,
  RedeemSettings,
  Redemption,
  Recording,
  Reward,
  RewardType,
  Settings,
  TaskRun,
  Timer,
  TimerPreset,
  TimerSettings,
  TvCastSettings,
  TvClientSettings,
  TvEpicConfirmResult,
  MobileOp,
  MobileOpResult,
  WorkImage,
  CareAction,
  Pet,
  HabitObservation,
  HabitRule,
  HabitSettings,
  HabitWeight
} from '@shared/types'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '@shared/study'
import type { StudyRating } from '@shared/study'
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
import {
  completeStageInData,
  confirmTellInData,
  getEnrollment,
  resetEpicInData,
  startEpicInData
} from './lib/epics/progress'
import { childShownOn, childrenForChannel } from '@shared/childChannels'
import { purgeChildData } from '@shared/childPurge'
import { getEpicPack } from './lib/epics'
import { epicCastSummary } from './lib/epics/cast'
import { balanceOf, calibrateBadges, restartBadgeRound, revokeUnsupportedAwards, syncAwards } from './lib/badges'
import { undoCheckinInData } from './lib/checkins'
import { deviceEmoji, LEDGER_DIRECTIONS, LEDGER_NOTE_LIMIT } from './lib/constants'
import {
  ALLOWANCE_PERIOD_LABEL,
  DEFAULT_ALLOWANCE_MIN_RECORDS,
  allowancePeriodOf,
  previousAllowancePeriod,
  settleAllowances,
  type AllowanceGrant
} from './lib/allowance'
import { addDays, nowISO, todayKey, uid } from './lib/date'
import {
  appendCoachStateEvent,
  applyCoachCardEvent,
  coachDataOf,
  decrementCoachMetric,
  markCoachCardNotified,
  pruneCoachSettings,
  recordCoachMetric,
  snapshotCoachTaskBeforeRemoval
} from '@shared/ai/coach/stats'
import type { CoachCardData, CoachCardEvent, CoachCardVia } from '@shared/ai/coach/types'
import type { CoachGeneration } from '@shared/ai/coach/engine'
import {
  applyStreakRepair,
  planStreakRepair,
  resolveStreakRepairSettings
} from './lib/streakRepair'
import { findLedgerTriggerActivity, formatMoneyCN } from './lib/ledger'
import { advanceBoundGoals, goalCoversDate, pushGoalProgress } from './lib/goals'
import { clampGameMinutes, clampGamePlays, getGameMeta } from './lib/games/catalog'
import { gameEmoji } from './lib/games/labels'
import { BUILTIN_METRIC_IDS } from './lib/growth'
import { EXP_PER_CHECKIN, getSpecies, INITIAL_MOOD } from './lib/pets/catalog'
import { applyCare, applyCheckinGrowth, settlePetMood } from './lib/pets/growth'
import { confirmEvolution, settleChildAdventure } from './lib/pets/petDiary'
import type { PetMemory } from '@shared/types'
import { mergeHabitTemplate } from './lib/habitTemplate'
import { mobileCheckinAnnouncements } from './lib/mobileAnnounce'
import { normalizePenalty, settleRequiredPenalties } from './lib/penalties'
import type { HardwareDraft } from '@shared/hardware'
import {
  clearHardwareDraftInData,
  hardwareDraftOf,
  saveHardwareDraftInData
} from './lib/hardware/progress'
import {
  isRewardDayBlocked,
  isRewardSeasonBlocked,
  isRewardSoldOut,
  redeemFrequencyBlock,
  redeemStock,
  restoreStock
} from './lib/rewards'
import { childActivityRestriction } from './lib/schedule'
import { playReminderSound, playTimerEndSound, playTimerWarningSound } from './lib/sound'
import { createEmptyData, createSeedData } from './lib/seed'
import { isDesktop, loadData, normalizeData, saveData } from './lib/storage'
import { buildTimer, isTimerEnded, type NewTimerInput } from './lib/timer'
import { reviewKnowledgeCard } from './lib/studySchedule'
import { filterFreshInsights } from './lib/insightPolicy'
import { applyStudyHomeworkOp, applyStudyKnowledgeReviewOp } from '@shared/sync/applyStudyOp'
import { applyRedemptionOp } from '@shared/sync/applyRedemptionOp'
import { applyMedalAdjustOp } from '@shared/sync/applyMedalAdjustOp'
import {
  applyHabitCreateOp,
  applyHabitRevokeBatchOp,
  applyHabitRoomOp,
  applyHabitRuleToggleOp,
  applyHabitSignalOp
} from '@shared/sync/applyHabitOp'
import {
  autoExcuseStaleDisputes,
  civilCount,
  confirmHabitRepair,
  disputeHabit as disputeHabitInData,
  excuseHabit as excuseHabitInData,
  habitSettings,
  isClosedHabitStatus,
  normalizeHabitRooms,
  recordHabits,
  rejectHabitProof as rejectHabitProofInData,
  repairExpiredHabit,
  repairHabitByChild,
  requestHabitHelp as requestHabitHelpInData,
  resolveHabitDispute as resolveHabitDisputeInData,
  revokeHabit as revokeHabitInData,
  revokeHabitBatch as revokeHabitBatchInData,
  settleHabitObservations,
  type HabitRecordSkip
} from '@shared/habits'
import { aiAvailable } from './lib/assistant/engine'
import { requestStudyHomeworkReview } from './lib/studyReview'
import { mergeMemories } from '@shared/ai/memory'
import { pruneFires, weekKey } from '@shared/ai/time'
import { taskStepsForDate } from '@shared/ai/task'
import type { DigestOutcome } from '@shared/ai/digest'
import type { TaskSchedule } from '@shared/types'
import {
  canStartTrial,
  completionRate,
  dailyEnergy,
  drawFragment,
  energyLeft,
  findFragmentDef,
  fragmentsOf,
  isThemeComplete,
  normalizeFragmentState,
  pruneParentPreview,
  pruneTrial,
  redeemGeneric,
  rollDay,
  createFragmentState,
  startParentPreview as startParentPreviewState,
  startTrial,
  stopParentPreview as stopParentPreviewState,
  type DrawResult,
  type FragmentState
} from '@shared/fragments'
import {
  claimChapterReward as applyChapterReward,
  type ClaimChapterResult,
  type ThemeChapter
} from '@shared/theme'

export type { DigestOutcome } from '@shared/ai/digest'

export interface Celebration {
  activityName: string
  activityEmoji: string
  badgeRules: BadgeRule[]
  /** goal 表示目标达成，epic 表示实物装置完成 */
  kind?: 'checkin' | 'goal' | 'epic'
}

/** 同一规则可能一次补发多个等级，庆祝与播报只展示一次 */
function uniqueAwardRules(awards: BadgeAward[], rules: BadgeRule[]): BadgeRule[] {
  const seen = new Set<string>()
  const result: BadgeRule[] = []
  for (const award of awards) {
    if (seen.has(award.ruleId)) continue
    const rule = rules.find((item) => item.id === award.ruleId)
    if (!rule) continue
    seen.add(award.ruleId)
    result.push(rule)
  }
  return result
}

/**
 * 打卡写入留痕：日后出现「某天零打卡」时，能在日志里分清是没人记还是没记上（GB-005）。
 * 放在模块级，调用处不用改依赖数组。
 */
function logCheckinWrite(
  data: AppData | null,
  childId: string,
  activityName: string,
  date: string,
  by: 'child' | 'parent'
): void {
  const name = data?.children.find((child) => child.id === childId)?.name ?? childId
  window.babyAPI?.logEvent?.(
    'info',
    `打卡：${name} ${activityName} ${date}${by === 'parent' ? '（家长代记）' : ''}`
  )
}

function incomingCheckin(data: AppData, payload: unknown): Checkin {
  const record = payload as Partial<Checkin> | null
  if (!record || typeof record.id !== 'string' || !record.id) {
    throw new Error('打卡记录缺少编号')
  }
  if (!record.childId || !data.children.some((child) => child.id === record.childId)) {
    throw new Error('找不到对应的孩子')
  }
  if (typeof record.activityId !== 'string' || !record.activityId) {
    throw new Error('打卡项目不存在')
  }
  if (!record.date || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) {
    throw new Error('打卡日期不正确')
  }
  const images = Array.isArray(record.images)
    ? record.images
        .filter((image): image is WorkImage => Boolean(image) && typeof image.path === 'string')
        .slice(0, 3)
        .map((image) => ({
          path: image.path,
          width: Math.max(0, Math.round(Number(image.width) || 0)),
          height: Math.max(0, Math.round(Number(image.height) || 0)),
          size: Math.max(0, Math.round(Number(image.size) || 0)),
          mime: typeof image.mime === 'string' && image.mime ? image.mime : 'image/jpeg'
        }))
    : undefined
  return {
    id: record.id,
    childId: record.childId,
    activityId: record.activityId,
    date: record.date,
    at: typeof record.at === 'string' ? record.at : nowISO(),
    by: record.by === 'parent' ? 'parent' : 'child',
    note: typeof record.note === 'string' ? record.note.slice(0, 100) : undefined,
    images: images && images.length > 0 ? images : undefined,
    shared: false
  }
}

function incomingLedger(data: AppData, payload: unknown): LedgerEntry {
  const record = payload as Partial<LedgerEntry> | null
  if (!record || typeof record.id !== 'string' || !record.id) {
    throw new Error('账目记录缺少编号')
  }
  if (!record.childId || !data.children.some((child) => child.id === record.childId)) {
    throw new Error('找不到对应的孩子')
  }
  if (record.direction !== 'income' && record.direction !== 'expense') {
    throw new Error('收支方向不正确')
  }
  const amount = Math.round(Number(record.amount) || 0)
  if (amount <= 0) throw new Error('金额要大于 0 元')
  const date = typeof record.date === 'string' ? record.date : todayKey()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('记账日期不正确')
  const note = (typeof record.note === 'string' ? record.note.trim() : '').slice(0, LEDGER_NOTE_LIMIT)
  return {
    id: record.id,
    childId: record.childId,
    direction: record.direction,
    amount,
    note: note || '手机记账',
    date,
    at: typeof record.at === 'string' ? record.at : nowISO(),
    by: record.by === 'parent' ? 'parent' : 'child',
    activityId: typeof record.activityId === 'string' ? record.activityId : undefined,
    checkinId: typeof record.checkinId === 'string' ? record.checkinId : undefined
  }
}

/** 电脑端接收手机推送：按 id 幂等合并打卡与账目 */
function applyIncomingOp(
  data: AppData,
  op: MobileOp
): { data: AppData; changed: boolean; duplicate: boolean } {
  if (op.kind === 'checkin.create') {
    const record = incomingCheckin(data, op.payload)
    if (data.checkins.some((item) => item.id === record.id)) {
      return { data, changed: false, duplicate: true }
    }
    return { data: { ...data, checkins: [...data.checkins, record] }, changed: true, duplicate: false }
  }
  if (op.kind === 'ledger.create') {
    const record = incomingLedger(data, op.payload)
    if (data.ledger.some((item) => item.id === record.id)) {
      return { data, changed: false, duplicate: true }
    }
    return { data: { ...data, ledger: [...data.ledger, record] }, changed: true, duplicate: false }
  }
  if (op.kind === 'checkin.delete') {
    const id = (op.payload as { id?: string })?.id
    if (!id) throw new Error('缺少打卡编号')
    if (!data.checkins.some((item) => item.id === id)) {
      return { data, changed: false, duplicate: true }
    }
    return {
      data: { ...data, checkins: data.checkins.filter((item) => item.id !== id) },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'ledger.delete') {
    const id = (op.payload as { id?: string })?.id
    if (!id) throw new Error('缺少账目编号')
    const exists = data.ledger.some((item) => item.id === id)
    const linkedCheckinId = data.ledger.find((item) => item.id === id)?.checkinId
    if (!exists) return { data, changed: false, duplicate: true }
    return {
      data: {
        ...data,
        ledger: data.ledger.filter((item) => item.id !== id),
        checkins: linkedCheckinId
          ? data.checkins.filter((item) => item.id !== linkedCheckinId)
          : data.checkins
      },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'redemption.create') {
    const outcome = applyRedemptionOp(data, op.payload, {
      today: todayKey(),
      nowISO: nowISO(),
      now: new Date()
    })
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    const { record, rewards, redemptions, startTimer } = outcome.applied
    return {
      data: {
        ...data,
        rewards,
        redemptions,
        // 屏幕时间兑换立即开始计时：和桌面端「立即开始」走同一条计时器链路，
        // 计时会随 timers 分区同步回手机 / 平板
        timers: startTimer
          ? [...(data.timers ?? []), buildRewardTimer(record, data.settings)]
          : data.timers
      },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'medal.adjust') {
    const outcome = applyMedalAdjustOp(
      {
        children: data.children,
        awards: data.awards,
        medalAdjustments: data.medalAdjustments,
        redemptions: data.redemptions
      },
      op.payload,
      { nowISO: nowISO() }
    )
    if (!outcome.ok) throw new Error(outcome.error)
    if (outcome.duplicate) return { data, changed: false, duplicate: true }
    return {
      data: { ...data, medalAdjustments: [...data.medalAdjustments, outcome.record] },
      changed: true,
      duplicate: false
    }
  }
  if (op.kind === 'study.homework.upsert') {
    return applyStudyHomeworkOp(data, op.payload as StudyHomework)
  }
  if (op.kind === 'study.knowledge.review') {
    return applyStudyKnowledgeReviewOp(
      data,
      op.payload as {
        childId?: string
        subject?: string
        name?: string
        rating?: StudyRating
        at?: string
      }
    )
  }
  if (op.kind === 'habit.create') {
    return applyHabitCreateOp(data, op.payload as HabitObservation)
  }
  if (op.kind === 'habit.room') {
    return applyHabitRoomOp(data, op.payload as { name?: string })
  }
  if (op.kind === 'habit.rule.toggle') {
    return applyHabitRuleToggleOp(data, op.payload as { id?: string; enabled?: boolean })
  }
  if (op.kind === 'habit.revoke') {
    const payload = op.payload as { id?: string; batchId?: string; at?: string }
    if (payload?.batchId) return applyHabitRevokeBatchOp(data, payload)
    return applyHabitSignalOp(data, op.kind, payload)
  }
  if (
    op.kind === 'habit.repair' ||
    op.kind === 'habit.help' ||
    op.kind === 'habit.retry' ||
    op.kind === 'habit.confirm' ||
    op.kind === 'habit.dispute' ||
    op.kind === 'habit.excuse'
  ) {
    return applyHabitSignalOp(data, op.kind, op.payload as { id?: string; at?: string })
  }
  throw new Error('不支持的操作类型')
}

function allowanceGrantMessage(grants: AllowanceGrant[], children: Child[]): string {
  const parts = grants.map((grant) => {
    const name = children.find((child) => child.id === grant.childId)?.name ?? '孩子'
    return `${name} ${formatMoneyCN(grant.amount)}`
  })
  return `零花钱已自动到账：${parts.join('、')}`
}

interface Actions {
  checkin: (activityId: string, date?: string, by?: 'child' | 'parent') => void
  /** 用勋章把断掉的连续打卡接回来；成功返回 true，失败会自己 toast */
  repairStreak: () => boolean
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

  // ---------- 主题碎片 ----------
  /** 今日剩余矿能（按当日完成率实时结算） */
  fragmentEnergyToday: () => number
  /** 开一次箱，能量不足会自己 toast */
  openFragmentBox: (themeId?: string) => DrawResult
  /** 用通用碎片指定兑换一张 */
  redeemFragment: (fragmentId: string) => boolean
  /** 领取已达成的主题章节奖励；领取表与勋章/纪念在同一数据提交中落库 */
  claimChapterReward: (input: {
    themeId: string
    chapterId: string
    chapters: readonly ThemeChapter[]
    themeName?: string
  }) => ClaimChapterResult | null
  /** 装备已集齐的主题 */
  equipTheme: (themeId: string) => boolean
  /** 开始 24 小时试穿 */
  startThemeTrial: (themeId: string) => boolean
  /** 家长验证 PIN 后开始 5 分钟试看 */
  startParentPreview: (themeId: string) => boolean
  /** 结束家长试看，立刻回到原来的主题 */
  stopParentPreview: () => boolean
  /** 清理过期试穿（启动与定时调用） */
  pruneThemeTrial: () => void
  /** 切换孩子端术语模式 */
  setTermMode: (mode: 'theme' | 'plain') => void
}

interface StoreValue {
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

const StoreContext = createContext<StoreValue | null>(null)

/** 删除作品打卡时同步清理图片文件，避免留下孤儿文件 */
function removeImageFiles(paths: string[]): void {
  const api = window.babyAPI
  if (!api) return
  for (const path of paths) {
    if (path && !path.startsWith('data:')) void api.deleteWorkImage(path)
  }
}

/** 删除录屏记录时同步清理视频与封面文件 */
function removeRecordingFiles(recordings: Recording[]): void {
  const api = window.babyAPI
  if (!api) return
  for (const recording of recordings) {
    if (recording?.path) void api.deleteRecording(recording.path, recording.thumb)
  }
}

/** 用一张屏幕时间券自动创建计时 */
function buildRewardTimer(record: Redemption, settings: Settings): Timer {
  const device = record.device ?? '屏幕'
  return buildTimer({
    title: record.reward,
    emoji: deviceEmoji(device),
    minutes: Number(record.minutes) || 1,
    childId: record.childId,
    source: 'reward',
    createdBy: 'parent',
    action: settings.timer.autoOffTv && settings.timer.tvDeviceId ? 'turnOffTv' : 'none',
    device,
    redemptionId: record.id
  })
}

function hasRunningRewardTimer(data: AppData, childId: string, device: string): boolean {
  return (data.timers ?? []).some(
    (timer) =>
      timer.status === 'running' &&
      timer.source === 'reward' &&
      timer.childId === childId &&
      timer.device === device
  )
}

/** 用一份游戏时间券创建计时；不绑定设备，到点只提醒 */
function buildGameTimer(record: Redemption): Timer {
  return buildTimer({
    title: record.reward,
    emoji: gameEmoji(record.gameId),
    minutes: Number(record.minutes) || 1,
    childId: record.childId,
    source: 'reward',
    createdBy: 'parent',
    action: 'none',
    redemptionId: record.id
  })
}

function hasRunningGameTimer(data: AppData, childId: string): boolean {
  return (data.timers ?? []).some(
    (timer) =>
      timer.status === 'running' &&
      timer.source === 'reward' &&
      timer.childId === childId &&
      !!timer.redemptionId &&
      data.redemptions.some(
        (record) => record.id === timer.redemptionId && record.type === 'game'
      )
  )
}

/* 打卡后推进目标：规则已下沉到 lib/goals.ts，语音侧复用同一份 */

/** 由一条任务想法构造助手任务；可关联来源建议以形成闭环追溯 */
function buildTaskFromIdea(
  current: AppData,
  idea: { title: string; reason?: string; steps: string[]; schedule: TaskSchedule },
  sourceInsightId?: string
): AssistantTask {
  const at = nowISO()
  return {
    id: uid('task'),
    childId: current.activeChildId,
    title: idea.title.trim().slice(0, 40) || '新任务',
    description: idea.reason,
    kind: 'smart',
    status: 'active',
    schedule: idea.schedule,
    steps: (idea.steps.length > 0 ? idea.steps : ['完成一次'])
      .slice(0, 5)
      .map((title) => ({ id: uid('step'), title: title.slice(0, 40), done: false })),
    source: 'agent',
    sourceInsightId,
    tags: sourceInsightId ? ['AI 建议', '来自建议'] : ['AI 建议'],
    createdAt: at,
    updatedAt: at
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null)
  const [ready, setReady] = useState(false)
  const [celebration, setCelebration] = useState<Celebration | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [gameOpen, setGameOpen] = useState(false)
  const dataRef = useRef<AppData | null>(null)

  // 所有写入都先结算必打卡漏打，保证扣减/退回只发生一次
  const commit = useCallback((next: AppData) => {
    // 电脑端隐藏的孩子不在界面上，但数据必须原样保留，避免保存时被裁掉
    const hidden = (dataRef.current?.children ?? []).filter(
      (child) => !childShownOn(child, 'desktop')
    )
    const merged =
      hidden.length > 0
        ? {
            ...next,
            children: [
              ...next.children,
              ...hidden.filter((child) => !next.children.some((item) => item.id === child.id))
            ]
          }
        : next
    const settled = settleRequiredPenalties(merged)
    dataRef.current = settled.data
    setData(settled.data)
    if (settled.penalties.length > 0) {
      const total = settled.penalties.reduce((sum, item) => sum + Math.abs(item.amount), 0)
      setToast(`必打卡未完成 ${settled.penalties.length} 项，自动扣减 ${total} 枚勋章`)
    } else if (settled.refunds.length > 0) {
      const total = settled.refunds.reduce((sum, item) => sum + item.amount, 0)
      setToast(`补记打卡成功，退回 ${total} 枚勋章`)
    }
  }, [])

  useEffect(() => {
    let alive = true
    void (async () => {
      let initial: AppData
      try {
        window.babyAPI?.perfMark?.('renderer-data-load-start', Date.now())
        const stored = await loadData()
        // 启动耗时埋点：读库往返耗时（含主进程 IPC 与库初始化）
        window.babyAPI?.perfMark?.('renderer-data-loaded', Date.now())
        initial = stored ? normalizeData(stored) : createSeedData()
      } catch (error) {
        // 数据损坏时不能一直卡在加载页：退回空种子数据让界面先可用，再把错误报给主进程日志
        console.error('初始化数据失败，已退回默认数据', error)
        initial = createSeedData()
      }
      if (!alive) return
      const settled = settleAllowances(initial)
      // 老数据没有碎片状态时，先按孩子补一份默认状态，落库后开箱 / 装备才不会丢
      if (!Array.isArray(settled.data.fragmentStates) || settled.data.fragmentStates.length === 0) {
        settled.data.fragmentStates = (settled.data.children ?? []).map((child) =>
          createFragmentState(child.id, todayKey())
        )
      }
      // 启动时做一次全量勋章校准：收回数据变动后失效的勋章，补发历史周期/连续类漏发勋章
      const calibrated = calibrateBadges(settled.data)
      commit(calibrated.data)
      setReady(true)
      const notes: string[] = []
      if (settled.grants.length > 0) {
        notes.push(allowanceGrantMessage(settled.grants, initial.children))
      }
      const addedMedals = calibrated.added.reduce((sum, award) => sum + (award.medals ?? 1), 0)
      const revokedMedals = calibrated.revoked.reduce(
        (sum, award) => sum + (award.medals ?? 1),
        0
      )
      if (addedMedals > 0 || revokedMedals > 0) {
        notes.push(
          `勋章校准完成：补发 ${addedMedals} 枚${revokedMedals > 0 ? `，收回 ${revokedMedals} 枚` : ''}`
        )
      }
      if (notes.length > 0) setToast(notes.join('；'))
    })()
    return () => {
      alive = false
    }
  }, [commit])

  // 家庭空间：仅首次从米家房间自动导入一次，之后全端共用同一份清单（不再每次打开弹窗读米家）
  const roomsImported = useRef(false)
  useEffect(() => {
    if (!ready || roomsImported.current) return
    roomsImported.current = true
    const api = window.babyAPI
    if (!api?.miListHomes) return
    const current = dataRef.current
    if (!current) return
    if (normalizeHabitRooms(habitSettings(current).rooms).length > 0) return
    void api
      .miListHomes()
      .then((homes) => {
        const names: string[] = []
        for (const home of homes ?? []) {
          for (const room of home.rooms ?? []) names.push(room.name ?? '')
        }
        const rooms = normalizeHabitRooms(names)
        if (rooms.length === 0) return
        const latest = dataRef.current
        if (!latest) return
        const base = habitSettings(latest)
        // 期间用户可能已经手动加了空间，有则不再覆盖，避免自动导入把手工内容挤掉
        if (normalizeHabitRooms(base.rooms).length > 0) return
        commit({ ...latest, settings: { ...latest.settings, habit: { ...base, rooms } } })
      })
      .catch(() => {
        /* 未登录米家或网络异常：保持空，弹窗自动退回常用位置 */
      })
  }, [ready, commit])

  // 跨天或应用恢复可见时补结算漏打（当天不结算，次日生效）
  useEffect(() => {
    if (!ready) return
    let last = todayKey()
    const settleIfNewDay = () => {
      const today = todayKey()
      if (today === last) return
      last = today
      const current = dataRef.current
      if (!current) return
      const settled = settleAllowances(current, today)
      commit(settled.data)
      if (settled.grants.length > 0) {
        setToast(allowanceGrantMessage(settled.grants, settled.data.children))
      }
    }
    const handle = window.setInterval(settleIfNewDay, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') settleIfNewDay()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(handle)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ready, commit])

  useEffect(() => {
    if (!ready || !data) return
    const timer = window.setTimeout(() => {
      void saveData(data)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [data, ready])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  // 写库失败要让人看得见：静默失败等于悄悄丢数据（GB-001 的兜底提示）
  useEffect(() => {
    let lastAt = 0
    const onSaveFailed = (): void => {
      const now = Date.now()
      if (now - lastAt < 60_000) return
      lastAt = now
      setToast('保存到本地库失败，本次改动可能没有写入，请检查磁盘空间或重启应用')
    }
    window.addEventListener('growbuddy:save-failed', onSaveFailed)
    return () => window.removeEventListener('growbuddy:save-failed', onSaveFailed)
  }, [])

  // 主进程计时调度到点/临期时推送事件，这里同步数据并提示
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onTimer) return
    return api.onTimer((event) => {
      const current = dataRef.current
      if (!current) return
      const timer = (current.timers ?? []).find((item) => item.id === event.timerId)
      if (!timer) return
      if (event.phase === 'warn') {
        if (timer.warnedAt) return
        commit({
          ...current,
          timers: current.timers.map((item) =>
            item.id === event.timerId ? { ...item, warnedAt: nowISO() } : item
          )
        })
        playTimerWarningSound()
      } else {
        if (timer.status !== 'running') return
        commit({
          ...current,
          timers: current.timers.map((item) =>
            item.id === event.timerId
              ? {
                  ...item,
                  status: 'finished',
                  endedAt: nowISO(),
                  actionResult: event.actionResult,
                  actionError: event.actionError
                }
              : item
          )
        })
        playTimerEndSound()
      }
      setToast(event.message)
    })
  }, [commit])

  // 小爱播报没送达（未登录 / 没选音箱 / 超时或失败）时改用本地响铃，别让提醒静默失败
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onMiReminderFallback) return
    return api.onMiReminderFallback((event) => {
      playReminderSound()
      setToast(event.message)
    })
  }, [setToast])

  // 浏览器/Android 没有主进程调度，本地兜底检测到点
  useEffect(() => {
    if (isDesktop()) return
    const fired = new Set<string>()
    const tick = (): void => {
      const current = dataRef.current
      if (!current) return
      const expired = (current.timers ?? []).filter(
        (timer) => timer.status === 'running' && isTimerEnded(timer)
      )
      if (expired.length === 0) return
      const ids = new Set(expired.map((timer) => timer.id))
      commit({
        ...current,
        timers: current.timers.map((timer) =>
          ids.has(timer.id)
            ? {
                ...timer,
                status: 'finished',
                endedAt: nowISO(),
                actionResult: 'skipped'
              }
            : timer
        )
      })
      for (const timer of expired) {
        if (fired.has(timer.id)) continue
        fired.add(timer.id)
        playTimerEndSound()
        setToast(`「${timer.title}」时间到啦`)
      }
    }
    tick()
    const handle = window.setInterval(tick, 1000)
    return () => window.clearInterval(handle)
  }, [commit])

  const showToast = useCallback((message: string) => setToast(message), [])

  const saveMemory = useCallback(
    (input: {
      id?: string
      childId?: string
      kind: MemoryKind
      content: string
      tags?: string[]
      pinned?: boolean
    }) => {
      const current = dataRef.current
      const childId = input.childId ?? current?.activeChildId
      if (!current || !childId) return false
      const content = input.content.trim().slice(0, 80)
      if (!content) {
        setToast('先写一句要记住的内容吧')
        return false
      }
      const at = nowISO()
      const existing = input.id
        ? current.memories.find((memory) => memory.id === input.id)
        : undefined
      const memories: MemoryItem[] = existing
        ? current.memories.map((memory) =>
            memory.id === existing.id
              ? {
                  ...memory,
                  childId,
                  kind: input.kind,
                  content,
                  tags: (input.tags ?? memory.tags).slice(0, 6),
                  pinned: input.pinned ?? memory.pinned,
                  updatedAt: at
                }
              : memory
          )
        : [
            ...current.memories,
            {
              id: input.id ?? uid('mem'),
              childId,
              kind: input.kind,
              content,
              tags: (input.tags ?? []).slice(0, 6),
              confidence: 1,
              source: 'manual',
              evidence: ['家长手记'],
              pinned: input.pinned ?? true,
              status: 'active',
              createdAt: at,
              updatedAt: at,
              lastSeenAt: at
            }
          ]
      commit({ ...current, memories })
      setToast(existing ? '记忆已更新' : '记忆已添加')
      return true
    },
    [commit]
  )

  const archiveMemory = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        memories: current.memories.map((memory) =>
          memory.id === id
            ? { ...memory, status: 'archived' as const, updatedAt: nowISO() }
            : memory
        )
      })
      setToast('记忆已归档，不再参与 AI 决策')
    },
    [commit]
  )

  const deleteMemory = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        memories: current.memories.filter((memory) => memory.id !== id)
      })
      setToast('已撤销这条记忆')
    },
    [commit]
  )

  const pinMemory = useCallback(    (id: string, pinned: boolean) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        memories: current.memories.map((memory) =>
          memory.id === id ? { ...memory, pinned, updatedAt: nowISO() } : memory
        )
      })
    },
    [commit]
  )

  /** 助手（文字/语音共用执行器）算出的整份数据落库 */
  const applyData = useCallback(
    (next: AppData) => {
      commit(next)
    },
    [commit]
  )

  const saveAssistantTask = useCallback(
    (task: AssistantTask) => {
      const current = dataRef.current
      if (!current) return false
      const title = task.title.trim()
      if (!title) {
        setToast('请填写任务名称')
        return false
      }
      const next: AssistantTask = { ...task, title, updatedAt: nowISO() }
      const exists = current.assistantTasks.some((item) => item.id === task.id)
      commit({
        ...current,
        assistantTasks: exists
          ? current.assistantTasks.map((item) => (item.id === task.id ? next : item))
          : [...current.assistantTasks, next]
      })
      setToast(exists ? '任务已更新' : '任务已创建')
      return true
    },
    [commit]
  )

  const deleteAssistantTask = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      // 教练采纳的任务先写快照，再级联删除 task_runs，保证 7 日完成率仍可复算
      const withSnapshot = snapshotCoachTaskBeforeRemoval(current, id, nowISO())
      const coach = withSnapshot.settings.assistant.coach
      commit({
        ...withSnapshot,
        assistantTasks: withSnapshot.assistantTasks.filter((task) => task.id !== id),
        taskRuns: withSnapshot.taskRuns.filter((run) => run.taskId !== id),
        settings: {
          ...withSnapshot.settings,
          assistant: {
            ...withSnapshot.settings.assistant,
            coach: appendCoachStateEvent(coach, 'task_removed', nowISO(), id)
          }
        }
      })
      setToast('任务已删除，执行记录一并清理')
    },
    [commit]
  )

  const appendTaskRun = useCallback(
    (
      current: AppData,
      task: AssistantTask,
      status: TaskRun['status'],
      note?: string
    ): TaskRun[] => {
      const date = todayKey()
      const run: TaskRun = {
        id: uid('run'),
        taskId: task.id,
        childId: task.childId ?? current.activeChildId,
        date,
        at: nowISO(),
        status,
        note
      }
      return [...current.taskRuns, run]
    },
    []
  )

  const toggleTaskStep = useCallback(
    (taskId: string, stepId: string, done: boolean) => {
      const current = dataRef.current
      const task = current?.assistantTasks.find((item) => item.id === taskId)
      if (!current || !task) return
      const at = nowISO()
      const steps = taskStepsForDate(task, new Date()).map((step) =>
        step.id === stepId ? { ...step, done, doneAt: done ? at : undefined } : step
      )
      const allDone = steps.length > 0 && steps.every((step) => step.done)
      const taskRuns = allDone ? appendTaskRun(current, task, 'done') : current.taskRuns
      commit({
        ...current,
        taskRuns,
        assistantTasks: current.assistantTasks.map((item) =>
          item.id === taskId
            ? {
                ...item,
                steps,
                status:
                  item.schedule.type === 'once' ? (allDone ? 'done' as const : 'active' as const) : item.status,
                doneAt: item.schedule.type === 'once' ? (allDone ? at : undefined) : item.doneAt,
                lastRunAt: allDone ? at : item.lastRunAt,
                updatedAt: at
              }
            : item
        )
      })
      if (allDone) setToast(`「${task.title}」完成啦`)
    },
    [commit, appendTaskRun]
  )

  const recordTaskRun = useCallback(
    (taskId: string, status: TaskRun['status'], note?: string) => {
      const current = dataRef.current
      const task = current?.assistantTasks.find((item) => item.id === taskId)
      if (!current || !task) return
      const at = nowISO()
      commit({
        ...current,
        taskRuns: appendTaskRun(current, task, status, note),
        assistantTasks: current.assistantTasks.map((item) =>
          item.id === taskId
            ? {
                ...item,
                status:
                  item.schedule.type === 'once' && status === 'done' ? 'done' : item.status,
                doneAt:
                  item.schedule.type === 'once' && status === 'done' ? at : item.doneAt,
                lastRunAt: at,
                updatedAt: at
              }
            : item
        )
      })
      setToast(status === 'skipped' ? `「${task.title}」今天跳过` : `「${task.title}」已记录`)
    },
    [commit, appendTaskRun]
  )

  const adoptTaskIdea = useCallback(
    (idea: { title: string; reason?: string; steps: string[]; schedule: TaskSchedule }) => {
      const current = dataRef.current
      if (!current) return
      const task = buildTaskFromIdea(current, idea)
      commit({ ...current, assistantTasks: [...current.assistantTasks, task] })
      setToast(`已采纳任务「${task.title}」`)
      return task.id
    },
    [commit]
  )

  /** 把一条 AI 建议采纳为任务，并回写关联，形成「建议→采纳→完成」闭环 */
  const adoptInsightIdea = useCallback(
    (
      insightId: string,
      idea?: { title: string; reason?: string; steps: string[]; schedule: TaskSchedule }
    ) => {
      const current = dataRef.current
      if (!current) return
      const insight = current.insights.find((item) => item.id === insightId)
      if (!insight || insight.adoptedTaskId) return
      const source = insight.data as
        | { title?: string; reason?: string; steps?: string[]; schedule?: TaskSchedule }
        | undefined
      const resolved = idea ?? {
        title: source?.title ?? (insight.title.replace(/^任务建议：/, '').trim() || '跟进建议'),
        reason: source?.reason ?? insight.content,
        steps: source?.steps ?? [],
        schedule: source?.schedule ?? { type: 'once', date: todayKey(), time: '19:00' }
      }
      const task = buildTaskFromIdea(current, resolved, insight.id)
      commit({
        ...current,
        assistantTasks: [...current.assistantTasks, task],
        insights: current.insights.map((item) =>
          item.id === insight.id ? { ...item, adoptedTaskId: task.id, read: true } : item
        )
      })
      setToast(`已采纳为任务「${task.title}」`)
    },
    [commit]
  )

  const recordDigestResult = useCallback(
    (outcome: DigestOutcome) => {
      const current = dataRef.current
      if (!current) return
      const at = nowISO()
      const memories = mergeMemories(current.memories, outcome.childId, outcome.memories, at)
      const fresh: Insight[] = []
      const base = {
        childId: outcome.childId,
        date: outcome.date,
        at,
        read: false,
        dismissed: false,
        model: outcome.model
      }
      if (outcome.summary?.content) {
        fresh.push({
          ...base,
          id: uid('insight'),
          kind: 'habitSummary',
          audience: 'parent',
          title: outcome.summary.title || '成长小结',
          content: outcome.summary.content
        })
      }
      for (const suggestion of outcome.suggestions) {
        if (!suggestion.content) continue
        fresh.push({
          ...base,
          id: uid('insight'),
          kind: 'parentSuggestion',
          audience: 'parent',
          title: suggestion.title || '项目优化建议',
          content: suggestion.content,
          refId: suggestion.refId
        })
      }
      for (const idea of outcome.taskIdeas) {
        if (!idea.title) continue
        fresh.push({
          ...base,
          id: uid('insight'),
          kind: 'taskPlan',
          audience: 'parent',
          title: `任务建议：${idea.title}`,
          content: idea.reason || '由 AI 根据近期表现建议的家庭任务',
          data: {
            title: idea.title,
            reason: idea.reason,
            steps: idea.steps,
            schedule: idea.schedule
          }
        })
      }
      if (outcome.encouragement) {
        fresh.push({
          ...base,
          id: uid('insight'),
          kind: 'encouragement',
          audience: 'child',
          title: '小芽想对你说',
          content: outcome.encouragement
        })
      }
      // 降噪去重：未读同主题不叠加，家长向每日限量；同日同孩子的总结只留最新
      const filtered = filterFreshInsights(fresh, current.insights, {
        today: outcome.date,
        maxParentPerDay: 2
      })
      const keep = current.insights.filter((insight) => {
        if (insight.childId !== outcome.childId || insight.date !== outcome.date) return true
        if (insight.kind === 'habitSummary') return false
        return !filtered.some(
          (item) => item.kind === insight.kind && item.content === insight.content
        )
      })
      commit({ ...current, memories, insights: [...keep, ...filtered] })
    },
    [commit]
  )

  const saveInsight = useCallback(
    (insight: Insight) => {
      const current = dataRef.current
      if (!current) return
      const exists = current.insights.some((item) => item.id === insight.id)
      commit({
        ...current,
        insights: exists
          ? current.insights.map((item) => (item.id === insight.id ? insight : item))
          : [...current.insights, insight]
      })
    },
    [commit]
  )

  const dismissInsight = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        insights: current.insights.map((insight) =>
          insight.id === id ? { ...insight, dismissed: true, read: true } : insight
        )
      })
    },
    [commit]
  )

  const markInsightRead = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        insights: current.insights.map((insight) =>
          insight.id === id ? { ...insight, read: true } : insight
        )
      })
    },
    [commit]
  )

  const updateAssistantSettings = useCallback(
    (patch: Partial<AssistantSettings>) => {
      const current = dataRef.current
      if (!current) return
      const prev = current.settings.assistant
      let coach = patch.coach ?? prev.coach
      if (patch.enabled !== undefined && patch.enabled !== prev.enabled) {
        coach = appendCoachStateEvent(coach, patch.enabled ? 'assistant_on' : 'assistant_off', nowISO())
      }
      commit({
        ...current,
        settings: {
          ...current.settings,
          assistant: { ...prev, ...patch, coach }
        }
      })
    },
    [commit]
  )

  /** 教练总开关与通知开关：状态变更写 append-only 事件，与助手开关分开统计 */
  const updateCoachSettings = useCallback(
    (patch: Partial<CoachSettings>) => {
      const current = dataRef.current
      if (!current) return
      const prev = current.settings.assistant.coach
      const at = nowISO()
      let coach: CoachSettings = { ...prev, ...patch }
      if (patch.enabled !== undefined && patch.enabled !== prev.enabled) {
        coach = appendCoachStateEvent(coach, patch.enabled ? 'coach_on' : 'coach_off', at)
      }
      if (patch.notify !== undefined && patch.notify !== prev.notify) {
        coach = appendCoachStateEvent(coach, patch.notify ? 'notify_on' : 'notify_off', at)
      }
      commit({
        ...current,
        settings: {
          ...current.settings,
          assistant: { ...current.settings.assistant, coach }
        }
      })
    },
    [commit]
  )

  /** 保存一次评估生成的卡片：绕过 filterFreshInsights 的每日家长建议限量 */
  const saveCoachGenerations = useCallback(
    ({ generations, date, slot }: { generations: CoachGeneration[]; date: string; slot: string }) => {
      const current = dataRef.current
      if (!current) return []
      const at = nowISO()
      let coach = current.settings.assistant.coach
      const fresh: Insight[] = []
      for (const generation of generations) {
        const card: CoachCardData = { ...generation.card, createdAt: at }
        const childId = String(card.facts.childId)
        if (generation.modelCalls > 0) {
          coach = recordCoachMetric(coach, {
            date,
            trigger: card.trigger,
            childId,
            event: 'gen_call'
          })
        }
        if (generation.parseFail) {
          coach = recordCoachMetric(coach, {
            date,
            trigger: card.trigger,
            childId,
            event: 'gen_parse_fail'
          })
        }
        coach = recordCoachMetric(coach, {
          date,
          trigger: card.trigger,
          childId,
          event: generation.source === 'ai' ? 'gen_ok' : 'gen_fallback'
        })
        fresh.push({
          id: uid('insight'),
          childId,
          kind: 'parentSuggestion',
          audience: 'parent',
          title: `教练建议：${card.title}`,
          content: card.message,
          data: { coach: card },
          refId: card.trigger,
          date,
          at,
          read: false,
          dismissed: false
        })
      }
      coach = pruneCoachSettings(
        { ...coach, lastEvaluateSlot: `${date}|${slot}` },
        date
      )
      const freshIds = new Set(fresh.map((item) => item.id))
      // 同一孩子同一天只展示最新一张；已采纳的旧卡保留，避免丢掉 7 日完成率的关联与快照
      const kept = current.insights.filter((insight) => {
        const existing = coachDataOf(insight)
        if (!existing) return true
        if (insight.date !== date) return true
        if (existing.state === 'adopted') return true
        const sameChild = fresh.some((item) => item.childId === insight.childId)
        return !sameChild || freshIds.has(insight.id)
      })
      commit({
        ...current,
        insights: [...kept, ...fresh],
        settings: {
          ...current.settings,
          assistant: { ...current.settings.assistant, coach }
        }
      })
      return fresh.map((item) => item.id)
    },
    [commit]
  )

  const coachCardEvent = useCallback(
    (insightId: string, event: CoachCardEvent, via: CoachCardVia = 'card') => {
      const current = dataRef.current
      if (!current) return
      const insight = current.insights.find((item) => item.id === insightId)
      const existing = insight ? coachDataOf(insight) : null
      if (!current || !insight || !existing) return
      const at = nowISO()
      const childId = String(existing.facts.childId)
      // 曝光与打开按卡片去重；打开时若还没曝光过会一并补上，避免 M1 打开率 >100%
      const applied = applyCoachCardEvent(
        existing,
        event,
        at,
        event === 'snoozed' ? addDays(insight.date, 3) : undefined,
        via
      )
      if (!applied) return
      const card = applied.card
      let coach = current.settings.assistant.coach
      for (const happened of applied.counted) {
        coach = recordCoachMetric(coach, {
          date: insight.date,
          trigger: card.trigger,
          childId,
          event: happened
        })
      }
      commit({
        ...current,
        insights: current.insights.map((item) =>
          item.id === insightId
            ? {
                ...item,
                data: { ...(item.data as Record<string, unknown>), coach: card },
                read: event === 'opened' || event === 'snoozed' || event === 'dismissed'
              }
            : item
        ),
        settings: {
          ...current.settings,
          assistant: { ...current.settings.assistant, coach }
        }
      })
    },
    [commit]
  )

  const adoptCoachTask = useCallback(
    (insightId: string): string | null => {
      const current = dataRef.current
      if (!current) return null
      const insight = current.insights.find((item) => item.id === insightId)
      const card = insight ? coachDataOf(insight) : null
      if (!insight || !card) return null
      const childId = insight.childId
      if (!childId) return null
      const at = nowISO()
      const existing = current.assistantTasks.find(
        (task) =>
          task.childId === childId && task.title === card.action.title && task.status !== 'done'
      )
      let task: AssistantTask
      let reused = false
      if (existing) {
        task = existing
        reused = true
      } else {
        task = {
          ...buildTaskFromIdea(
            current,
            {
              title: card.action.title,
              reason: card.message,
              steps: card.action.steps,
              schedule: { type: 'once', date: todayKey(), time: card.action.time }
            },
            insight.id
          ),
          childId
        }
      }
      const nextCard: CoachCardData = {
        ...card,
        state: 'adopted',
        adoptedAt: at,
        adoptedTask: {
          id: task.id,
          title: task.title,
          createdAt: task.createdAt,
          adoptedAt: at
        }
      }
      const coach = recordCoachMetric(current.settings.assistant.coach, {
        date: insight.date,
        trigger: card.trigger,
        childId,
        event: 'adopted_task'
      })
      commit({
        ...current,
        assistantTasks: reused ? current.assistantTasks : [...current.assistantTasks, task],
        insights: current.insights.map((item) =>
          item.id === insightId
            ? {
                ...item,
                adoptedTaskId: task.id,
                read: true,
                data: { ...(item.data as Record<string, unknown>), coach: nextCard }
              }
            : item
        ),
        settings: {
          ...current.settings,
          assistant: { ...current.settings.assistant, coach }
        }
      })
      setToast(reused ? `已有同名任务「${task.title}」，已为你打开` : `已采纳为任务「${task.title}」`)
      // 复用旧任务时，采纳时间与任务创建时间可能偏差 >5 分钟，写日志便于复盘
      const drift = Math.abs(Date.parse(at) - Date.parse(task.createdAt))
      if (Number.isFinite(drift) && drift > 5 * 60 * 1000) {
        try {
          window.babyAPI?.coachLog?.('coach.card.adopted_task', {
            trigger: card.trigger,
            childId,
            taskId: task.id,
            deviatedMs: drift
          })
        } catch {
          // 日志失败不影响采纳
        }
      }
      return task.id
    },
    [commit]
  )

  const adoptCoachReminder = useCallback(
    (insightId: string): string | null => {
      const current = dataRef.current
      if (!current) return null
      const insight = current.insights.find((item) => item.id === insightId)
      const card = insight ? coachDataOf(insight) : null
      if (!insight || !card) return null
      const childId = insight.childId
      if (!childId) return null
      const at = nowISO()
      const reminder = {
        id: uid('rem'),
        title: card.action.title,
        emoji: '🌱',
        childId,
        times: [card.action.time],
        weekdays: null,
        channel: 'system' as const,
        enabled: true,
        createdAt: at
      }
      const nextCard: CoachCardData = {
        ...card,
        state: 'adopted',
        adoptedAt: at,
        adoptedReminder: {
          id: reminder.id,
          title: reminder.title,
          time: card.action.time,
          createdAt: at
        }
      }
      const coach = recordCoachMetric(current.settings.assistant.coach, {
        date: insight.date,
        trigger: card.trigger,
        childId,
        event: 'adopted_reminder'
      })
      commit({
        ...current,
        insights: current.insights.map((item) =>
          item.id === insightId
            ? {
                ...item,
                read: true,
                data: { ...(item.data as Record<string, unknown>), coach: nextCard }
              }
            : item
        ),
        settings: {
          ...current.settings,
          assistant: {
            ...current.settings.assistant,
            reminders: [...current.settings.assistant.reminders, reminder],
            coach
          }
        }
      })
      setToast(`已采纳为提醒「${reminder.title}」`)
      return reminder.id
    },
    [commit]
  )

  const undoCoachAdoption = useCallback(
    (insightId: string) => {
      const current = dataRef.current
      if (!current) return
      const insight = current.insights.find((item) => item.id === insightId)
      const card = insight ? coachDataOf(insight) : null
      if (!insight || !card) return
      const taskId = card.adoptedTask?.id
      const reminderId = card.adoptedReminder?.id
      const nextCard: CoachCardData = { ...card, state: 'opened' }
      delete nextCard.adoptedAt
      delete nextCard.adoptedTask
      delete nextCard.adoptedReminder
      let coach = current.settings.assistant.coach
      if (taskId) {
        coach = decrementCoachMetric(coach, {
          date: insight.date,
          trigger: card.trigger,
          childId: String(card.facts.childId),
          event: 'adopted_task'
        })
      }
      if (reminderId) {
        coach = decrementCoachMetric(coach, {
          date: insight.date,
          trigger: card.trigger,
          childId: String(card.facts.childId),
          event: 'adopted_reminder'
        })
      }
      commit({
        ...current,
        assistantTasks: taskId
          ? current.assistantTasks.filter((task) => task.id !== taskId)
          : current.assistantTasks,
        taskRuns: taskId
          ? current.taskRuns.filter((run) => run.taskId !== taskId)
          : current.taskRuns,
        insights: current.insights.map((item) =>
          item.id === insightId
            ? {
                ...item,
                adoptedTaskId: undefined,
                data: { ...(item.data as Record<string, unknown>), coach: nextCard }
              }
            : item
        ),
        settings: {
          ...current.settings,
          assistant: {
            ...current.settings.assistant,
            reminders: reminderId
              ? current.settings.assistant.reminders.filter((item) => item.id !== reminderId)
              : current.settings.assistant.reminders,
            coach
          }
        }
      })
      setToast('已撤销采纳')
    },
    [commit]
  )

  const recordCoachNotify = useCallback(
    (date: string, sent: boolean, reason?: string) => {
      const current = dataRef.current
      if (!current) return
      let coach = current.settings.assistant.coach
      coach = recordCoachMetric(coach, {
        date,
        event: sent ? 'notify_sent' : 'notify_suppressed'
      })
      coach = pruneCoachSettings(
        { ...coach, ...(sent ? { lastNotifyDate: date } : {}) },
        date
      )
      commit({
        ...current,
        settings: {
          ...current.settings,
          assistant: { ...current.settings.assistant, coach }
        }
      })
      void reason
    },
    [commit]
  )

  /** 通知发出后补 notifiedAt（只记第一次），供 M4 与曝光时间取较早者 */
  const markCoachNotified = useCallback(
    (insightId: string) => {
      const current = dataRef.current
      if (!current) return
      const insight = current.insights.find((item) => item.id === insightId)
      const card = insight ? coachDataOf(insight) : null
      if (!insight || !card || card.notifiedAt) return
      const at = nowISO()
      commit({
        ...current,
        insights: current.insights.map((item) =>
          item.id === insightId
            ? {
                ...item,
                data: {
                  ...(item.data as Record<string, unknown>),
                  coach: markCoachCardNotified(card, at)
                }
              }
            : item
        )
      })
    },
    [commit]
  )

  const updateAiSettings = useCallback(
    (patch: Partial<AiSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, ai: { ...current.settings.ai, ...patch } }
      })
    },
    [commit]
  )

  const markReminderFired = useCallback(
    (key: string) => {
      const current = dataRef.current
      if (!current) return
      const assistant = current.settings.assistant
      const fires = pruneFires({ ...assistant.reminderFires, [key]: nowISO() })
      commit({
        ...current,
        settings: { ...current.settings, assistant: { ...assistant, reminderFires: fires } }
      })
    },
    [commit]
  )

  const markDigestRun = useCallback(
    (scope: 'daily' | 'weekly', date: string) => {
      const current = dataRef.current
      if (!current) return
      const assistant = current.settings.assistant
      commit({
        ...current,
        settings: {
          ...current.settings,
          assistant: {
            ...assistant,
            lastDigestDate: scope === 'daily' ? date : assistant.lastDigestDate,
            lastWeeklyDigest: scope === 'weekly' ? weekKey(date) : assistant.lastWeeklyDigest
          }
        }
      })
    },
    [commit]
  )

  const childActivityBlocked = useCallback((settings: Settings) => {
    const restriction = childActivityRestriction(settings)
    if (!restriction) return false
    setToast(restriction)
    return true
  }, [])

  const checkin = useCallback(
    (activityId: string, date = todayKey(), by: 'child' | 'parent' = 'child') => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return
      const activity = current.activities.find((a) => a.id === activityId)
      if (!activity) return
      if (by === 'child' && childActivityBlocked(current.settings)) return
      const duplicate = current.checkins.some(
        (c) => c.childId === childId && c.activityId === activityId && c.date === date
      )
      if (duplicate) {
        setToast(date === todayKey() ? '这项今天已经打过卡啦～' : '这一天已经打过卡啦')
        return
      }

      const record: Checkin = {
        id: uid('chk'),
        childId,
        activityId,
        date,
        at: nowISO(),
        by
      }
      const withCheckin: AppData = { ...current, checkins: [...current.checkins, record] }
      const advanced = advanceBoundGoals(withCheckin, childId, activityId, date)
      const synced = syncAwards({ ...withCheckin, goals: advanced.goals })
      // 打卡驱动养成物成长（失败不阻断打卡主流程）
      let grownData = synced.data
      try {
        const growth = applyCheckinGrowth(synced.data, childId, EXP_PER_CHECKIN, date)
        grownData = growth.data
        if (growth.leveledUp.length > 0) {
          setToast(`${growth.leveledUp.map((p) => p.name).join('、')} 升级啦！`)
        }
      } catch (err) {
        console.error('养成物成长结算失败', err)
      }
      commit(grownData)

      const badgeRules = uniqueAwardRules(
        synced.newAwards.filter((award) => award.childId === childId),
        current.rules
      )

      if (by === 'child') {
        setCelebration({ activityName: activity.name, activityEmoji: activity.emoji, badgeRules })
        if (badgeRules.length > 0) {
          setToast(`获得新勋章：${badgeRules.map((r) => r.name).join('、')}`)
        }
        const doneCount = new Set(
          synced.data.checkins
            .filter((item) => item.childId === childId && item.date === date)
            .map((item) => item.activityId)
        ).size
        window.babyAPI?.miAnnounce({
          kind: 'checkin',
          childName: current.children.find((c) => c.id === childId)?.name ?? '宝贝',
          activityName: activity.name,
          doneCount,
          totalCount: current.activities.filter((item) => !item.archived).length,
          badges: badgeRules.map((rule) => rule.name)
        })
      } else {
        setToast(`已帮${current.children.find((c) => c.id === childId)?.name ?? '孩子'}打卡：${activity.name}`)
      }
      if (advanced.reachedNames.length > 0) {
        setToast(`目标「${advanced.reachedNames.join('、')}」进度满啦，可以标记完成！`)
      }
      logCheckinWrite(current, childId, activity.name, date, by)
    },
    [commit, childActivityBlocked]
  )

  const repairStreak = useCallback(() => {
    const current = dataRef.current
    const childId = current?.activeChildId
    if (!current || !childId) return false
    if (childActivityBlocked(current.settings)) return false
    const settings = resolveStreakRepairSettings(current.settings.checkin)
    if (!settings.enabled) {
      setToast('家长还没有开启勋章补签')
      return false
    }
    const plan = planStreakRepair(current, childId, todayKey(), settings)
    if (!plan) {
      setToast('现在没有可以补签的断点')
      return false
    }
    const { balance } = balanceOf(current, childId)
    if (balance < plan.totalMedals) {
      setToast(`勋章不够啦，补签需要 ${plan.totalMedals} 枚，现在只有 ${balance} 枚`)
      return false
    }

    const repaired = applyStreakRepair(current, childId, plan)
    const synced = syncAwards(repaired)
    commit(synced.data)
    const badgeRules = uniqueAwardRules(
      synced.newAwards.filter((award) => award.childId === childId),
      current.rules
    )
    setToast(
      badgeRules.length > 0
        ? `补签成功，连续打卡回来了！还获得新勋章：${badgeRules.map((rule) => rule.name).join('、')}`
        : plan.checkedToday
          ? `补签成功，连续打卡回到 ${plan.restoredStreak} 天`
          : `补签成功，连续打卡接上了！今天再打一个卡，就能到 ${plan.restoredStreak + 1} 天`
    )
    return true
  }, [commit, childActivityBlocked])

  const checkinWork = useCallback(
    (input: {
      activityId: string
      note: string
      images?: WorkImage[]
      date?: string
      by?: 'child' | 'parent'
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return false
      const activity = current.activities.find((a) => a.id === input.activityId)
      if (!activity) return false
      const note = input.note.trim().slice(0, 100)
      if (!note) {
        setToast('先写一句“今天做了什么”吧')
        return false
      }
      const date = input.date ?? todayKey()
      const by = input.by ?? 'child'
      if (by === 'child' && childActivityBlocked(current.settings)) return false
      const duplicate = current.checkins.some(
        (c) => c.childId === childId && c.activityId === input.activityId && c.date === date
      )
      if (duplicate) {
        setToast(date === todayKey() ? '这项今天已经打过卡啦～' : '这一天已经打过卡啦')
        return false
      }

      const record: Checkin = {
        id: uid('chk'),
        childId,
        activityId: input.activityId,
        date,
        at: nowISO(),
        by,
        note,
        images: input.images && input.images.length > 0 ? input.images.slice(0, 3) : undefined,
        shared: false
      }
      const withCheckin: AppData = { ...current, checkins: [...current.checkins, record] }
      const advanced = advanceBoundGoals(withCheckin, childId, input.activityId, date)
      const synced = syncAwards({ ...withCheckin, goals: advanced.goals })
      // 打卡驱动养成物成长（失败不阻断打卡主流程）
      let grownData = synced.data
      try {
        const growth = applyCheckinGrowth(synced.data, childId, EXP_PER_CHECKIN, date)
        grownData = growth.data
        if (growth.leveledUp.length > 0) {
          setToast(`${growth.leveledUp.map((p) => p.name).join('、')} 升级啦！`)
        }
      } catch (err) {
        console.error('养成物成长结算失败', err)
      }
      commit(grownData)

      const badgeRules = uniqueAwardRules(
        synced.newAwards.filter((award) => award.childId === childId),
        current.rules
      )

      if (by === 'child') {
        setCelebration({ activityName: activity.name, activityEmoji: activity.emoji, badgeRules })
        if (badgeRules.length > 0) {
          setToast(`获得新勋章：${badgeRules.map((r) => r.name).join('、')}`)
        }
        const doneCount = new Set(
          synced.data.checkins
            .filter((item) => item.childId === childId && item.date === date)
            .map((item) => item.activityId)
        ).size
        window.babyAPI?.miAnnounce({
          kind: 'checkin',
          childName: current.children.find((c) => c.id === childId)?.name ?? '宝贝',
          activityName: activity.name,
          doneCount,
          totalCount: current.activities.filter((item) => !item.archived).length,
          badges: badgeRules.map((rule) => rule.name)
        })
      } else {
        setToast(`已帮${current.children.find((c) => c.id === childId)?.name ?? '孩子'}记录作品：${activity.name}`)
      }
      if (advanced.reachedNames.length > 0) {
        setToast(`目标「${advanced.reachedNames.join('、')}」进度满啦，可以标记完成！`)
      }
      logCheckinWrite(current, childId, activity.name, date, by)
      return true
    },
    [commit, childActivityBlocked]
  )

  const deleteWorkCheckin = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = undoCheckinInData(current, id)
      if (!result) return
      if (result.removed.images?.length) {
        removeImageFiles(result.removed.images.map((image) => image.path))
      }
      commit(result.data)
      const revoked = result.revoked.length > 0
      setToast(
        `作品已删除，图片文件也一起清理了${revoked ? `，同步收回 ${result.revoked.length} 枚勋章` : ''}`
      )
    },
    [commit]
  )

  const addRecording = useCallback(
    (recording: Recording) => {
      const current = dataRef.current
      if (!current) return
      commit({ ...current, recordings: [...(current.recordings ?? []), recording] })
    },
    [commit]
  )

  const deleteRecording = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = (current.recordings ?? []).find((item) => item.id === id)
      if (!record) return
      removeRecordingFiles([record])
      commit({
        ...current,
        recordings: (current.recordings ?? []).filter((item) => item.id !== id)
      })
      setToast('视频已删除，文件也一起清理了')
    },
    [commit]
  )

  const shareRecording = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        recordings: (current.recordings ?? []).map((item) =>
          item.id === id ? { ...item, shared: true, sharedAt: nowISO() } : item
        )
      })
      setToast('已经展示给家人啦')
    },
    [commit]
  )

  const undoCheckin = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = undoCheckinInData(current, id)
      if (!result) return
      const { removed, rollbackGoals, revoked } = result
      if (removed.images?.length) removeImageFiles(removed.images.map((image) => image.path))
      commit(result.data)

      const activity = current.activities.find((a) => a.id === removed.activityId)
      const parts = [`已撤销打卡：${activity?.name ?? '项目'}`]
      if (rollbackGoals.length > 0) parts.push(`目标「${rollbackGoals.join('、')}」进度已回退`)
      if (revoked.length > 0) {
        const names = [
          ...new Set(
            revoked
              .map((award) => current.rules.find((rule) => rule.id === award.ruleId)?.name)
              .filter((name): name is string => Boolean(name))
          )
        ]
        parts.push(`已收回勋章：${names.join('、') || `${revoked.length} 枚`}`)
      }
      setToast(parts.join('；'))
    },
    [commit]
  )

  const addLedgerEntry = useCallback(
    (input: {
      direction: LedgerDirection
      amount: number
      note: string
      date?: string
      by?: 'child' | 'parent'
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return false
      const amount = Math.round(Number(input.amount) || 0)
      if (amount <= 0) {
        setToast('金额要大于 0 元哦')
        return false
      }
      const note = input.note.trim().slice(0, LEDGER_NOTE_LIMIT)
      if (!note) {
        setToast('写一句这笔钱是做什么的吧')
        return false
      }
      const date = input.date ?? todayKey()
      if (date > todayKey()) {
        setToast('不能记未来的账哦')
        return false
      }
      const by = input.by ?? 'child'
      if (by === 'child' && childActivityBlocked(current.settings)) return false
      const direction = input.direction
      const activity = findLedgerTriggerActivity(current.activities, direction)
      const duplicate = activity
        ? current.checkins.some(
            (item) =>
              item.childId === childId && item.activityId === activity.id && item.date === date
          )
        : false

      const record: LedgerEntry = {
        id: uid('ledger'),
        childId,
        direction,
        amount,
        note,
        date,
        at: nowISO(),
        by,
        activityId: activity?.id
      }

      let next: AppData = { ...current, ledger: [...(current.ledger ?? []), record] }
      let reachedGoals: string[] = []
      let newCheckin: Checkin | undefined

      if (activity && !duplicate) {
        newCheckin = {
          id: uid('chk'),
          childId,
          activityId: activity.id,
          date,
          at: nowISO(),
          by
        }
        record.checkinId = newCheckin.id
        next = { ...next, checkins: [...next.checkins, newCheckin] }
        const advanced = advanceBoundGoals(next, childId, activity.id, date)
        reachedGoals = advanced.reachedNames
        next = { ...next, goals: advanced.goals }
      }

      const synced = syncAwards(next)
      commit(synced.data)

      const badgeRules = uniqueAwardRules(
        synced.newAwards.filter((award) => award.childId === childId),
        current.rules
      )
      const label = LEDGER_DIRECTIONS[direction].label
      const childName = current.children.find((child) => child.id === childId)?.name ?? '孩子'

      if (by === 'child') {
        if (newCheckin && activity) {
          setCelebration({
            activityName: activity.name,
            activityEmoji: activity.emoji,
            badgeRules
          })
          setToast(
            badgeRules.length > 0
              ? `已记一笔${label}，完成「${activity.name}」打卡；获得新勋章：${badgeRules.map((rule) => rule.name).join('、')}`
              : `已记一笔${label}，完成「${activity.name}」打卡`
          )
          const doneCount = new Set(
            synced.data.checkins
              .filter((item) => item.childId === childId && item.date === date)
              .map((item) => item.activityId)
          ).size
          window.babyAPI?.miAnnounce({
            kind: 'checkin',
            childName: current.children.find((child) => child.id === childId)?.name ?? '宝贝',
            activityName: activity.name,
            doneCount,
            totalCount: current.activities.filter((item) => !item.archived).length,
            badges: badgeRules.map((rule) => rule.name)
          })
        } else if (badgeRules.length > 0) {
          setCelebration({ activityName: '记账本', activityEmoji: '💰', badgeRules })
          setToast(`已记一笔${label}；获得新勋章：${badgeRules.map((rule) => rule.name).join('、')}`)
        } else {
          setToast(
            activity
              ? `已记一笔${label}，今天「${activity.name}」已经打过卡啦`
              : `已记一笔${label}`
          )
        }
      } else {
        setToast(
          newCheckin && activity
            ? `已帮${childName}记一笔${label}，并完成「${activity.name}」打卡`
            : `已帮${childName}记一笔${label}`
        )
      }

      if (reachedGoals.length > 0) {
        setToast(`目标「${reachedGoals.join('、')}」进度满啦，可以标记完成！`)
      }
      return true
    },
    [commit, childActivityBlocked]
  )

  const undoLedgerEntry = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = (current.ledger ?? []).find((entry) => entry.id === id)
      if (!record) return

      let base = current
      let revoked: BadgeAward[] = []
      let checkinUndone = false
      const rollbackGoals: string[] = []

      if (record.checkinId) {
        const result = undoCheckinInData(base, record.checkinId)
        if (result) {
          base = result.data
          revoked = result.revoked
          checkinUndone = true
          rollbackGoals.push(...result.rollbackGoals)
        }
      }

      const withoutLedger: AppData = {
        ...base,
        ledger: (base.ledger ?? []).filter((entry) => entry.id !== id)
      }
      const checked = revokeUnsupportedAwards(withoutLedger)
      commit(checked.data)

      const seen = new Set<string>()
      const allRevoked = [...revoked, ...checked.revoked].filter((award) => {
        const key = `${award.ruleId}|${award.period ?? ''}|${award.level ?? 1}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })

      const parts = ['已删除这笔账']
      if (checkinUndone) parts.push('已同步撤销打卡')
      if (rollbackGoals.length > 0) parts.push(`目标「${rollbackGoals.join('、')}」进度已回退`)
      if (allRevoked.length > 0) {
        const names = [
          ...new Set(
            allRevoked
              .map((award) => current.rules.find((rule) => rule.id === award.ruleId)?.name)
              .filter((name): name is string => Boolean(name))
          )
        ]
        parts.push(`已收回勋章：${names.join('、') || `${allRevoked.length} 枚`}`)
      }
      setToast(parts.join('；'))
    },
    [commit]
  )

  const saveLedgerAllowance = useCallback(
    (input: {
      enabled: boolean
      period: AllowancePeriod
      amount: number
      requireStreak: boolean
      minRecords?: number
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return false
      const amount = Math.round(Number(input.amount) || 0)
      if (amount <= 0 || amount > 999999) {
        setToast('请输入 0.01 ~ 9999.99 之间的零花钱金额')
        return false
      }

      const previous = (current.ledgerAllowances ?? []).find((rule) => rule.childId === childId)
      // 首次启用、重新启用或切换周期时重新起算，避免补发历史周期
      const reset =
        !previous || !previous.enabled || previous.period !== input.period
      const today = todayKey()
      const minRecords = Math.min(
        7,
        Math.max(1, Math.round(Number(input.minRecords) || DEFAULT_ALLOWANCE_MIN_RECORDS))
      )
      const rule: LedgerAllowance = {
        id: previous?.id ?? uid('allowance'),
        childId,
        enabled: input.enabled,
        period: input.period,
        amount,
        requireStreak: input.period === 'weekly' ? input.requireStreak : false,
        minRecords: input.period === 'weekly' ? minRecords : undefined,
        startDate: reset ? today : previous.startDate,
        lastSettledPeriod: reset
          ? previousAllowancePeriod(input.period, allowancePeriodOf(input.period, today))
          : previous.lastSettledPeriod,
        lastEntryId: reset ? undefined : previous.lastEntryId,
        updatedAt: nowISO()
      }

      const others = (current.ledgerAllowances ?? []).filter((item) => item.childId !== childId)
      commit({ ...current, ledgerAllowances: [...others, rule] })
      setToast(
        input.enabled
          ? `已设置${ALLOWANCE_PERIOD_LABEL[input.period]}零花钱 ${formatMoneyCN(amount)}`
          : '已暂停零花钱自动发放'
      )
      return true
    },
    [commit]
  )

  const shareWork = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = current.checkins.find((c) => c.id === id)
      if (!record) return
      if (record.shared) {
        setToast('这个作品已经展示给家人啦')
        return
      }
      const next: AppData = {
        ...current,
        checkins: current.checkins.map((c) =>
          c.id === id ? { ...c, shared: true, sharedAt: nowISO() } : c
        )
      }
      const synced = syncAwards(next)
      commit(synced.data)
      const badgeRules = uniqueAwardRules(
        synced.newAwards.filter((award) => award.childId === record.childId),
        current.rules
      )
      setToast(
        badgeRules.length > 0
          ? `已展示给家人，获得新勋章：${badgeRules.map((r) => r.name).join('、')}`
          : '已把作品展示给家人，爸爸妈妈看到啦！'
      )
    },
    [commit]
  )

  const saveGrowthMoment = useCallback(
    (moment: GrowthMoment) => {
      const current = dataRef.current
      if (!current) return false
      if (!moment.title.trim()) {
        setToast('先写一句标题吧')
        return false
      }
      const moments = current.growthMoments ?? []
      const exists = moments.some((item) => item.id === moment.id)
      commit({
        ...current,
        growthMoments: exists
          ? moments.map((item) => (item.id === moment.id ? moment : item))
          : [...moments, moment]
      })
      setToast(exists ? '成长记录已更新' : '成长记录已保存')
      return true
    },
    [commit]
  )

  const deleteGrowthMoment = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const moment = (current.growthMoments ?? []).find((item) => item.id === id)
      if (moment?.images?.length) removeImageFiles(moment.images.map((image) => image.path))
      commit({
        ...current,
        growthMoments: (current.growthMoments ?? []).filter((item) => item.id !== id)
      })
      setToast('记录已删除')
    },
    [commit]
  )

  const saveGrowthMeasurement = useCallback(
    (measurement: GrowthMeasurement) => {
      const current = dataRef.current
      if (!current) return false
      if (!Number.isFinite(measurement.value)) {
        setToast('请填写有效的数值')
        return false
      }
      const list = current.growthMeasurements ?? []
      const exists = list.some((item) => item.id === measurement.id)
      commit({
        ...current,
        growthMeasurements: exists
          ? list.map((item) => (item.id === measurement.id ? measurement : item))
          : [...list, measurement]
      })
      setToast(exists ? '身体数据已更新' : '身体数据已保存')
      return true
    },
    [commit]
  )

  const deleteGrowthMeasurement = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const measurement = (current.growthMeasurements ?? []).find((item) => item.id === id)
      if (measurement?.images?.length) {
        removeImageFiles(measurement.images.map((image) => image.path))
      }
      commit({
        ...current,
        growthMeasurements: (current.growthMeasurements ?? []).filter((item) => item.id !== id)
      })
      setToast('身体数据已删除')
    },
    [commit]
  )

  const saveGrowthMetric = useCallback(
    (metric: GrowthMetric) => {
      const current = dataRef.current
      if (!current) return false
      if (BUILTIN_METRIC_IDS.has(metric.id)) {
        setToast('内置指标不需要重复添加')
        return false
      }
      if (!metric.label.trim() || !metric.unit.trim()) {
        setToast('请填写指标名称和单位')
        return false
      }
      const metrics = current.growthMetrics ?? []
      const exists = metrics.some((item) => item.id === metric.id)
      commit({
        ...current,
        growthMetrics: exists
          ? metrics.map((item) => (item.id === metric.id ? metric : item))
          : [...metrics, metric]
      })
      return true
    },
    [commit]
  )

  const deleteGrowthMetric = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      if (BUILTIN_METRIC_IDS.has(id)) {
        setToast('内置指标不能删除')
        return
      }
      const removed = (current.growthMeasurements ?? []).filter((item) => item.metricId === id)
      const imagePaths = removed.flatMap((item) => item.images?.map((image) => image.path) ?? [])
      if (imagePaths.length > 0) removeImageFiles(imagePaths)
      commit({
        ...current,
        growthMetrics: (current.growthMetrics ?? []).filter((item) => item.id !== id),
        growthMeasurements: (current.growthMeasurements ?? []).filter(
          (item) => item.metricId !== id
        )
      })
      setToast('指标与相关数据已删除')
    },
    [commit]
  )

  const saveStudyHomework = useCallback(
    (homework: StudyHomework) => {
      const current = dataRef.current
      if (!current) return false
      if (!homework.title.trim()) {
        setToast('请先填写作业标题')
        return false
      }
      const record: StudyHomework = { ...homework, updatedAt: nowISO() }
      const list = current.studyHomework ?? []
      const exists = list.some((item) => item.id === record.id)
      commit({
        ...current,
        studyHomework: exists
          ? list.map((item) => (item.id === record.id ? record : item))
          : [...list, record]
      })
      return true
    },
    [commit]
  )

  const deleteStudyHomework = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = (current.studyHomework ?? []).find((item) => item.id === id)
      const imagePaths = record
        ? [
            ...(record.assignedImages ?? []),
            ...(record.completedImages ?? []),
            ...(record.teacherImages ?? [])
          ].map((image) => image.path)
        : []
      if (imagePaths.length > 0) removeImageFiles(imagePaths)
      commit({
        ...current,
        studyHomework: (current.studyHomework ?? []).filter((item) => item.id !== id)
      })
      setToast('作业已删除')
    },
    [commit]
  )

  const saveStudyScore = useCallback(
    (score: StudyScore) => {
      const current = dataRef.current
      if (!current) return false
      if (!score.examName.trim()) {
        setToast('请先填写考试名称')
        return false
      }
      if (!(score.fullScore > 0) || score.score < 0 || score.score > score.fullScore) {
        setToast('请检查得分与满分')
        return false
      }
      const record: StudyScore = { ...score, updatedAt: nowISO() }
      const list = current.studyScores ?? []
      const exists = list.some((item) => item.id === record.id)
      commit({
        ...current,
        studyScores: exists
          ? list.map((item) => (item.id === record.id ? record : item))
          : [...list, record]
      })
      return true
    },
    [commit]
  )

  const deleteStudyScore = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = (current.studyScores ?? []).find((item) => item.id === id)
      const imagePaths = (record?.images ?? []).map((image) => image.path)
      if (imagePaths.length > 0) removeImageFiles(imagePaths)
      commit({
        ...current,
        studyScores: (current.studyScores ?? []).filter((item) => item.id !== id)
      })
      setToast('成绩已删除')
    },
    [commit]
  )

  const reviewStudyKnowledge = useCallback(
    (input: {
      childId: string
      subject: string
      name: string
      rating: StudyRating
      at?: string
    }) => {
      const current = dataRef.current
      if (!current) return
      const name = input.name.trim().slice(0, 16)
      if (!input.childId || !input.subject.trim() || !name) return
      const list = current.studyKnowledge ?? []
      const existing = list.find(
        (item) =>
          item.childId === input.childId &&
          item.subject === input.subject &&
          item.name === name
      )
      const next = reviewKnowledgeCard({
        existing,
        childId: input.childId,
        subject: input.subject,
        name,
        rating: input.rating,
        at: input.at
      })
      commit({
        ...current,
        studyKnowledge: existing
          ? list.map((item) => (item.id === next.id ? next : item))
          : [...list, next]
      })
    },
    [commit]
  )

  const addChild = useCallback(
    (input: {
      name: string
      avatar: string
      color: string
      photo?: string
      birthday?: string
      grade?: Child['grade']
      stage?: Child['stage']
      channels?: Child['channels']
    }) => {
      const current = dataRef.current
      if (!current) return
      const child: Child = { id: uid('child'), createdAt: nowISO(), ...input }
      commit({ ...current, children: [...current.children, child], activeChildId: child.id })
      setToast(`欢迎${child.name}加入！`)
    },
    [commit]
  )

  const updateChild = useCallback(
    (id: string, patch: Partial<Child>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        children: current.children.map((c) => (c.id === id ? { ...c, ...patch } : c))
      })
    },
    [commit]
  )

  const switchChild = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({ ...current, activeChildId: id })
    },
    [commit]
  )

  const deleteChild = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const child = current.children.find((c) => c.id === id)
      if (!child) return
      const imagePaths = [
        ...current.checkins
          .filter((c) => c.childId === id)
          .flatMap((c) => c.images?.map((image) => image.path) ?? []),
        ...(current.growthMoments ?? [])
          .filter((item) => item.childId === id)
          .flatMap((item) => item.images?.map((image) => image.path) ?? []),
        ...(current.growthMeasurements ?? [])
          .filter((item) => item.childId === id)
          .flatMap((item) => item.images?.map((image) => image.path) ?? []),
        ...(current.studyHomework ?? [])
          .filter((item) => item.childId === id)
          .flatMap((item) => [
            ...(item.assignedImages ?? []),
            ...(item.completedImages ?? []),
            ...(item.teacherImages ?? [])
          ].map((image) => image.path)),
        ...(current.studyScores ?? [])
          .filter((item) => item.childId === id)
          .flatMap((item) => item.images?.map((image) => image.path) ?? [])
      ]
      removeImageFiles(imagePaths)
      const childRecordings = (current.recordings ?? []).filter((item) => item.childId === id)
      removeRecordingFiles(childRecordings)
      // 级联清理全部按 childId 归属的集合（GB-007：补齐 pets/习惯/养成物等漏删项）
      commit(purgeChildData(current, id))
      setToast(
        `已删除${child.name}的档案，相关打卡、目标、勋章、养成物、习惯和兑换记录一并移除${
          imagePaths.length > 0 ? '，作品图片文件已清理' : ''
        }`
      )
      window.babyAPI?.logEvent?.('warn', `删除孩子档案：${child.name}（${child.id}）`)
    },
    [commit]
  )

  const saveActivity = useCallback(
    (activity: Activity) => {
      const current = dataRef.current
      if (!current) return
      const exists = current.activities.some((a) => a.id === activity.id)
      const previous = current.activities.find((a) => a.id === activity.id)
      const required = Boolean(activity.required)
      const nextActivity: Activity = {
        ...activity,
        required,
        requiredDays: required
          ? activity.requiredDays === 'school' || activity.requiredDays === 'holiday'
            ? activity.requiredDays
            : 'everyday'
          : undefined,
        penalty: required ? normalizePenalty(activity.penalty) : undefined,
        // 只在开启当天写入生效日，避免追溯开启前的历史
        requiredSince: required
          ? previous?.required && previous.requiredSince
            ? previous.requiredSince
            : todayKey()
          : undefined
      }
      const activities = exists
        ? current.activities.map((a) => (a.id === activity.id ? nextActivity : a))
        : [...current.activities, nextActivity]
      commit(syncAwards({ ...current, activities }).data)
      setToast(exists ? '项目已更新' : '新项目已添加')
    },
    [commit]
  )

  const archiveActivity = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        activities: current.activities.map((a) => (a.id === id ? { ...a, archived: true } : a))
      })
      setToast('项目已删除，历史记录仍然保留')
    },
    [commit]
  )

  const applyHabitTemplate = useCallback(
    (selectedKeys: string[]) => {
      const current = dataRef.current
      if (!current) return
      if (selectedKeys.length === 0) {
        setToast('请先选择要添加的打卡项目')
        return
      }
      const merged = mergeHabitTemplate(current, selectedKeys)
      commit(
        syncAwards({
          ...current,
          activities: merged.activities,
          rules: merged.rules
        }).data
      )
      const summary = [
        merged.addedActivities > 0 ? `新增 ${merged.addedActivities} 个项目` : '',
        merged.restoredActivities > 0 ? `恢复 ${merged.restoredActivities} 个项目` : '',
        merged.addedRules > 0 ? `新增 ${merged.addedRules} 条勋章规则` : '',
        merged.upgradedRules > 0 ? `${merged.upgradedRules} 条勋章补上第 4 级` : ''
      ].filter(Boolean)
      setToast(summary.length > 0 ? `模板已套用：${summary.join('，')}` : '所选项目和勋章已存在，未重复添加')
    },
    [commit]
  )

  const restartBadge = useCallback(
    (ruleId: string, childId: string) => {
      const current = dataRef.current
      if (!current) return
      const result = restartBadgeRound(current, childId, ruleId)
      if (!result) {
        setToast('该勋章还没有满级，暂时不能重新开始')
        return
      }
      commit(syncAwards(result.data).data)
      const child = current.children.find((item) => item.id === childId)
      setToast(
        `${child?.name ?? '孩子'}已开启第 ${result.round} 轮，保留 ${result.preserved} 枚已得勋章`
      )
    },
    [commit]
  )

  const saveGoal = useCallback(
    (goal: Goal, badge?: { name: string; emoji: string }) => {
      const current = dataRef.current
      if (!current) return
      const exists = current.goals.some((item) => item.id === goal.id)
      const goals = exists ? current.goals.map((item) => (item.id === goal.id ? goal : item)) : [...current.goals, goal]

      let rules = current.rules
      if (goal.badgeRuleId) {
        const rule: BadgeRule = {
          id: goal.badgeRuleId,
          name: badge?.name?.trim() || `${goal.name}达成`,
          emoji: badge?.emoji?.trim() || '🏆',
          description: `完成目标：${goal.name}`,
          type: 'goalDone',
          goalId: goal.id,
          threshold: 1,
          tier: 'gold',
          enabled: true
        }
        rules = rules.some((item) => item.id === goal.badgeRuleId)
          ? rules.map((item) => (item.id === goal.badgeRuleId ? { ...item, ...rule } : item))
          : [...rules, rule]
      } else {
        // 关闭专属勋章：移除该目标生成的规则
        const removed = new Set(rules.filter((item) => item.type === 'goalDone' && item.goalId === goal.id).map((item) => item.id))
        if (removed.size > 0) rules = rules.filter((item) => !removed.has(item.id))
      }

      commit(syncAwards({ ...current, goals, rules }).data)
      setToast(exists ? '目标已更新' : '新目标已添加')
    },
    [commit]
  )

  const addGoals = useCallback(
    (goals: Goal[]) => {
      const current = dataRef.current
      if (!current || goals.length === 0) return
      commit({ ...current, goals: [...current.goals, ...goals] })
      setToast(`已添加 ${goals.length} 个常用目标`)
    },
    [commit]
  )

  const deleteGoal = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const goal = current.goals.find((item) => item.id === id)
      if (!goal) return
      const removedRuleIds = new Set(
        current.rules.filter((rule) => rule.type === 'goalDone' && rule.goalId === id).map((rule) => rule.id)
      )
      commit({
        ...current,
        goals: current.goals.filter((item) => item.id !== id),
        rules: current.rules.filter((rule) => !removedRuleIds.has(rule.id)),
        awards: current.awards.filter((award) => !removedRuleIds.has(award.ruleId))
      })
      setToast(`目标「${goal.name}」已删除`)
    },
    [commit]
  )

  const addGoalProgress = useCallback(
    (id: string, options: { amount?: number; note?: string; by?: 'child' | 'parent' } = {}) => {
      const current = dataRef.current
      const goal = current?.goals.find((item) => item.id === id)
      if (!current || !goal) return false
      if (goal.status !== 'active') {
        setToast('这个目标已经结束啦')
        return false
      }
      const by = options.by ?? 'child'
      if (by === 'child' && childActivityBlocked(current.settings)) return false
      const advanced = pushGoalProgress(goal, options.amount ?? 1, {
        note: options.note,
        by
      })
      if (!advanced) {
        setToast('进度已经满格，可以标记完成啦')
        return false
      }
      commit({
        ...current,
        goals: current.goals.map((item) => (item.id === id ? advanced.goal : item))
      })
      setToast(
        advanced.reached
          ? `「${goal.name}」进度满啦，可以标记完成！`
          : `「${goal.name}」+${advanced.delta} ${goal.unit}，现在 ${advanced.goal.progress}/${goal.target}`
      )
      return true
    },
    [commit, childActivityBlocked]
  )

  const completeGoal = useCallback(
    (id: string, by: 'child' | 'parent' = 'child') => {
      const current = dataRef.current
      const goal = current?.goals.find((item) => item.id === id)
      if (!current || !goal) return false
      if (goal.status !== 'active') {
        setToast('这个目标已经结束啦')
        return false
      }
      if (goal.progress < goal.target) {
        setToast(`还差 ${goal.target - goal.progress} ${goal.unit}，继续加油！`)
        return false
      }
      if (by === 'child' && childActivityBlocked(current.settings)) return false
      const at = nowISO()
      const goals = current.goals.map((item) =>
        item.id === id ? { ...item, status: 'done' as const, completedAt: at, updatedAt: at } : item
      )
      const rules = goal.badgeRuleId
        ? current.rules.map((rule) => (rule.id === goal.badgeRuleId ? { ...rule, enabled: true } : rule))
        : current.rules
      const synced = syncAwards({ ...current, goals, rules })
      commit(synced.data)

      const badgeRules = uniqueAwardRules(
        synced.newAwards.filter((award) => award.childId === goal.childId),
        rules
      )

      if (by === 'child') {
        setCelebration({ activityName: goal.name, activityEmoji: '🎯', badgeRules, kind: 'goal' })
        window.babyAPI?.miAnnounce({
          kind: 'goal',
          childName: current.children.find((child) => child.id === goal.childId)?.name ?? '宝贝',
          goalName: goal.name
        })
      }
      setToast(
        badgeRules.length > 0
          ? `目标达成！获得新勋章：${badgeRules.map((rule) => rule.name).join('、')}`
          : `目标「${goal.name}」达成啦！`
      )
      return true
    },
    [commit, childActivityBlocked]
  )

  const abandonGoal = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const goal = current.goals.find((item) => item.id === id)
      if (!goal || goal.status !== 'active') {
        setToast('这个目标已经结束啦')
        return
      }
      const at = nowISO()
      commit({
        ...current,
        goals: current.goals.map((item) =>
          item.id === id ? { ...item, status: 'abandoned' as const, abandonedAt: at, updatedAt: at } : item
        )
      })
      setToast(`已放弃「${goal.name}」，记录保留在「目标管理」里`)
    },
    [commit]
  )

  const saveRule = useCallback(
    (rule: BadgeRule) => {
      const current = dataRef.current
      if (!current) return
      const exists = current.rules.some((r) => r.id === rule.id)
      const rules = exists ? current.rules.map((r) => (r.id === rule.id ? rule : r)) : [...current.rules, rule]
      commit(syncAwards({ ...current, rules }).data)
      setToast(exists ? '勋章规则已更新' : '新勋章已添加')
    },
    [commit]
  )

  const deleteRule = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({ ...current, rules: current.rules.filter((r) => r.id !== id) })
      setToast('勋章规则已删除')
    },
    [commit]
  )

  const saveReward = useCallback(
    (reward: Reward) => {
      const current = dataRef.current
      if (!current) return
      const exists = current.rewards.some((item) => item.id === reward.id)
      const rewards = exists
        ? current.rewards.map((item) => (item.id === reward.id ? reward : item))
        : [...current.rewards, reward]
      commit({ ...current, rewards })
      setToast(exists ? '奖励已更新' : '新奖励已添加')
    },
    [commit]
  )

  const archiveReward = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        rewards: current.rewards.map((item) => (item.id === id ? { ...item, archived: true } : item))
      })
      setToast('奖励已删除，历史兑换记录仍然保留')
    },
    [commit]
  )

  const redeem = useCallback(
    (input: {
      reward: string
      cost: number
      note?: string
      date?: string
      type?: RewardType
      device?: string
      minutes?: number
      gameId?: string
      playMode?: GamePlayMode
      plays?: number
      startNow?: boolean
      rewardId?: string
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return null
      const { balance } = balanceOf(current, childId)
      const cost = Math.round(Number(input.cost) || 0)
      if (cost <= 0) {
        setToast('兑换所需勋章要大于 0 哦')
        return null
      }
      if (cost > balance) {
        setToast(`勋章不够啦，还差 ${cost - balance} 枚`)
        return null
      }
      const type: RewardType = input.type ?? 'item'
      const device = input.device?.trim()
      const minutes = Math.round(Number(input.minutes) || 0)
      if (type === 'screen' && (!device || minutes <= 0)) {
        setToast('请填写屏幕时间的设备和分钟数')
        return null
      }
      const gameMeta = type === 'game' ? getGameMeta(input.gameId) : undefined
      if (type === 'game' && !gameMeta) {
        setToast('请选择要兑换的内置游戏')
        return null
      }
      const playMode: GamePlayMode = input.playMode === 'rounds' ? 'rounds' : 'time'
      const gameMinutes =
        type === 'game' && playMode === 'time' ? clampGameMinutes(input.minutes) : 0
      const gamePlays =
        type === 'game' && playMode === 'rounds' ? clampGamePlays(input.plays) : 0
      const startNow = (type === 'screen' || type === 'game') && input.startNow !== false
      if (startNow && type === 'screen' && device && hasRunningRewardTimer(current, childId, device)) {
        setToast(`${device}还在计时中，先结束这次再兑换吧`)
        return null
      }
      if (startNow && type === 'game' && playMode === 'time' && hasRunningGameTimer(current, childId)) {
        setToast('还有游戏正在计时，先结束这次再兑换吧')
        return null
      }
      // 库存校验与扣减：仅当关联了奖励库条目且库存为有限数时生效
      const rewardId = input.rewardId
      const today = todayKey()
      const linkedReward = rewardId ? current.rewards.find((item) => item.id === rewardId) : undefined
      if (linkedReward && isRewardSeasonBlocked(linkedReward, today)) {
        const months = (linkedReward.allowedMonths ?? [])
          .map((m) => `${m}月`)
          .join('、')
        setToast(`「${linkedReward.name}」仅 ${months} 可兑换`)
        return null
      }
      if (linkedReward && isRewardDayBlocked(linkedReward, current.settings, today)) {
        setToast(
          `「${linkedReward.name}」仅${linkedReward.allowedDays === 'rest' ? '节假日' : '工作日'}可兑换`
        )
        return null
      }
      if (linkedReward && isRewardSoldOut(linkedReward, today)) {
        setToast('这个奖励已经兑完啦')
        return null
      }
      const frequencyBlock = linkedReward
        ? redeemFrequencyBlock(
            linkedReward,
            current.redemptions,
            today,
            childId,
            current.settings
          )
        : null
      if (frequencyBlock && linkedReward) {
        setToast(`「${linkedReward.name}」${frequencyBlock.message}`)
        return null
      }
      const consumed =
        type === 'screen'
          ? startNow
          : type === 'game'
            ? playMode === 'time' && startNow
            : true
      const record: Redemption = {
        id: uid('redeem'),
        childId,
        reward: input.reward,
        cost,
        note: input.note,
        date: input.date ?? today,
        at: nowISO(),
        rewardId,
        type,
        device: type === 'screen' ? device : undefined,
        minutes:
          type === 'screen'
            ? minutes
            : type === 'game' && playMode === 'time'
              ? gameMinutes
              : undefined,
        gameId: type === 'game' ? gameMeta?.id : undefined,
        playMode: type === 'game' ? playMode : undefined,
        plays: type === 'game' && playMode === 'rounds' ? gamePlays : undefined,
        playsUsed: type === 'game' && playMode === 'rounds' ? 0 : undefined,
        used: consumed,
        usedAt: consumed ? nowISO() : undefined
      }
      let timers = current.timers
      if (type === 'screen' && startNow) {
        timers = [...timers, buildRewardTimer(record, current.settings)]
      }
      if (type === 'game' && playMode === 'time' && startNow) {
        timers = [...timers, buildGameTimer(record)]
      }
      const rewards = rewardId ? redeemStock(current.rewards, rewardId, today) : current.rewards
      commit({ ...current, redemptions: [...current.redemptions, record], timers, rewards })
      setToast(
        type === 'screen'
          ? startNow
            ? `已兑换「${input.reward}」：${device} ${minutes} 分钟，计时开始！`
            : `已兑换「${input.reward}」：${device} ${minutes} 分钟，可稍后开始`
          : type === 'game'
            ? playMode === 'rounds'
              ? `已兑换「${input.reward}」：${gamePlays} 局，去玩吧`
              : startNow
                ? `已兑换「${input.reward}」：${gameMinutes} 分钟，开始游戏！`
                : `已兑换「${input.reward}」：${gameMinutes} 分钟，可稍后开始`
            : `兑换成功：${input.reward}`
      )
      window.babyAPI?.miAnnounce({
        kind: 'redeem',
        childName: current.children.find((child) => child.id === childId)?.name ?? '宝贝',
        rewardName: input.reward,
        cost
      })
      return record.id
    },
    [commit]
  )

  const useVoucher = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = current.redemptions.find((r) => r.id === id)
      if (!record || record.type !== 'screen' || record.used) return
      const device = record.device ?? '屏幕'
      if (hasRunningRewardTimer(current, record.childId, device)) {
        setToast(`${device}还在计时中，先结束这次再用吧`)
        return
      }
      const timer = buildRewardTimer(record, current.settings)
      commit({
        ...current,
        redemptions: current.redemptions.map((r) =>
          r.id === id ? { ...r, used: true, usedAt: nowISO() } : r
        ),
        timers: [...current.timers, timer]
      })
      setToast(`${device} ${timer.minutes} 分钟开始计时啦，到点会提醒你`)
    },
    [commit]
  )

  const startGame = useCallback(
    (id: string): boolean => {
      const current = dataRef.current
      if (!current) return false
      const record = current.redemptions.find((item) => item.id === id)
      if (!record || record.type !== 'game') return false
      if (record.playMode === 'rounds') {
        const total = Math.max(1, record.plays ?? 1)
        const played = Math.max(0, record.playsUsed ?? 0)
        if (played >= total) {
          setToast('这次游戏局数已经用完了')
          return false
        }
        return true
      }
      const running = current.timers.some(
        (timer) => timer.redemptionId === id && timer.status === 'running'
      )
      if (running) return true
      if (record.used) {
        setToast('这次游戏时间已经用完了')
        return false
      }
      if (hasRunningGameTimer(current, record.childId)) {
        setToast('还有游戏正在计时，先结束这次再开始吧')
        return false
      }
      const timer = buildGameTimer(record)
      commit({
        ...current,
        redemptions: current.redemptions.map((item) =>
          item.id === id ? { ...item, used: true, usedAt: nowISO() } : item
        ),
        timers: [...current.timers, timer]
      })
      setToast(`游戏时间 ${timer.minutes} 分钟开始啦，到点会提醒你`)
      return true
    },
    [commit]
  )

  const recordGameRound = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = current.redemptions.find((item) => item.id === id)
      if (!record || record.type !== 'game' || record.playMode !== 'rounds') return
      const total = Math.max(1, record.plays ?? 1)
      const played = Math.max(0, record.playsUsed ?? 0)
      if (played >= total) return
      const next = played + 1
      const finished = next >= total
      commit({
        ...current,
        redemptions: current.redemptions.map((item) =>
          item.id === id
            ? {
                ...item,
                playsUsed: next,
                used: finished ? true : item.used,
                usedAt: finished ? nowISO() : item.usedAt
              }
            : item
        )
      })
      setToast(finished ? '这次游戏局数用完了' : `还剩 ${total - next} 局`)
    },
    [commit]
  )

  const addTimer = useCallback(
    (input: NewTimerInput): boolean => {
      const current = dataRef.current
      if (!current) return false
      const title = input.title.trim()
      const minutes = Math.round(Number(input.minutes) || 0)
      if (!title) {
        setToast('请填写计时器名称')
        return false
      }
      if (minutes <= 0) {
        setToast('计时时长需要大于 0 分钟')
        return false
      }
      const timer = buildTimer({
        ...input,
        title,
        minutes,
        childId: input.childId ?? current.activeChildId
      })
      commit({ ...current, timers: [...current.timers, timer] })
      setToast(`「${timer.title}」计时开始，到点会提醒你`)
      return true
    },
    [commit]
  )

  const stopTimer = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const timer = current.timers.find((item) => item.id === id)
      if (!timer || timer.status !== 'running') return
      commit({
        ...current,
        timers: current.timers.map((item) =>
          item.id === id ? { ...item, status: 'stopped' as const, endedAt: nowISO() } : item
        )
      })
      setToast(`已结束「${timer.title}」计时`)
    },
    [commit]
  )

  const ackTimer = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        timers: current.timers.filter((item) => item.id !== id)
      })
    },
    [commit]
  )

  const saveTimerPreset = useCallback(
    (input: {
      id?: string
      title: string
      emoji: string
      minutes: number
      action: TimerPreset['action']
    }): boolean => {
      const current = dataRef.current
      if (!current) return false
      const title = input.title.trim()
      const minutes = Math.round(Number(input.minutes) || 0)
      if (!title) {
        setToast('请填写场景名称')
        return false
      }
      if (minutes <= 0) {
        setToast('场景时长需要大于 0 分钟')
        return false
      }
      const preset: TimerPreset = {
        id: input.id ?? uid('preset'),
        title: title.slice(0, 20),
        emoji: input.emoji || '⏱️',
        minutes: Math.min(240, minutes),
        action: input.action
      }
      const exists = (current.timerPresets ?? []).some((item) => item.id === preset.id)
      commit({
        ...current,
        timerPresets: exists
          ? current.timerPresets.map((item) => (item.id === preset.id ? preset : item))
          : [...current.timerPresets, preset]
      })
      setToast(exists ? '快捷场景已更新' : '快捷场景已添加')
      return true
    },
    [commit]
  )

  const deleteTimerPreset = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        timerPresets: current.timerPresets.filter((item) => item.id !== id)
      })
      setToast('快捷场景已删除')
    },
    [commit]
  )

  const undoRedeem = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const record = current.redemptions.find((r) => r.id === id)
      if (!record) return
      if (record.type === 'screen' && record.used) {
        setToast('这张屏幕时间券已经用过了，不能撤销')
        return
      }
      if (record.type === 'game') {
        if ((record.playMode ?? 'time') === 'time' && record.used) {
          setToast('这次游戏已经开始了，不能撤销')
          return
        }
        const played = record.playsUsed ?? 0
        if (record.playMode === 'rounds' && played > 0) {
          setToast(`已经玩过 ${played} 局，不能撤销`)
          return
        }
      }
      // 若兑换关联了奖励库条目且库存为有限数，撤销时回补一次库存
      const rewards = record.rewardId
        ? restoreStock(current.rewards, record.rewardId, todayKey())
        : current.rewards
      // 撤销养成物领养时，级联移除对应宠物
      const pets =
        record.type === 'companion'
          ? (current.pets ?? []).filter((p) => p.redemptionId !== id)
          : current.pets
      commit({ ...current, redemptions: current.redemptions.filter((r) => r.id !== id), rewards, pets })
      setToast(`已撤销兑换「${record.reward}」，${record.cost} 枚勋章已退回`)
    },
    [commit]
  )

  const adoptCompanion = useCallback(
    (speciesId: string) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return null
      const species = getSpecies(speciesId)
      if (!species) {
        setToast('这个养成物不存在啦')
        return null
      }
      const { balance } = balanceOf(current, childId)
      if (species.cost > balance) {
        setToast(`勋章不够啦，还差 ${species.cost - balance} 枚`)
        return null
      }
      const today = todayKey()
      const redemptionId = uid('redeem')
      const redemption: Redemption = {
        id: redemptionId,
        childId,
        reward: `领养${species.name}`,
        cost: species.cost,
        date: today,
        at: nowISO(),
        type: 'companion',
        speciesId: species.id,
        used: true,
        usedAt: nowISO()
      }
      const pet: Pet = {
        id: uid('pet'),
        childId,
        speciesId: species.id,
        name: species.name,
        stageIndex: 0,
        exp: 0,
        mood: INITIAL_MOOD,
        careToday: 0,
        createdAt: nowISO(),
        redemptionId
      }
      commit({
        ...current,
        redemptions: [...current.redemptions, redemption],
        pets: [...(current.pets ?? []), pet]
      })
      setToast(`领养了${species.name}，到「养成」页看看它吧！`)
      return pet.id
    },
    [commit]
  )

  const carePet = useCallback(
    (petId: string, action: CareAction) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return
      const pets = current.pets ?? []
      const idx = pets.findIndex((p) => p.id === petId && p.childId === childId)
      if (idx < 0) return
      const today = todayKey()
      // 照顾前先结算跨天心情回落，保证显示与落库一致
      const settled = settlePetMood(pets[idx], today)
      const { pet: next, leveledUp } = applyCare(settled, action, today)
      const nextPets = pets.map((p, i) => (i === idx ? next : p))
      commit({ ...current, pets: nextPets })
      if (leveledUp) {
        const species = getSpecies(next.speciesId)
        const stageName = species?.stages[next.stageIndex]?.name ?? ''
        setToast(`${next.name} 升级到${stageName}啦！`)
      }
    },
    [commit]
  )

  const dismissPetEvolution = useCallback(
    (petId: string, stageIndex: number) => {
      const current = dataRef.current
      if (!current || !current.activeChildId) return
      const next = confirmEvolution(current, {
        petId,
        stageIndex,
        at: new Date().toISOString(),
        makeId: () => uid('memory')
      })
      if (next !== current) commit(next)
    },
    [commit]
  )

  const syncPetAdventures = useCallback(
    (petId?: string): PetMemory[] => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return []
      const result = settleChildAdventure(current, {
        childId,
        petId,
        date: todayKey(),
        at: new Date().toISOString(),
        makeId: () => uid('memory')
      })
      if (result.data !== current) commit(result.data)
      if (result.postcards.length > 0) {
        setToast('收到一张新的探险明信片，去「纪念册」看看吧')
      }
      return result.postcards
    },
    [commit]
  )

  const adjustMedals = useCallback(
    (input: { amount: number; reason: string }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return false
      const amount = Math.round(Number(input.amount) || 0)
      if (amount === 0) {
        setToast('调整数量不能为 0 枚')
        return false
      }
      const reason = input.reason.trim()
      if (!reason) {
        setToast('请填写调整原因')
        return false
      }
      const { balance } = balanceOf(current, childId)
      if (amount < 0 && Math.abs(amount) > balance) {
        setToast(`当前只有 ${balance} 枚勋章，最多扣减 ${balance} 枚`)
        return false
      }
      const record: MedalAdjustment = {
        id: uid('adjust'),
        childId,
        amount,
        reason,
        at: nowISO(),
        by: 'parent'
      }
      commit({ ...current, medalAdjustments: [...current.medalAdjustments, record] })
      setToast(
        amount > 0
          ? `已奖励 ${amount} 枚勋章，记录已保存`
          : `已扣减 ${Math.abs(amount)} 枚勋章，记录已保存`
      )
      return true
    },
    [commit]
  )

  /**
   * 习惯结算：只处理超时且仍在 pending_repair 的记录。
   * 放在渲染层跑（与必打卡 penalty 同一处），不新增主进程定时器；
   * 启动补跑 + 每分钟巡检，保证关掉窗口再打开也能补上。
   */
  const settleHabitsNow = useCallback(() => {
    const current = dataRef.current
    if (!current) return
    const excused = autoExcuseStaleDisputes(current)
    const settled = settleHabitObservations(excused.data)
    if (settled.outcomes.length === 0 && excused.data === current) return
    if (settled.outcomes.length > 0) {
      const deducted = settled.outcomes.filter((item) => item.deducted > 0)
      if (deducted.length > 0) {
        const total = deducted.reduce((sum, item) => sum + item.deducted, 0)
        setToast(`习惯提醒超时 ${deducted.length} 条，扣减 ${total} 枚勋章`)
      }
    }
    commit(settled.data)
  }, [commit])

  const habitReady = Boolean(data)
  useEffect(() => {
    if (!habitReady) return
    settleHabitsNow()
    const timer = window.setInterval(settleHabitsNow, 60 * 1000)
    return () => window.clearInterval(timer)
  }, [settleHabitsNow, habitReady])

  // 定位照按保留期清理：仍被记录引用的照片不删
  useEffect(() => {
    const api = window.babyAPI
    if (!data || !api?.pruneHabitPhotos) return
    const keep = (data.habitObservations ?? [])
      .map((item) => item.photoName)
      .filter((name): name is string => Boolean(name))
    // 过了保留期的照片即使记录还在引用也要删（手机上传的落在 works 目录，靠 drop 指名删除）
    const days = habitSettings(data).photoRetentionDays
    const limit = Date.now() - (days > 0 ? days : 1) * 24 * 60 * 60 * 1000
    const freshNames = new Set(
      (data.habitObservations ?? [])
        .filter((item) => item.photoName && new Date(item.at).getTime() >= limit)
        .map((item) => item.photoName as string)
    )
    const drop = (data.habitObservations ?? [])
      .filter(
        (item) =>
          item.photoName && new Date(item.at).getTime() < limit && !freshNames.has(item.photoName)
      )
      .map((item) => item.photoName as string)
    void api.pruneHabitPhotos(days, keep, drop)
  }, [data])

  // 投屏看板上的史诗进度：渲染层算好摘要推给主进程（不落库，不同步）
  useEffect(() => {
    if (!data) return
    const timer = window.setTimeout(() => {
      window.babyAPI?.pushTvEpicSummary?.(epicCastSummary(data))
    }, 400)
    return () => window.clearTimeout(timer)
  }, [data])

  const recordHabit = useCallback(
    (input: {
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
    }) => {
      const current = dataRef.current
      if (!current) return null
      if (!habitSettings(current).enabled) {
        setToast('习惯提醒已关闭，先去设置里打开')
        return null
      }
      const result = recordHabits(current, {
        childIds: input.childIds,
        ruleId: input.ruleId,
        kind: input.kind,
        title: input.title,
        expectedAction: input.expectedAction,
        weight: input.weight,
        sceneId: input.sceneId,
        location: input.location,
        note: input.note,
        photoName: input.photoName,
        source: input.source ?? 'desktop',
        at: input.at
      })
      if (result.created.length > 0) {
        // 文明瞬间累计到 20 次会解锁「文明小标兵」，这里顺手结算一次勋章
        const civilCreated = result.created.filter((item) => item.kind === 'civil')
        if (civilCreated.length > 0) {
          const synced = syncAwards(result.data)
          commit(synced.data)
          const badgeRules = uniqueAwardRules(
            synced.newAwards.filter((award) => award.childId === civilCreated[0].childId),
            current.rules
          )
          if (badgeRules.length > 0) {
            setToast(`获得新勋章：${badgeRules.map((rule) => rule.name).join('、')}`)
            setCelebration({ activityName: '文明瞬间', activityEmoji: '✨', badgeRules })
          }
        } else {
          commit(result.data)
        }
      }
      if (result.skipped.length > 0 && result.created.length === 0) {
        const reason = result.skipped[0].reason
        setToast(
          reason === 'daily_limit'
            ? '今天的习惯提醒已到上限，明天再记'
            : reason === 'duplicate'
              ? '30 分钟内刚记过同一条，先不重复扣'
              : '没有找到这个孩子'
        )
      } else if (result.created.length > 0) {
        const windowHours =
          (current.habitRules ?? []).find((rule) => rule.id === input.ruleId)?.repairWindowHours ?? 12
        setToast(
          result.created[0].kind === 'civil'
            ? '文明瞬间已记录，做得好就要被看见'
            : `已记录 ${result.created.length} 条，${windowHours} 小时内收拾好就不扣章`
        )
      }
      return result
    },
    [commit]
  )

  /** 统一处理"结果里有 reason"的动作，避免每个 action 重复写 toast */
  const runHabitAction = useCallback(
    (
      run: (data: AppData) => { data: AppData; reason?: string; adjustment?: MedalAdjustment },
      successText: string
    ) => {
      const current = dataRef.current
      if (!current) return
      const result = run(current)
      if (result.reason) {
        const text: Record<string, string> = {
          not_found: '这条记录已经不在了',
          invalid_status: '这条记录的状态已经变了，刷新后再看',
          outside_cooloff: '超过 30 分钟冷静期，不能再撤销了',
          makeup_window_over: '超过 7 天补修期，不能再退回了',
          makeup_quota_exhausted: '本周补修退回已满 3 次'
        }
        setToast(text[result.reason] ?? '操作没成功')
        return
      }
      commit(result.data)
      setToast(
        result.adjustment && result.adjustment.amount > 0
          ? `${successText}，退回 ${result.adjustment.amount} 枚勋章`
          : successText
      )
    },
    [commit]
  )

  const repairHabit = useCallback(
    (id: string, by: 'child' | 'parent' = 'parent') => {
      const current = dataRef.current
      if (!current) return
      const result =
        by === 'parent'
          ? confirmHabitRepair(current, id, 'parent', nowISO())
          : repairHabitByChild(current, id, nowISO())
      if (result.reason) return
      commit(result.data)
      setToast(by === 'parent' ? '已确认收拾好了，不扣章' : '已提交，等家长确认')
    },
    [commit]
  )

  const makeupHabit = useCallback(
    (id: string) => {
      runHabitAction((data) => repairExpiredHabit(data, id, nowISO()), '补修完成')
    },
    [runHabitAction]
  )

  const confirmHabitProof = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = confirmHabitRepair(current, id, 'child', nowISO())
      if (result.reason) return
      commit(result.data)
      setToast('已确认，这次不扣章')
    },
    [commit]
  )

  const rejectHabitProof = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = rejectHabitProofInData(current, id, nowISO())
      if (result.reason) return
      commit(result.data)
      setToast('已驳回，记录回到待修复')
    },
    [commit]
  )

  const requestHabitHelp = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = requestHabitHelpInData(current, id, nowISO())
      if (result.reason) return
      commit(result.data)
      setToast('已告诉家长"这个我弄不了"，先不扣章')
    },
    [commit]
  )

  const disputeHabit = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const result = disputeHabitInData(current, id, nowISO())
      if (result.reason) return
      commit(result.data)
      setToast('已提交申诉，等家长裁定')
    },
    [commit]
  )

  const resolveHabitDispute = useCallback(
    (id: string, decision: 'keep' | 'excuse') => {
      const current = dataRef.current
      if (!current) return
      const result = resolveHabitDisputeInData(current, id, decision, nowISO())
      if (result.reason) return
      commit(result.data)
      setToast(decision === 'keep' ? '已保留记录，继续修复' : '已免除，不算这次')
    },
    [commit]
  )

  const excuseHabit = useCallback(
    (id: string) => {
      runHabitAction((data) => excuseHabitInData(data, id, nowISO()), '已免除这次')
    },
    [runHabitAction]
  )

  const revokeHabit = useCallback(
    (id: string) => {
      runHabitAction((data) => revokeHabitInData(data, id, nowISO()), '已撤销这条记录')
    },
    [runHabitAction]
  )

  const revokeHabitBatch = useCallback(
    (batchId: string) => {
      const current = dataRef.current
      if (!current) return
      const result = revokeHabitBatchInData(current, batchId, nowISO())
      if (result.revoked.length === 0) {
        setToast(result.blocked.length > 0 ? '超过 30 分钟冷静期，不能再整批撤销' : '没有可撤销的记录')
        return
      }
      commit(result.data)
      setToast(
        result.blocked.length > 0
          ? `已撤销 ${result.revoked.length} 条，${result.blocked.length} 条超时未撤`
          : `已撤销 ${result.revoked.length} 条`
      )
    },
    [commit]
  )

  const saveHabitRule = useCallback(
    (input: {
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
    }) => {
      const current = dataRef.current
      if (!current) return false
      const title = input.title.trim()
      const expectedAction = input.expectedAction.trim()
      if (!title) {
        setToast('请填写这条公约的名字')
        return false
      }
      if (!expectedAction) {
        setToast('请写清"应该怎么做"，孩子才知道怎么改')
        return false
      }
      const at = nowISO()
      const existing = input.id
        ? (current.habitRules ?? []).find((rule) => rule.id === input.id)
        : undefined
      const rule: HabitRule = {
        id: existing?.id ?? uid('hrule'),
        childId: input.childId || undefined,
        sceneId: existing?.sceneId ?? input.id ?? uid('scene'),
        icon: input.icon || '✨',
        title,
        expectedAction,
        weight: input.weight,
        repeatThreshold: input.repeatThreshold ?? existing?.repeatThreshold ?? 3,
        deductMedals: input.deductMedals ?? existing?.deductMedals ?? 1,
        repairWindowHours: input.repairWindowHours ?? existing?.repairWindowHours ?? 12,
        enabled: input.enabled ?? existing?.enabled ?? true,
        sort: existing?.sort ?? (current.habitRules ?? []).length,
        createdAt: existing?.createdAt ?? at,
        updatedAt: at
      }
      commit({
        ...current,
        habitRules: existing
          ? (current.habitRules ?? []).map((item) => (item.id === rule.id ? rule : item))
          : [...(current.habitRules ?? []), rule]
      })
      setToast(existing ? '公约已更新' : '公约已添加')
      return true
    },
    [commit]
  )

  const deleteHabitRule = useCallback(
    (id: string) => {
      const current = dataRef.current
      if (!current) return
      const used = (current.habitObservations ?? []).some(
        (item) => item.ruleId === id && !isClosedHabitStatus(item.status)
      )
      if (used) {
        setToast('这条公约还有没处理完的记录，先处理完再删（也可以选择停用）')
        return
      }
      commit({ ...current, habitRules: (current.habitRules ?? []).filter((rule) => rule.id !== id) })
      setToast('公约已删除')
    },
    [commit]
  )

  const toggleHabitRule = useCallback(
    (id: string, enabled: boolean) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        habitRules: (current.habitRules ?? []).map((rule) =>
          rule.id === id ? { ...rule, enabled, updatedAt: nowISO() } : rule
        )
      })
    },
    [commit]
  )

  const updateHabitSettings = useCallback(
    (patch: Partial<HabitSettings>) => {
      const current = dataRef.current
      if (!current) return
      const base = habitSettings(current)
      const next: HabitSettings = {
        ...base,
        ...patch,
        dailyLimit: Math.min(9, Math.max(1, Math.round(patch.dailyLimit ?? base.dailyLimit))),
        civilDailyLimit: Math.min(
          9,
          Math.max(1, Math.round(patch.civilDailyLimit ?? base.civilDailyLimit))
        ),
        photoRetentionDays: Math.min(
          30,
          Math.max(0, Math.round(patch.photoRetentionDays ?? base.photoRetentionDays))
        ),
        rooms: normalizeHabitRooms(patch.rooms ?? base.rooms)
      }
      commit({ ...current, settings: { ...current.settings, habit: next } })
    },
    [commit]
  )

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    const current = dataRef.current
    if (!current) return
    commit({ ...current, settings: { ...current.settings, ...patch } })
  }, [commit])

  const updateParentSettings = useCallback(
    (patch: Partial<ParentSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, parent: { ...current.settings.parent, ...patch } }
      })
    },
    [commit]
  )

  const updateCheckin = useCallback(
    (patch: Partial<CheckinSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, checkin: { ...current.settings.checkin, ...patch } }
      })
    },
    [commit]
  )

  const updateRedeemSettings = useCallback(
    (patch: Partial<RedeemSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, redeem: { ...current.settings.redeem, ...patch } }
      })
    },
    [commit]
  )

  const updateDisplay = useCallback(
    (patch: Partial<DisplaySettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, display: { ...current.settings.display, ...patch } }
      })
    },
    [commit]
  )

  const updateTvCast = useCallback(
    (patch: Partial<TvCastSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: {
          ...current.settings,
          tvCast: { ...current.settings.tvCast, ...patch }
        }
      })
    },
    [commit]
  )

  const updateTvClient = useCallback(
    (patch: Partial<TvClientSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: {
          ...current.settings,
          tvClient: { ...current.settings.tvClient, ...patch }
        }
      })
    },
    [commit]
  )

  const updateMi = useCallback(
    (patch: Partial<MiSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, mi: { ...current.settings.mi, ...patch } }
      })
    },
    [commit]
  )

  const updateTimerSettings = useCallback(
    (patch: Partial<TimerSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: {
          ...current.settings,
          timer: { ...current.settings.timer, ...patch }
        }
      })
    },
    [commit]
  )

  const updateEpicSettings = useCallback(
    (patch: Partial<EpicSettings>) => {
      const current = dataRef.current
      if (!current) return
      commit({
        ...current,
        settings: { ...current.settings, epic: { ...current.settings.epic, ...patch } }
      })
    },
    [commit]
  )

  const startEpic = useCallback(
    (epicId: string, band?: ChildStage) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return
      // 测试模式（dev）下诗词不受工作日时段限制
      if (!import.meta.env.DEV && childActivityBlocked(current.settings)) return
      const child = current.children.find((item) => item.id === childId)
      const stageBand = band ?? child?.stage ?? 'lower'
      commit(startEpicInData(current, childId, epicId, stageBand))
      setToast('史诗开营啦，从第一关开始吧！')
    },
    [commit, childActivityBlocked]
  )

  const completeEpicStage = useCallback(
    (input: {
      pack: EpicPack
      stage: EpicStage
      play: EpicPlayResult
      work?: EpicWork
      assist?: EpicStageRecord['assist']
      hw?: EpicStageRecord['hw']
      recite?: EpicStageRecord['recite']
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) {
        return { newTitles: [], epicJustDone: false, medals: 0, pendingTell: false }
      }
      // 测试模式（dev）下诗词不受工作日时段限制
      if (!import.meta.env.DEV && childActivityBlocked(current.settings)) {
        return { newTitles: [], epicJustDone: false, medals: 0, pendingTell: false, blocked: true }
      }
      const enrollment = getEnrollment(current, childId, input.pack.id)
      const band =
        enrollment?.stageBand ??
        current.children.find((item) => item.id === childId)?.stage ??
        'lower'
      const result = completeStageInData(current, {
        childId,
        epicId: input.pack.id,
        stage: input.stage,
        band,
        play: input.play,
        work: input.work,
        assist: input.assist,
        hw: input.hw,
        recite: input.recite,
        pack: input.pack
      })
      commit(
        input.pack.track === 'physical'
          ? clearHardwareDraftInData(result.data, childId, input.pack.id, input.stage.id)
          : result.data
      )
      const medalText = result.medals > 0 ? `获得 ${result.medals} 枚勋章` : ''
      if (result.pendingTell) {
        setToast('已记录这一关，等家人点亮后计入完成并领取勋章')
      } else if (result.epicJustDone) {
        setCelebration({
          activityName: input.pack.title,
          activityEmoji: input.pack.emoji,
          badgeRules: [],
          kind: input.pack.track === 'physical' ? 'epic' : undefined
        })
        setToast(
          `完成《${input.pack.title}》！${medalText ? `${medalText}，` : ''}称号已点亮，去勋章墙看看吧`
        )
        if (
          input.pack.track === 'physical' &&
          input.stage.id === 'hw_fusion_2' &&
          current.settings.hardware?.allowAnnounce &&
          current.settings.mi.announceGoal
        ) {
          window.babyAPI?.miAnnounce({
            kind: 'goal',
            childName: current.children.find((child) => child.id === childId)?.name ?? '宝贝',
            goalName: '家庭创客发布会',
            badges: result.newTitles.map((title) => title.name)
          })
        }
      } else if (result.newTitles.length > 0) {
        setToast(
          `获得称号：${result.newTitles.map((title) => title.name).join('、')}${
            medalText ? `；${medalText}` : ''
          }`
        )
      } else if (medalText) {
        setToast(`通关「${input.stage.title}」，${medalText}`)
      }
      return {
        newTitles: result.newTitles,
        epicJustDone: result.epicJustDone,
        medals: result.medals,
        pendingTell: result.pendingTell
      }
    },
    [commit, childActivityBlocked]
  )

  const saveHardwareDraft = useCallback(
    (input: {
      epicId: string
      stageId: string
      patch: Partial<Omit<HardwareDraft, 'id' | 'childId' | 'epicId' | 'stageId' | 'updatedAt'>>
    }) => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return
      const previous = hardwareDraftOf(current, childId, input.epicId, input.stageId)
      const result = saveHardwareDraftInData(current, {
        childId,
        epicId: input.epicId,
        stageId: input.stageId,
        ...input.patch,
        assist: input.patch.assist ?? previous?.assist ?? 'hint'
      })
      commit(result.data)
    },
    [commit]
  )

  const confirmEpicTelling = useCallback(
    (recordId: string): TvEpicConfirmResult => {
      const current = dataRef.current
      if (!current) return { ok: false, error: '电脑端数据还没有准备好' }
      const record = current.epicStageRecords?.find((item) => item.id === recordId)
      const pack = record ? getEpicPack(record.epicId) : undefined
      if (!record || !pack) return { ok: false, error: '这一关不存在或已经点亮' }
      const result = confirmTellInData(current, recordId, pack)
      if (!result) return { ok: false, error: '这一关已经点亮或不存在' }
      commit(result.data)
      const medalText = result.medals > 0 ? `获得 ${result.medals} 枚勋章` : ''
      if (pack.track === 'physical' && !result.epicJustDone) {
        setCelebration({
          activityName: record.stageTitle,
          activityEmoji: record.stageEmoji,
          badgeRules: [],
          kind: 'epic'
        })
      }
      if (result.epicJustDone) {
        setCelebration({
          activityName: pack.title,
          activityEmoji: pack.emoji,
          badgeRules: [],
          kind: pack.track === 'physical' ? 'epic' : undefined
        })
        setToast(`家人点亮啦！完成《${pack.title}》，${medalText || '进度已更新'}`)
        if (
          pack.track === 'physical' &&
          record.stageId === 'hw_fusion_2' &&
          current.settings.hardware?.allowAnnounce &&
          current.settings.mi.announceGoal
        ) {
          window.babyAPI?.miAnnounce({
            kind: 'goal',
            childName: current.children.find((child) => child.id === record.childId)?.name ?? '宝贝',
            goalName: '家庭创客发布会',
            badges: result.newTitles.map((title) => title.name)
          })
        }
      } else if (result.newTitles.length > 0) {
        setToast(
          `家人点亮啦！获得称号：${result.newTitles.map((title) => title.name).join('、')}${
            medalText ? `；${medalText}` : ''
          }`
        )
      } else {
        setToast(
          medalText
            ? `家人点亮啦！这一关计入完成，${medalText}`
            : '家人点亮啦！这一关计入完成'
        )
      }
      const childName =
        current.children.find((child) => child.id === record.childId)?.name ?? '孩子'
      return {
        ok: true,
        message: `${childName}点亮了《${record.stageTitle}》${medalText ? `，${medalText}` : ''}`
      }
    },
    [commit]
  )

  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onTvEpicConfirm || !api.replyTvEpicConfirm) return
    return api.onTvEpicConfirm(({ requestId, recordId }) => {
      api.replyTvEpicConfirm(requestId, confirmEpicTelling(recordId))
    })
  }, [confirmEpicTelling])

  // 电脑端接收手机推送的打卡与账目，合并后落盘再回执
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onCloudSyncOps || !api.replyCloudSyncOps) return
    const reply = api.replyCloudSyncOps
    const applyBatch = async (requestId: string, ops: MobileOp[]): Promise<void> => {
      const current = dataRef.current
      if (!current) {
        reply(
          requestId,
          ops.map((op) => ({ id: op.id, ok: false, error: '电脑端数据还没准备好' }))
        )
        return
      }
      let next = current
      let changed = false
      const results: MobileOpResult[] = []
      for (const op of ops) {
        try {
          const outcome = applyIncomingOp(next, op)
          next = outcome.data
          changed = changed || outcome.changed
          results.push({ id: op.id, ok: true, duplicate: outcome.duplicate || undefined })
        } catch (error) {
          results.push({
            id: op.id,
            ok: false,
            error: error instanceof Error ? error.message : '同步失败',
            // 兑换与勋章调整都是业务校验失败（勋章、库存、次数、时段、扣减超额），重试不会变好，让手机端丢弃这条操作
            fatal:
              op.kind === 'redemption.create' || op.kind === 'medal.adjust' ? true : undefined
          })
        }
      }
      let committed: AppData | null = null
      let newAwards: BadgeAward[] = []
      if (changed) {
        // 手机端可能删改打卡或账目，合并后按最新数据校准勋章（收回失效的、补发漏发的）
        const calibrated = calibrateBadges(next)
        committed = calibrated.data
        newAwards = calibrated.added
        commit(calibrated.data)
        await saveData(dataRef.current ?? next)
      }
      // 手机 / 平板完成的兑换：电脑端给出提示，并按设置让小爱播报
      if (changed) {
        const redeemed: Redemption[] = []
        for (const op of ops) {
          if (op.kind !== 'redemption.create') continue
          if (!results.some((result) => result.id === op.id && result.ok && !result.duplicate)) {
            continue
          }
          const payload = op.payload as { id?: string }
          const record = next.redemptions.find((item) => item.id === payload.id)
          if (record) redeemed.push(record)
        }
        if (redeemed.length === 1) {
          const record = redeemed[0]
          const childName =
            next.children.find((child) => child.id === record.childId)?.name ?? '宝贝'
          setToast(
            `🎁 ${childName}在手机 / 平板上兑换了「${record.reward}」，花了 ${record.cost} 枚勋章`
          )
          window.babyAPI?.miAnnounce({
            kind: 'redeem',
            childName,
            rewardName: record.reward,
            cost: record.cost
          })
        } else if (redeemed.length > 1) {
          const spent = redeemed.reduce((sum, record) => sum + record.cost, 0)
          setToast(`🎁 收到 ${redeemed.length} 笔手机兑换，共花了 ${spent} 枚勋章`)
          for (const record of redeemed) {
            window.babyAPI?.miAnnounce({
              kind: 'redeem',
              childName:
                next.children.find((child) => child.id === record.childId)?.name ?? '宝贝',
              rewardName: record.reward,
              cost: record.cost
            })
          }
        }
      }
      // 手机 / 平板上的家长勋章调整：电脑端给出提示，方便和电脑上的余额对上
      if (changed) {
        const adjusted: MedalAdjustment[] = []
        for (const op of ops) {
          if (op.kind !== 'medal.adjust') continue
          if (!results.some((result) => result.id === op.id && result.ok && !result.duplicate)) {
            continue
          }
          const payload = op.payload as { id?: string }
          const record = next.medalAdjustments.find((item) => item.id === payload.id)
          if (record) adjusted.push(record)
        }
        if (adjusted.length === 1) {
          const record = adjusted[0]
          const childName =
            next.children.find((child) => child.id === record.childId)?.name ?? '宝贝'
          setToast(
            record.amount > 0
              ? `🏅 ${childName}在手机 / 平板上收到 ${record.amount} 枚勋章：${record.reason}`
              : `🏅 ${childName}在手机 / 平板上被扣了 ${Math.abs(record.amount)} 枚勋章：${record.reason}`
          )
        } else if (adjusted.length > 1) {
          setToast(`🏅 收到 ${adjusted.length} 条手机端勋章调整，余额已更新`)
        }
      }
      // 手机 / 平板完成的打卡：与电脑端一致，按设置让小爱播报
      if (committed) {
        for (const item of mobileCheckinAnnouncements({
          before: current,
          after: committed,
          newAwards
        })) {
          window.babyAPI?.miAnnounce(item)
        }
      }
      reply(requestId, results)
      // 手机 / 平板完成的作业同步过来后，电脑端自动补一次 AI 点评
      if (changed) void autoReviewSyncedHomework(ops)
    }
    /** 平板完成的作业只带图片和文字，不落点评；电脑端收到后自动调用模型 */
    const autoReviewSyncedHomework = async (ops: MobileOp[]): Promise<void> => {
      const current = dataRef.current
      if (!current || !aiAvailable(current)) return
      const targets = new Set<string>()
      for (const op of ops) {
        if (op.kind !== 'study.homework.upsert') continue
        const record = op.payload as StudyHomework
        if (!record?.id || record.status === 'assigned') continue
        const reviewed = current.insights.some(
          (item) =>
            item.kind === 'studyReview' && item.refId === record.id && !item.dismissed
        )
        if (!reviewed) targets.add(record.id)
      }
      for (const id of targets) {
        const latest = dataRef.current
        const record = latest?.studyHomework?.find((item) => item.id === id)
        if (!latest || !record) continue
        try {
          const result = await requestStudyHomeworkReview(
            latest,
            record,
            (insight) => {
              const now = dataRef.current
              if (!now) return
              const exists = now.insights.some((item) => item.id === insight.id)
              commit({
                ...now,
                insights: exists
                  ? now.insights.map((item) => (item.id === insight.id ? insight : item))
                  : [...now.insights, insight]
              })
            },
            { fallbackToText: true }
          )
          if (result.ok) setToast('平板同步的作业已完成自动点评')
        } catch {
          // 自动点评失败不打扰同步流程，用户仍可在作业详情里手动重试
        }
      }
    }
    // 多台手机可能同时同步：串行处理每批操作，避免后一批读到旧状态而丢改动
    let chain: Promise<void> = Promise.resolve()
    return api.onCloudSyncOps(({ requestId, ops }) => {
      chain = chain
        .then(() => applyBatch(requestId, ops))
        .catch((error) => {
          reply(
            requestId,
            ops.map((op) => ({
              id: op.id,
              ok: false,
              error: error instanceof Error ? error.message : '电脑端处理失败'
            }))
          )
        })
    })
  }, [commit])

  const resetEpic = useCallback(
    (epicId: string, childId?: string) => {
      const current = dataRef.current
      const target = childId ?? current?.activeChildId
      if (!current || !target) return
      const result = resetEpicInData(current, target, epicId)
      if (!result) {
        setToast('这部史诗还没有可重置的进度')
        return
      }
      commit(result.data)
      const pack = getEpicPack(epicId)
      const parts = [`已重置《${pack?.title ?? '史诗'}》`, `清空 ${result.stages} 关进度`]
      if (result.medals > 0) parts.push(`收回 ${result.medals} 枚勋章`)
      setToast(parts.join('，'))
    },
    [commit]
  )

  const resetDemo = useCallback(() => {
    const current = dataRef.current
    const seeded = createSeedData()
    if (current) seeded.settings = current.settings
    commit(seeded)
    void window.babyAPI?.clearWorkImages()
    void window.babyAPI?.clearRecordings()
    window.babyAPI?.logEvent?.(
      'warn',
      `恢复示例数据：原 ${current?.children.length ?? 0} 个孩子、${current?.checkins.length ?? 0} 条打卡被替换`
    )
    setToast('示例数据已恢复')
  }, [commit])

  const clearAll = useCallback(() => {
    const current = dataRef.current
    commit(createEmptyData(current?.settings))
    void window.babyAPI?.clearWorkImages()
    void window.babyAPI?.clearRecordings()
    window.babyAPI?.logEvent?.(
      'warn',
      `清空全部数据：${current?.children.length ?? 0} 个孩子、${current?.checkins.length ?? 0} 条打卡`
    )
    setToast('数据已清空，可以重新开始啦')
  }, [commit])

  const dismissCelebration = useCallback(() => setCelebration(null), [])

  // ---------- 主题碎片：读状态、算能量、开箱、装备 ----------
  /** 碎片商店默认挖掘的主题；页面可切换到 FRAGMENT_CATALOG 中的其他主题并显式传 id */
  const FRAGMENT_THEME_ID = 'block-world'

  const fragmentStateOf = useCallback((): FragmentState | null => {
    const current = dataRef.current
    const childId = current?.activeChildId
    if (!current || !childId) return null
    const raw = (current.fragmentStates ?? []).find((item) => item?.childId === childId)
    return normalizeFragmentState(raw, childId, todayKey())
  }, [])

  const persistFragmentState = useCallback(
    (next: FragmentState) => {
      const current = dataRef.current
      if (!current) return
      const list = current.fragmentStates ?? []
      const exists = list.some((item) => item?.childId === next.childId)
      commit({
        ...current,
        fragmentStates: exists
          ? list.map((item) => (item?.childId === next.childId ? next : item))
          : [...list, next]
      })
    },
    [commit]
  )

  /** 按今天做完了几项结算矿能；纯函数，不在渲染期写数据 */
  const withTodayEnergy = useCallback((state: FragmentState): FragmentState => {
    const current = dataRef.current
    const childId = state.childId
    const today = todayKey()
    const activities = (current?.activities ?? []).filter((a) => !a.archived)
    const doneIds = new Set(
      (current?.checkins ?? [])
        .filter((c) => c.childId === childId && c.date === today)
        .map((c) => c.activityId)
    )
    const rate = completionRate(
      activities.filter((a) => doneIds.has(a.id)).length,
      activities.length
    )
    const earned = dailyEnergy(rate)
    const day = rollDay(state, today)
    return earned > day.energyEarned ? { ...day, energyEarned: earned } : day
  }, [])

  const fragmentEnergyToday = useCallback((): number => {
    const state = fragmentStateOf()
    if (!state) return 0
    return energyLeft(withTodayEnergy(state), todayKey())
  }, [fragmentStateOf, withTodayEnergy])

  const openFragmentBox = useCallback((themeId: string = FRAGMENT_THEME_ID): DrawResult => {
    const state = fragmentStateOf()
    if (!state) return { kind: 'blocked', reason: 'no-energy' }
    // 能量、通用碎片跨主题共享，保底与已拥有按 themeId 隔离（见 fragments/logic）
    const today = todayKey()
    const { state: next, result } = drawFragment({
      state: withTodayEnergy(state),
      themeId,
      defs: fragmentsOf(themeId),
      today,
      rng: Math.random
    })
    persistFragmentState(next)
    if (result.kind === 'blocked') {
      setToast(result.reason === 'no-energy' ? '今天的能量不够啦，多完成几项再回来' : '这个主题还没准备好')
    }
    return result
  }, [fragmentStateOf, persistFragmentState, withTodayEnergy])

  const redeemFragment = useCallback(
    (fragmentId: string): boolean => {
      const state = fragmentStateOf()
      if (!state) return false
      // 碎片 id 全局唯一，按 id 反查所属主题；兑换成功后 logic 会入到对应主题的收藏
      const def = findFragmentDef(fragmentId)
      if (!def) return false
      const next = redeemGeneric(withTodayEnergy(state), def)
      if (!next) {
        setToast('通用碎片不够，或者这张已经拿到了')
        return false
      }
      persistFragmentState(next)
      setToast('换到一张，去格子里看看')
      return true
    },
    [fragmentStateOf, persistFragmentState, withTodayEnergy]
  )

  const claimChapterReward = useCallback(
    (input: {
      themeId: string
      chapterId: string
      chapters: readonly ThemeChapter[]
      themeName?: string
    }): ClaimChapterResult | null => {
      const current = dataRef.current
      const childId = current?.activeChildId
      if (!current || !childId) return null

      const result = applyChapterReward(current, {
        ...input,
        childId,
        at: nowISO(),
        claimedDate: todayKey()
      })

      if (!result.ok) {
        if (result.reason === 'chapter-locked') setToast('再照料几天，章节完成后就能领取啦')
        return result
      }

      if (!result.alreadyClaimed) {
        commit(result.data)
        const medals = result.claim.reward.medals ?? 0
        setToast(medals > 0 ? `章节奖励已领取：${medals} 枚勋章` : '章节纪念已放入成长纪念册')
      }
      return result
    },
    [commit]
  )

  const equipTheme = useCallback(
    (themeId: string): boolean => {
      const state = fragmentStateOf()
      if (!state) return false
      if (themeId !== 'default' && !isThemeComplete(state, themeId, fragmentsOf(themeId).length)) {
        setToast('还没集齐，先别急着换世界')
        return false
      }
      persistFragmentState({ ...state, themeId, trialThemeId: undefined, trialUntil: undefined })
      setToast(themeId === 'default' ? '回到默认世界' : '换上新世界啦')
      return true
    },
    [fragmentStateOf, persistFragmentState]
  )

  const startThemeTrial = useCallback(
    (themeId: string): boolean => {
      const state = fragmentStateOf()
      if (!state) return false
      const now = Date.now()
      if (!canStartTrial(state, themeId, now)) {
        setToast('现在还不能试穿，先看看到底差几张')
        return false
      }
      const next = startTrial(state, themeId, now)
      if (!next) return false
      persistFragmentState(next)
      setToast('试穿 24 小时，喜欢就把它集齐')
      return true
    },
    [fragmentStateOf, persistFragmentState]
  )

  /** 家长验证过 PIN 后的 5 分钟试看：不动碎片、不占孩子的 24 小时名额 */
  const startParentPreview = useCallback(
    (themeId: string): boolean => {
      const state = fragmentStateOf()
      if (!state) return false
      persistFragmentState(startParentPreviewState(state, themeId, Date.now()))
      setToast('家长试看 5 分钟，随时可以结束')
      return true
    },
    [fragmentStateOf, persistFragmentState]
  )

  const stopParentPreview = useCallback((): boolean => {
    const state = fragmentStateOf()
    if (!state) return false
    persistFragmentState(stopParentPreviewState(state))
    setToast('已结束家长试看')
    return true
  }, [fragmentStateOf, persistFragmentState])

  const pruneThemeTrial = useCallback(() => {
    const state = fragmentStateOf()
    if (!state) return
    const now = Date.now()
    const next = pruneParentPreview(pruneTrial(state, now), now)
    if (next !== state) persistFragmentState(next)
  }, [fragmentStateOf, persistFragmentState])

  const setTermMode = useCallback(
    (mode: 'theme' | 'plain') => {
      const state = fragmentStateOf()
      if (!state) return
      persistFragmentState({ ...state, termMode: mode })
    },
    [fragmentStateOf, persistFragmentState]
  )

  const actions = useMemo(
    () => ({
      checkin,
      repairStreak,
      checkinWork,
      deleteWorkCheckin,
      addRecording,
      deleteRecording,
      shareRecording,
      undoCheckin,
      addLedgerEntry,
      undoLedgerEntry,
      saveLedgerAllowance,
      shareWork,
      addChild,
      updateChild,
      deleteChild,
      switchChild,
      saveActivity,
      archiveActivity,
      applyHabitTemplate,
      restartBadge,
      saveGoal,
      addGoals,
      deleteGoal,
      addGoalProgress,
      completeGoal,
      abandonGoal,
      saveRule,
      deleteRule,
      saveReward,
      archiveReward,
      redeem,
      useVoucher,
      startGame,
      recordGameRound,
      setGameOpen,
      addTimer,
      stopTimer,
      ackTimer,
      saveTimerPreset,
      deleteTimerPreset,
      undoRedeem,
      adoptCompanion,
      carePet,
      dismissPetEvolution,
      syncPetAdventures,
      adjustMedals,
      recordHabit,
      repairHabit,
      makeupHabit,
      confirmHabitProof,
      rejectHabitProof,
      requestHabitHelp,
      disputeHabit,
      resolveHabitDispute,
      excuseHabit,
      revokeHabit,
      revokeHabitBatch,
      saveHabitRule,
      deleteHabitRule,
      toggleHabitRule,
      updateHabitSettings,
      updateSettings,
      updateParentSettings,
      updateCheckin,
      updateRedeemSettings,
      updateDisplay,
      updateTvCast,
      updateTvClient,
      updateMi,
      updateTimerSettings,
      updateEpicSettings,
      startEpic,
      completeEpicStage,
      saveHardwareDraft,
      confirmEpicTelling,
      resetEpic,
      resetDemo,
      clearAll,
      showToast,
      dismissCelebration,
      saveMemory,
      archiveMemory,
      deleteMemory,
      pinMemory,
      saveAssistantTask,
      deleteAssistantTask,
      toggleTaskStep,
      recordTaskRun,
      adoptTaskIdea,
      adoptInsightIdea,
      recordDigestResult,
      saveInsight,
      dismissInsight,
      markInsightRead,
      applyData,
      updateAssistantSettings,
      updateAiSettings,
      markReminderFired,
      markDigestRun,
      saveCoachGenerations,
      coachCardEvent,
      adoptCoachTask,
      adoptCoachReminder,
      undoCoachAdoption,
      recordCoachNotify,
      markCoachNotified,
      updateCoachSettings,
      saveGrowthMoment,
      deleteGrowthMoment,
      saveGrowthMeasurement,
      deleteGrowthMeasurement,
      saveGrowthMetric,
      deleteGrowthMetric,
      saveStudyHomework,
      deleteStudyHomework,
      saveStudyScore,
      deleteStudyScore,
      reviewStudyKnowledge,
      fragmentEnergyToday,
      openFragmentBox,
      redeemFragment,
      claimChapterReward,
      equipTheme,
      startThemeTrial,
      startParentPreview,
      stopParentPreview,
      pruneThemeTrial,
      setTermMode
    }),
    [
      checkin,
      repairStreak,
      checkinWork,
      deleteWorkCheckin,
      addRecording,
      deleteRecording,
      shareRecording,
      undoCheckin,
      addLedgerEntry,
      undoLedgerEntry,
      saveLedgerAllowance,
      shareWork,
      addChild,
      updateChild,
      deleteChild,
      switchChild,
      saveActivity,
      archiveActivity,
      applyHabitTemplate,
      restartBadge,
      saveGoal,
      addGoals,
      deleteGoal,
      addGoalProgress,
      completeGoal,
      abandonGoal,
      saveRule,
      deleteRule,
      saveReward,
      archiveReward,
      redeem,
      useVoucher,
      startGame,
      recordGameRound,
      setGameOpen,
      addTimer,
      stopTimer,
      ackTimer,
      saveTimerPreset,
      deleteTimerPreset,
      undoRedeem,
      adoptCompanion,
      carePet,
      dismissPetEvolution,
      syncPetAdventures,
      adjustMedals,
      recordHabit,
      repairHabit,
      makeupHabit,
      confirmHabitProof,
      rejectHabitProof,
      requestHabitHelp,
      disputeHabit,
      resolveHabitDispute,
      excuseHabit,
      revokeHabit,
      revokeHabitBatch,
      saveHabitRule,
      deleteHabitRule,
      toggleHabitRule,
      updateHabitSettings,
      updateSettings,
      updateParentSettings,
      updateCheckin,
      updateRedeemSettings,
      updateDisplay,
      updateTvCast,
      updateTvClient,
      updateMi,
      updateTimerSettings,
      updateEpicSettings,
      startEpic,
      completeEpicStage,
      saveHardwareDraft,
      confirmEpicTelling,
      resetEpic,
      resetDemo,
      clearAll,
      showToast,
      dismissCelebration,
      saveMemory,
      archiveMemory,
      deleteMemory,
      pinMemory,
      saveAssistantTask,
      deleteAssistantTask,
      toggleTaskStep,
      recordTaskRun,
      adoptTaskIdea,
      adoptInsightIdea,
      recordDigestResult,
      saveInsight,
      dismissInsight,
      markInsightRead,
      applyData,
      updateAssistantSettings,
      updateAiSettings,
      markReminderFired,
      markDigestRun,
      saveCoachGenerations,
      coachCardEvent,
      adoptCoachTask,
      adoptCoachReminder,
      undoCoachAdoption,
      recordCoachNotify,
      markCoachNotified,
      updateCoachSettings,
      saveGrowthMoment,
      deleteGrowthMoment,
      saveGrowthMeasurement,
      deleteGrowthMeasurement,
      saveGrowthMetric,
      deleteGrowthMetric,
      saveStudyHomework,
      deleteStudyHomework,
      saveStudyScore,
      deleteStudyScore,
      reviewStudyKnowledge,
      fragmentEnergyToday,
      openFragmentBox,
      redeemFragment,
      claimChapterReward,
      equipTheme,
      startThemeTrial,
      startParentPreview,
      stopParentPreview,
      pruneThemeTrial,
      setTermMode
    ]
  )

  // 电脑端展示视图：勾掉「电脑端」的孩子在这台电脑上不出现，
  // 但孩子档案页仍能看到并改回来，数据写入也始终基于完整列表
  const desktopView = useMemo<AppData | null>(() => {
    if (!data) return null
    const visible = childrenForChannel(data.children ?? [], 'desktop')
    if (visible.length === (data.children ?? []).length) return data
    const activeChildId = visible.some((child) => child.id === data.activeChildId)
      ? data.activeChildId
      : visible[0]?.id ?? data.activeChildId
    return { ...data, children: visible, activeChildId }
  }, [data])

  const activeChild =
    desktopView?.children.find((c) => c.id === desktopView.activeChildId) ?? null

  const value: StoreValue = {
    data: desktopView,
    allChildren: data?.children ?? [],
    ready,
    activeChild,
    celebration,
    toast,
    gameOpen,
    actions
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useApp(): StoreValue {
  const value = useContext(StoreContext)
  if (!value) throw new Error('useApp 必须在 AppProvider 中使用')
  return value
}
