import type {
  Activity,
  AppData,
  AssistantChatMessage,
  BabyAPI,
  BadgeRule,
  Goal,
  GrowthMeasurement,
  GrowthMetric,
  GrowthMoment,
  GrowthMomentKind,
  HabitObservation,
  HabitObservationStatus,
  HabitRule,
  HabitSettleReason,
  HabitWeight,
  LedgerAllowance,
  LedgerEntry,
  Pet,
  Timer,
  TimerPreset,
  TvPushSlotKind,
  WorkImage,
  PetMemory,
  PetDexEntry,
  PetAdventureState,
  ChapterClaim,
  DayExemption
} from '@shared/types'
import type { ChildStage } from '@shared/epic'
import type { StudyHomework, StudyKnowledgeCard, StudyScore } from '@shared/study'
import type { ReciteAttempt } from '@shared/speech'
import { floorReciteScore } from '@shared/recite-score'
import { normalizeKnowledgePoints } from '@shared/study'
import { normalizeWalletData } from '@shared/wallets'
import { normalizeRecording } from '@shared/recordings'
import { normalizeFragmentState } from '@shared/fragments'
import {
  normalizeStarEnergyLogs,
  normalizeStarEnergyRules,
  normalizeStarEnergyStates
} from '@shared/starEnergy'
import { migrateLegacyPetsGrowth } from './pets/growth'
import { resolveSproutSettings } from '@shared/sprout'
import { normalizeVoiceTtsSettings } from '@shared/speech/provider'
import { buildInitialPetDex, mergePetDex, withCelebratedStage } from './pets/petDiary'
import {
  HABIT_DEFAULT_SETTINGS,
  createPresetRules,
  normalizeHabitRooms
} from '@shared/habits'
import { deviceEmoji, rewardCategoryOf } from './constants'
import { todayKey } from './date'
import { isAndroid } from './native'
import { resolveStreakRepairSettings } from './streakRepair'
import { normalizePenalty } from './penalties'
import { normalizeTerminalSettings } from '@shared/hardware'
import { normalizeCoachSettings } from '@shared/ai/coach/stats'
import {
  DEFAULT_REWARDS,
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_HARDWARE_SETTINGS,
  DEFAULT_TIMER_PRESETS,
  GOAL_RULES,
  HABIT_RULES,
  LEDGER_RULES,
  LONG_TERM_RULES,
  WORK_ACTIVITIES,
  WORK_RULES
} from './seed'

const STORAGE_KEY = 'growbuddy:data:v1'
const LEGACY_STORAGE_KEY = 'baobei-kuai-zhang-da:data:v1'

function api(): BabyAPI | undefined {
  return (window as Window & { babyAPI?: BabyAPI }).babyAPI
}

/** 当前是否运行在 Windows 桌面壳（Electron）中 */
export function isDesktop(): boolean {
  return Boolean(api()) && !isAndroid()
}

export async function loadData(): Promise<AppData | null> {
  const bridge = api()
  try {
    if (bridge) return await bridge.loadData()
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as AppData) : null
  } catch (error) {
    console.error('读取数据失败', error)
    return null
  }
}

/** 写库失败时广播，让界面给出明确提示，避免数据没存上却以为已经保存 */
function notifySaveFailed(): void {
  try {
    window.dispatchEvent(new CustomEvent('growbuddy:save-failed'))
  } catch {
    // 非浏览器环境（单测/脚本）忽略
  }
}

export async function saveData(data: AppData): Promise<boolean> {
  const bridge = api()
  try {
    if (bridge) {
      const saved = await bridge.saveData(data)
      if (!saved) {
        console.error('保存数据失败：主进程未确认写入')
        notifySaveFailed()
      }
      return saved
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    localStorage.removeItem(LEGACY_STORAGE_KEY)
    return true
  } catch (error) {
    console.error('保存数据失败', error)
    notifySaveFailed()
    return false
  }
}

function normalizeTimes(times: unknown, fallback: string[]): string[] {
  if (!Array.isArray(times)) return [...fallback]
  const valid = times
    .filter(
      (time): time is string =>
        typeof time === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(time)
    )
    .map((time) => time.padStart(5, '0'))
  return Array.from(new Set(valid)).sort()
}

function normalizeReminderTimes(times: unknown): string[] {
  return normalizeTimes(times, DEFAULT_SETTINGS.mi.reminderTimes)
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return fallback
  return Math.min(max, Math.max(min, Math.round(num)))
}

interface LegacyScreenSession {
  id?: unknown
  childId?: unknown
  redemptionId?: unknown
  reward?: unknown
  device?: unknown
  minutes?: unknown
  startedAt?: unknown
  endsAt?: unknown
  status?: unknown
  warnedAt?: unknown
  endedAt?: unknown
  tvOff?: unknown
  tvOffError?: unknown
  title?: unknown
  emoji?: unknown
  source?: unknown
  createdBy?: unknown
  action?: unknown
  actionResult?: unknown
  actionError?: unknown
  [key: string]: unknown
}

function normalizeTimers(input: unknown): Timer[] {
  if (!Array.isArray(input)) return []
  const now = Date.now()
  const timers: Timer[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as LegacyScreenSession
    if (
      typeof raw.id !== 'string' ||
      typeof raw.startedAt !== 'string' ||
      typeof raw.endsAt !== 'string'
    ) {
      continue
    }
    const status = raw.status === 'finished' || raw.status === 'stopped' ? raw.status : 'running'
    // 已结束的计时只保留一天，避免数据文件长期堆积
    if (status !== 'running') {
      const ended = Date.parse(String(raw.endedAt ?? raw.endsAt))
      if (!Number.isFinite(ended) || now - ended > 24 * 60 * 60 * 1000) continue
    }
    const device = typeof raw.device === 'string' ? raw.device : undefined
    const title =
      (typeof raw.title === 'string' && raw.title.trim()) ||
      (typeof raw.reward === 'string' && raw.reward.trim()) ||
      (device ? `${device}时间` : '计时器')
    const source =
      raw.source === 'manual' || raw.source === 'reward' || raw.source === 'auto'
        ? raw.source
        : 'reward'
    const createdBy =
      raw.createdBy === 'child' || raw.createdBy === 'parent' || raw.createdBy === 'system'
        ? raw.createdBy
        : 'parent'
    const action = raw.action === 'turnOffTv' ? 'turnOffTv' : 'none'
    const actionResult =
      raw.actionResult === 'ok' || raw.actionResult === 'failed' || raw.actionResult === 'skipped'
        ? raw.actionResult
        : raw.tvOff === 'ok' || raw.tvOff === 'failed' || raw.tvOff === 'skipped'
          ? raw.tvOff
          : undefined
    timers.push({
      id: raw.id,
      childId: typeof raw.childId === 'string' ? raw.childId : null,
      title: String(title).slice(0, 20),
      emoji: (typeof raw.emoji === 'string' && raw.emoji) || deviceEmoji(device ?? ''),
      minutes: Math.max(1, Math.round(Number(raw.minutes) || 1)),
      startedAt: raw.startedAt,
      endsAt: raw.endsAt,
      status,
      source,
      createdBy,
      action,
      device,
      redemptionId: typeof raw.redemptionId === 'string' ? raw.redemptionId : undefined,
      warnedAt: typeof raw.warnedAt === 'string' ? raw.warnedAt : undefined,
      endedAt: typeof raw.endedAt === 'string' ? raw.endedAt : undefined,
      actionResult,
      actionError:
        typeof raw.actionError === 'string'
          ? raw.actionError
          : typeof raw.tvOffError === 'string'
            ? raw.tvOffError
            : undefined
    })
  }
  return timers
}

function normalizeTimerPresets(input: unknown): TimerPreset[] {
  // 旧数据没有场景字段时补默认场景；空数组代表家长主动删光了，需要保留
  const source = Array.isArray(input) ? input : DEFAULT_TIMER_PRESETS
  const presets: TimerPreset[] = []
  for (const item of source) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<TimerPreset>
    if (typeof raw.id !== 'string' || typeof raw.title !== 'string') continue
    presets.push({
      id: raw.id,
      title: raw.title.trim().slice(0, 20) || '快捷场景',
      emoji: typeof raw.emoji === 'string' && raw.emoji ? raw.emoji : '⏱️',
      minutes: Math.max(1, Math.min(240, Math.round(Number(raw.minutes) || 1))),
      action: raw.action === 'turnOffTv' ? 'turnOffTv' : 'none'
    })
  }
  return presets
}

function normalizeWarnMinutes(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.timer.warnMinutes
  return Math.min(15, Math.max(0, Math.round(num)))
}

function normalizeLedger(input: unknown): LedgerEntry[] {
  if (!Array.isArray(input)) return []
  const entries: LedgerEntry[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<LedgerEntry>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ) {
      continue
    }
    if (raw.direction !== 'income' && raw.direction !== 'expense') continue
    if (typeof raw.note !== 'string' || !raw.note.trim()) continue
    const amount = Math.round(Number(raw.amount) || 0)
    if (amount <= 0) continue
    entries.push({
      id: raw.id,
      childId: raw.childId,
      direction: raw.direction,
      amount: Math.min(999999, amount),
      note: raw.note.trim().slice(0, 40),
      date: raw.date,
      at: typeof raw.at === 'string' ? raw.at : `${raw.date}T00:00:00.000Z`,
      by: raw.by === 'parent' ? 'parent' : 'child',
      activityId: typeof raw.activityId === 'string' ? raw.activityId : undefined,
      checkinId: typeof raw.checkinId === 'string' ? raw.checkinId : undefined,
      allowanceId: typeof raw.allowanceId === 'string' ? raw.allowanceId : undefined,
      walletId: typeof raw.walletId === 'string' && raw.walletId ? raw.walletId : undefined,
      category:
        typeof raw.category === 'string'
          ? (raw.category as LedgerEntry['category'])
          : undefined
    })
  }
  return entries
}

function normalizeLedgerAllowances(input: unknown): LedgerAllowance[] {
  if (!Array.isArray(input)) return []
  const rules: LedgerAllowance[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<LedgerAllowance>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      (raw.period !== 'weekly' && raw.period !== 'monthly')
    ) {
      continue
    }
    const amount = Math.round(Number(raw.amount) || 0)
    if (amount <= 0) continue
    rules.push({
      id: raw.id,
      childId: raw.childId,
      enabled: Boolean(raw.enabled),
      period: raw.period,
      amount: Math.min(999999, amount),
      requireStreak: Boolean(raw.requireStreak),
      minRecords:
        typeof raw.minRecords === 'number' && Number.isFinite(raw.minRecords)
          ? Math.min(7, Math.max(1, Math.round(raw.minRecords)))
          : undefined,
      startDate:
        typeof raw.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.startDate)
          ? raw.startDate
          : todayKey(),
      lastSettledPeriod:
        typeof raw.lastSettledPeriod === 'string' ? raw.lastSettledPeriod : undefined,
      lastEntryId: typeof raw.lastEntryId === 'string' ? raw.lastEntryId : undefined,
      walletId: typeof raw.walletId === 'string' && raw.walletId ? raw.walletId : undefined,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    })
  }
  return rules
}

function normalizeReminderFires(input: unknown): Record<string, string> {
  if (!input || typeof input !== 'object') return {}
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000
  const result: Record<string, string> = {}
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (typeof value === 'string' && Date.parse(value) > cutoff) result[key] = value
  }
  return result
}

function normalizePowerAction(
  value: unknown,
  fallback: AppData['settings']['tvCast']['powerOn']
): AppData['settings']['tvCast']['powerOn'] {
  return value === 'auto' || value === 'scene' || value === 'none' ? value : fallback
}

const PUSH_SLOT_KINDS: TvPushSlotKind[] = ['morning', 'afternoon', 'evening']

function normalizeWeekendPush(
  input: unknown
): AppData['settings']['tvCast']['weekendPush'] {
  const base = DEFAULT_SETTINGS.tvCast.weekendPush
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<
    AppData['settings']['tvCast']['weekendPush']
  >
  const slots = PUSH_SLOT_KINDS.map((kind) => {
    const fallback = base.slots.find((slot) => slot.kind === kind) ?? base.slots[0]
    const found = Array.isArray(raw.slots)
      ? raw.slots.find((slot) => slot && slot.kind === kind)
      : undefined
    return {
      kind,
      time: normalizeClock(found?.time, fallback.time),
      enabled: found ? Boolean(found.enabled) : true
    }
  })
  return {
    enabled: Boolean(raw.enabled),
    weekendsOnly: raw.weekendsOnly !== false,
    requirePresent: Boolean(raw.requirePresent),
    slots
  }
}

function normalizeClock(value: unknown, fallback: string): string {
  return typeof value === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(value)
    ? value.padStart(5, '0')
    : fallback
}

function normalizeSchoolReminder(
  input: unknown
): AppData['settings']['assistant']['schoolReminder'] {
  const base = DEFAULT_SETTINGS.assistant.schoolReminder
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<
    AppData['settings']['assistant']['schoolReminder']
  >
  const weekdays = Array.isArray(raw.weekdays)
    ? Array.from(
        new Set(
          raw.weekdays.filter(
            (day): day is number => Number.isInteger(day) && day >= 0 && day <= 6
          )
        )
      )
    : []
  return {
    enabled: Boolean(raw.enabled),
    time: normalizeClock(raw.time, base.time),
    city: typeof raw.city === 'string' ? raw.city.trim().slice(0, 30) : '',
    weekdays: weekdays.length > 0 ? weekdays : [...base.weekdays],
    customItems: Array.isArray(raw.customItems)
      ? raw.customItems
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
          .slice(0, 10)
      : []
  }
}

function normalizeDeskCheck(input: unknown): AppData['settings']['assistant']['deskCheck'] {
  const base = DEFAULT_SETTINGS.assistant.deskCheck
  const raw = (input && typeof input === 'object' ? input : {}) as Partial<
    AppData['settings']['assistant']['deskCheck']
  >
  const checklist = Array.isArray(raw.checklist)
    ? raw.checklist
        .filter((item): item is string => typeof item === 'string')
        .map((item) => item.trim())
        .filter(Boolean)
        .slice(0, 10)
    : []
  return {
    deviceId: typeof raw.deviceId === 'string' ? raw.deviceId : '',
    checklist: checklist.length > 0 ? checklist : [...base.checklist]
  }
}

function normalizeReminders(input: unknown): AppData['settings']['assistant']['reminders'] {  const source = Array.isArray(input) ? input : DEFAULT_SETTINGS.assistant.reminders
  const reminders: AppData['settings']['assistant']['reminders'] = []
  for (const item of source) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AppData['settings']['assistant']['reminders'][number]>
    if (typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim()) continue
    const times = Array.isArray(raw.times)
      ? raw.times
          .filter(
            (time): time is string =>
              typeof time === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(time)
          )
          .map((time) => time.padStart(5, '0'))
      : []
    if (times.length === 0) continue
    const weekdays =
      Array.isArray(raw.weekdays) && raw.weekdays.length > 0
        ? Array.from(
            new Set(
              raw.weekdays.filter(
                (day): day is number => Number.isInteger(day) && day >= 0 && day <= 6
              )
            )
          )
        : null
    reminders.push({
      id: raw.id,
      title: raw.title.trim().slice(0, 20),
      emoji: typeof raw.emoji === 'string' && raw.emoji ? raw.emoji : '⏰',
      childId: typeof raw.childId === 'string' ? raw.childId : null,
      times: Array.from(new Set(times)).sort(),
      weekdays,
      channel: raw.channel === 'mi' || raw.channel === 'both' ? raw.channel : 'system',
      enabled: Boolean(raw.enabled),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString()
    })
  }
  return reminders
}

const CHAT_MESSAGE_LIMIT = 60

/** 对话记录只保留最近 60 条，内容与动作做基础校验 */
function normalizeChatMessages(input: unknown): AssistantChatMessage[] {
  if (!Array.isArray(input)) return []
  const messages: AssistantChatMessage[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AssistantChatMessage>
    if (raw.role !== 'user' && raw.role !== 'assistant') continue
    const content = typeof raw.content === 'string' ? raw.content.trim().slice(0, 2000) : ''
    if (!content) continue
    const actions = Array.isArray(raw.actions)
      ? raw.actions
          .filter(
            (action): action is NonNullable<AssistantChatMessage['actions']>[number] =>
              Boolean(action) &&
              typeof action === 'object' &&
              typeof action.id === 'string' &&
              (action.type === 'createReminder' ||
                action.type === 'createTask' ||
                action.type === 'addMemory' ||
                action.type === 'checkin' ||
                action.type === 'redeem' ||
                action.type === 'timer') &&
              typeof action.label === 'string' &&
              typeof action.targetId === 'string'
          )
          .map((action) => ({
            id: action.id,
            type: action.type,
            label: action.label.slice(0, 120),
            targetId: action.targetId,
            undone: Boolean(action.undone)
          }))
          .slice(0, 3)
      : undefined
    messages.push({
      id: typeof raw.id === 'string' && raw.id ? raw.id : `chat_${messages.length}_${Date.now()}`,
      role: raw.role,
      content,
      at: typeof raw.at === 'string' ? raw.at : new Date().toISOString(),
      ...(actions && actions.length > 0 ? { actions } : {}),
      ...(typeof raw.error === 'string' && raw.error ? { error: raw.error.slice(0, 300) } : {}),
      ...(typeof raw.model === 'string' && raw.model ? { model: raw.model.slice(0, 80) } : {}),
      ...(raw.pendingRedeem && typeof raw.pendingRedeem.reward === 'string' && raw.pendingRedeem.reward.trim()
        ? {
            pendingRedeem: {
              reward: raw.pendingRedeem.reward.trim().slice(0, 40),
              ...(typeof raw.pendingRedeem.rewardId === 'string' && raw.pendingRedeem.rewardId
                ? { rewardId: raw.pendingRedeem.rewardId }
                : {})
            }
          }
        : {})
    })
  }
  return messages.slice(-CHAT_MESSAGE_LIMIT)
}

/** 孩子端 AI 伙伴聊天历史：按孩子隔离，每组复用同一消息规范化与 60 条上限 */
function normalizeBuddyChatMessages(input: unknown): Record<string, AssistantChatMessage[]> {
  if (!input || typeof input !== 'object') return {}
  const out: Record<string, AssistantChatMessage[]> = {}
  for (const [childId, messages] of Object.entries(input as Record<string, unknown>)) {
    if (typeof childId !== 'string' || !childId) continue
    const normalized = normalizeChatMessages(messages)
    if (normalized.length) out[childId] = normalized
  }
  return out
}

function normalizeMemories(input: unknown): AppData['memories'] {
  if (!Array.isArray(input)) return []
  const items: AppData['memories'] = []
  const kinds = new Set(['habit', 'preference', 'interest', 'trait', 'event', 'limit'])
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AppData['memories'][number]>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.content !== 'string' ||
      !raw.content.trim()
    ) {
      continue
    }
    items.push({
      id: raw.id,
      childId: raw.childId,
      kind: kinds.has(String(raw.kind)) ? raw.kind! : 'habit',
      content: raw.content.trim().slice(0, 80),
      tags: Array.isArray(raw.tags)
        ? raw.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 6)
        : [],
      confidence: Math.max(
        0,
        Math.min(1, Number.isFinite(Number(raw.confidence)) ? Number(raw.confidence) : 0.6)
      ),
      source: raw.source === 'manual' ? 'manual' : 'ai',
      evidence: Array.isArray(raw.evidence)
        ? raw.evidence.filter((text): text is string => typeof text === 'string').slice(0, 5)
        : [],
      pinned: Boolean(raw.pinned),
      status: raw.status === 'archived' ? 'archived' : 'active',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      lastSeenAt: typeof raw.lastSeenAt === 'string' ? raw.lastSeenAt : undefined
    })
  }
  return items
}

function normalizeAssistantTasks(input: unknown): AppData['assistantTasks'] {
  if (!Array.isArray(input)) return []
  const tasks: AppData['assistantTasks'] = []
  const statuses = new Set(['active', 'paused', 'done', 'abandoned'])
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AppData['assistantTasks'][number]>
    if (typeof raw.id !== 'string' || typeof raw.title !== 'string' || !raw.title.trim()) continue
    const scheduleType =
      raw.schedule?.type === 'once' || raw.schedule?.type === 'weekly'
        ? raw.schedule.type
        : 'daily'
    tasks.push({
      id: raw.id,
      childId: typeof raw.childId === 'string' ? raw.childId : null,
      title: raw.title.trim().slice(0, 30),
      description: typeof raw.description === 'string' ? raw.description.slice(0, 200) : undefined,
      kind: raw.kind === 'smart' ? 'smart' : 'family',
      status: statuses.has(String(raw.status)) ? raw.status! : 'active',
      schedule: {
        type: scheduleType,
        date: typeof raw.schedule?.date === 'string' ? raw.schedule.date : undefined,
        time: typeof raw.schedule?.time === 'string' ? raw.schedule.time : '19:00',
        weekdays: Array.isArray(raw.schedule?.weekdays) ? raw.schedule!.weekdays : undefined
      },
      steps: Array.isArray(raw.steps)
        ? raw.steps
            .filter((step) => step && typeof step.id === 'string' && typeof step.title === 'string')
            .map((step) => ({
              id: step.id,
              title: step.title.trim().slice(0, 40),
              done: Boolean(step.done),
              doneAt: typeof step.doneAt === 'string' ? step.doneAt : undefined
            }))
        : [],
      source: raw.source === 'agent' ? 'agent' : 'parent',
      sourceInsightId:
        typeof raw.sourceInsightId === 'string' ? raw.sourceInsightId : undefined,
      tags: Array.isArray(raw.tags)
        ? raw.tags.filter((tag): tag is string => typeof tag === 'string').slice(0, 6)
        : [],
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
      lastRunAt: typeof raw.lastRunAt === 'string' ? raw.lastRunAt : undefined,
      doneAt: typeof raw.doneAt === 'string' ? raw.doneAt : undefined
    })
  }
  return tasks
}

function normalizeTaskRuns(input: unknown): AppData['taskRuns'] {
  if (!Array.isArray(input)) return []
  const runs: AppData['taskRuns'] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AppData['taskRuns'][number]>
    if (typeof raw.id !== 'string' || typeof raw.taskId !== 'string') continue
    if (typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue
    runs.push({
      id: raw.id,
      taskId: raw.taskId,
      childId: typeof raw.childId === 'string' ? raw.childId : null,
      date: raw.date,
      at: typeof raw.at === 'string' ? raw.at : new Date().toISOString(),
      status:
        raw.status === 'partial' || raw.status === 'skipped' ? raw.status : 'done',
      note: typeof raw.note === 'string' ? raw.note.slice(0, 80) : undefined
    })
  }
  return runs
}

function normalizeInsights(input: unknown): AppData['insights'] {
  if (!Array.isArray(input)) return []
  const insights: AppData['insights'] = []
  const kinds = new Set([
    'habitSummary',
    'parentSuggestion',
    'workReview',
    'encouragement',
    'taskPlan',
    'homeworkReview',
    'schoolReminder',
    'deskCheck',
    'studyReview',
    'studyBrief'
  ])
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<AppData['insights'][number]>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.title !== 'string' ||
      typeof raw.content !== 'string' ||
      !kinds.has(String(raw.kind))
    ) {
      continue
    }
    insights.push({
      id: raw.id,
      childId: typeof raw.childId === 'string' ? raw.childId : null,
      kind: raw.kind!,
      audience: raw.audience === 'child' ? 'child' : 'parent',
      title: raw.title.slice(0, 40),
      content: raw.content.slice(0, 2000),
      data: raw.data,
      refId: typeof raw.refId === 'string' ? raw.refId : undefined,
      adoptedTaskId:
        typeof raw.adoptedTaskId === 'string' ? raw.adoptedTaskId : undefined,
      date: typeof raw.date === 'string' ? raw.date : new Date().toISOString().slice(0, 10),
      at: typeof raw.at === 'string' ? raw.at : new Date().toISOString(),
      read: Boolean(raw.read),
      dismissed: Boolean(raw.dismissed),
      model: typeof raw.model === 'string' ? raw.model : undefined
    })
  }
  return insights
}

const GROWTH_KINDS = new Set<GrowthMomentKind>([
  'first',
  'essay',
  'award',
  'quote',
  'milestone',
  'health',
  'custom'
])

const BUILTIN_GROWTH_METRIC_IDS = new Set(['height', 'weight', 'vision_left', 'vision_right'])

function normalizeWorkImages(input: unknown, max: number): WorkImage[] | undefined {
  if (!Array.isArray(input)) return undefined
  const images: WorkImage[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<WorkImage>
    if (typeof raw.path !== 'string' || !raw.path.trim()) continue
    images.push({
      path: raw.path,
      width: Math.max(1, Math.round(Number(raw.width) || 1)),
      height: Math.max(1, Math.round(Number(raw.height) || 1)),
      size: Math.max(0, Math.round(Number(raw.size) || 0)),
      mime: typeof raw.mime === 'string' && raw.mime ? raw.mime : 'image/webp'
    })
    if (images.length >= max) break
  }
  return images.length > 0 ? images : undefined
}

function normalizeGrowthMetrics(input: unknown): GrowthMetric[] {
  if (!Array.isArray(input)) return []
  const metrics: GrowthMetric[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<GrowthMetric>
    if (typeof raw.id !== 'string' || !raw.id.trim()) continue
    const id = raw.id.trim()
    if (BUILTIN_GROWTH_METRIC_IDS.has(id)) continue
    if (metrics.some((metric) => metric.id === id)) continue
    const label = typeof raw.label === 'string' ? raw.label.trim() : ''
    const unit = typeof raw.unit === 'string' ? raw.unit.trim() : ''
    if (!label || !unit) continue
    metrics.push({
      id,
      label: label.slice(0, 20),
      unit: unit.slice(0, 8),
      emoji: typeof raw.emoji === 'string' && raw.emoji ? raw.emoji.slice(0, 4) : '📐',
      lowerIsBetter: Boolean(raw.lowerIsBetter),
      sort: Number.isFinite(Number(raw.sort)) ? Number(raw.sort) : metrics.length + 10
    })
  }
  return metrics
}

function normalizeGrowthMeasurements(input: unknown): GrowthMeasurement[] {
  if (!Array.isArray(input)) return []
  const measurements: GrowthMeasurement[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<GrowthMeasurement>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.metricId !== 'string' ||
      !raw.metricId.trim() ||
      typeof raw.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)
    ) {
      continue
    }
    const value = Number(raw.value)
    if (!Number.isFinite(value) || Math.abs(value) > 100000) continue
    measurements.push({
      id: raw.id,
      childId: raw.childId,
      metricId: raw.metricId.trim(),
      value,
      date: raw.date,
      at: typeof raw.at === 'string' ? raw.at : `${raw.date}T00:00:00.000Z`,
      by: 'parent',
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 100) : undefined,
      images: normalizeWorkImages(raw.images, 1)
    })
  }
  return measurements
}

function normalizeGrowthMoments(input: unknown): GrowthMoment[] {
  if (!Array.isArray(input)) return []
  const moments: GrowthMoment[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<GrowthMoment>
    if (typeof raw.id !== 'string' || typeof raw.childId !== 'string') continue
    const kind = GROWTH_KINDS.has(raw.kind as GrowthMomentKind) ? (raw.kind as GrowthMomentKind) : 'custom'
    const title = typeof raw.title === 'string' ? raw.title.trim() : ''
    if (!title) continue
    if (typeof raw.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date)) continue
    const tags = Array.isArray(raw.tags)
      ? raw.tags
          .filter((tag): tag is string => typeof tag === 'string')
          .map((tag) => tag.trim())
          .filter(Boolean)
          .slice(0, 6)
          .map((tag) => tag.slice(0, 12))
      : []
    moments.push({
      id: raw.id,
      childId: raw.childId,
      kind,
      title: title.slice(0, 40),
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : undefined,
      content:
        kind === 'essay' && typeof raw.content === 'string'
          ? raw.content.slice(0, 5000)
          : undefined,
      date: raw.date,
      at: typeof raw.at === 'string' ? raw.at : `${raw.date}T00:00:00.000Z`,
      by: raw.by === 'child' ? 'child' : 'parent',
      emoji: typeof raw.emoji === 'string' && raw.emoji ? raw.emoji.slice(0, 4) : undefined,
      tags,
      images: normalizeWorkImages(raw.images, 3)
    })
  }
  return moments
}

function normalizePets(input: unknown): Pet[] {
  if (!Array.isArray(input)) return []
  const pets: Pet[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<Pet>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.speciesId !== 'string'
    ) {
      continue
    }
    pets.push({
      id: raw.id,
      childId: raw.childId,
      speciesId: raw.speciesId,
      name:
        typeof raw.name === 'string' && raw.name.trim()
          ? raw.name.trim().slice(0, 12)
          : raw.speciesId,
      stageIndex: Math.max(0, Math.floor(Number(raw.stageIndex) || 0)),
      exp: Math.max(0, Math.floor(Number(raw.exp) || 0)),
      mood: Math.max(0, Math.min(100, Math.floor(Number(raw.mood) || 80))),
      lastCareDate:
        typeof raw.lastCareDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.lastCareDate)
          ? raw.lastCareDate
          : undefined,
      careToday: Math.max(0, Math.floor(Number(raw.careToday) || 0)),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      redemptionId: typeof raw.redemptionId === 'string' ? raw.redemptionId : undefined,
      celebratedStage:
        typeof raw.celebratedStage === 'number' && Number.isFinite(raw.celebratedStage)
          ? Math.max(0, Math.floor(raw.celebratedStage))
          : undefined
    })
  }
  return pets
}

/** 养成纪念册：只保留结构合法的条目，按时间倒序由写入侧维护 */
function normalizePetMemories(input: unknown): PetMemory[] {
  if (!Array.isArray(input)) return []
  const result: PetMemory[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<PetMemory>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      (raw.type !== 'evolve' && raw.type !== 'postcard' && raw.type !== 'chapter') ||
      typeof raw.title !== 'string' ||
      typeof raw.text !== 'string' ||
      typeof raw.at !== 'string'
    ) {
      continue
    }
    result.push({
      id: raw.id,
      childId: raw.childId,
      type: raw.type,
      title: raw.title.slice(0, 60),
      text: raw.text.slice(0, 400),
      at: raw.at,
      petId: typeof raw.petId === 'string' ? raw.petId : undefined,
      speciesId: typeof raw.speciesId === 'string' ? raw.speciesId : undefined,
      stageIndex:
        typeof raw.stageIndex === 'number' && Number.isFinite(raw.stageIndex)
          ? Math.max(0, Math.floor(raw.stageIndex))
          : undefined,
      locationId: typeof raw.locationId === 'string' ? raw.locationId : undefined,
      themeId: typeof raw.themeId === 'string' ? raw.themeId : undefined,
      chapterId: typeof raw.chapterId === 'string' ? raw.chapterId : undefined,
      imageKey: typeof raw.imageKey === 'string' ? raw.imageKey : undefined,
      source:
        raw.source === 'checkin' || raw.source === 'care' || raw.source === 'focus' || raw.source === 'system'
          ? raw.source
          : undefined
    })
  }
  return result
}

/** 图鉴进度：按 孩子×物种 去重并保留最高阶段 */
function normalizePetDex(input: unknown): PetDexEntry[] {
  if (!Array.isArray(input)) return []
  const map = new Map<string, PetDexEntry>()
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<PetDexEntry>
    if (typeof raw.childId !== 'string' || typeof raw.speciesId !== 'string') continue
    const maxStage = Math.max(0, Math.floor(Number(raw.maxStage) || 0))
    const key = `${raw.childId}::${raw.speciesId}`
    const prev = map.get(key)
    if (!prev || maxStage > prev.maxStage) {
      map.set(key, { childId: raw.childId, speciesId: raw.speciesId, maxStage })
    }
  }
  return Array.from(map.values())
}

/** 探险里程状态：每个孩子至多一条 */
function normalizePetAdventures(input: unknown): PetAdventureState[] {
  if (!Array.isArray(input)) return []
  const map = new Map<string, PetAdventureState>()
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<PetAdventureState>
    if (typeof raw.childId !== 'string') continue
    map.set(raw.childId, {
      childId: raw.childId,
      settledDate: typeof raw.settledDate === 'string' ? raw.settledDate : undefined,
      settledCheckins:
        typeof raw.settledCheckins === 'number' && Number.isFinite(raw.settledCheckins)
          ? Math.max(0, Math.floor(raw.settledCheckins))
          : undefined,
      progress: Math.max(0, Math.floor(Number(raw.progress) || 0)),
      totalPostcards: Math.max(0, Math.floor(Number(raw.totalPostcards) || 0)),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : undefined
    })
  }
  return Array.from(map.values())
}

/** 外出 / 生病等计划性缺勤：只保留结构完整的区间，按 id 去重 */
function normalizeDayExemptions(input: unknown): DayExemption[] {
  if (!Array.isArray(input)) return []
  const kinds = new Set(['trip', 'sick', 'school', 'other'])
  const dateKeyPattern = /^\d{4}-\d{2}-\d{2}$/
  const map = new Map<string, DayExemption>()
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<DayExemption>
    if (
      typeof raw.childId !== 'string' ||
      typeof raw.id !== 'string' ||
      typeof raw.startDate !== 'string' ||
      typeof raw.endDate !== 'string' ||
      !dateKeyPattern.test(raw.startDate) ||
      !dateKeyPattern.test(raw.endDate) ||
      raw.startDate > raw.endDate
    ) {
      continue
    }
    if (map.has(raw.id)) continue
    const scope =
      typeof raw.scope === 'string' &&
      (raw.scope === 'all' || raw.scope === 'required' || raw.scope.startsWith('activity:'))
        ? (raw.scope as DayExemption['scope'])
        : 'required'
    map.set(raw.id, {
      id: raw.id,
      childId: raw.childId,
      startDate: raw.startDate,
      endDate: raw.endDate,
      kind: (typeof raw.kind === 'string' && kinds.has(raw.kind)
        ? raw.kind
        : 'other') as DayExemption['kind'],
      scope,
      note: typeof raw.note === 'string' && raw.note.trim() ? raw.note.trim() : undefined,
      createdBy: 'parent',
      createdAt:
        typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : `${raw.startDate}T00:00:00.000Z`,
      ...(raw.backfill ? { backfill: true } : {})
    })
  }
  return [...map.values()].sort((a, b) => a.startDate.localeCompare(b.startDate))
}

/** 章节奖励领取记录：按稳定 id 去重，保留首次领取快照，避免重复发奖 */
function normalizeChapterClaims(input: unknown): ChapterClaim[] {
  if (!Array.isArray(input)) return []
  const map = new Map<string, ChapterClaim>()
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<ChapterClaim>
    if (
      typeof raw.childId !== 'string' ||
      typeof raw.themeId !== 'string' ||
      typeof raw.chapterId !== 'string' ||
      typeof raw.claimedAt !== 'string'
    ) {
      continue
    }
    const fallbackId = `${raw.childId}::${raw.themeId}::${raw.chapterId}`
    const id = typeof raw.id === 'string' && raw.id ? raw.id : fallbackId
    const dedupeKey = fallbackId
    if (map.has(dedupeKey)) continue
    const reward = raw.reward && typeof raw.reward === 'object' ? raw.reward : {}
    map.set(dedupeKey, {
      id,
      childId: raw.childId,
      themeId: raw.themeId,
      chapterId: raw.chapterId,
      unlockedDate: typeof raw.unlockedDate === 'string' ? raw.unlockedDate : undefined,
      claimedAt: raw.claimedAt,
      rewardVersion: typeof raw.rewardVersion === 'string' ? raw.rewardVersion : 'unknown',
      reward: {
        medals:
          typeof reward.medals === 'number' && Number.isFinite(reward.medals)
            ? Math.max(0, Math.floor(reward.medals))
            : undefined,
        memoryId: typeof reward.memoryId === 'string' ? reward.memoryId : undefined,
        medalAdjustmentId:
          typeof reward.medalAdjustmentId === 'string' ? reward.medalAdjustmentId : undefined
      },
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : raw.claimedAt
    })
  }
  return Array.from(map.values())
}

const HABIT_STATUS = new Set<HabitObservationStatus>([
  'pending_repair',
  'repaired',
  'pending_confirm',
  'pending_help',
  'disputed',
  'expired_deducted',
  'expired_no_deduct',
  'revoked',
  'excused',
  'logged'
])

const HABIT_SETTLE_REASONS = new Set<HabitSettleReason>([
  'below_threshold',
  'rule_capped',
  'total_capped',
  'no_balance'
])

/** 公约规则：旧数据没有时补 6 条预设，保证开箱即用 */
function normalizeHabitRules(input: unknown): HabitRule[] {
  if (!Array.isArray(input) || input.length === 0) return createPresetRules()
  const rules: HabitRule[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<HabitRule>
    if (typeof raw.id !== 'string' || typeof raw.sceneId !== 'string') continue
    const weight = Math.max(1, Math.min(3, Math.floor(Number(raw.weight) || 1))) as HabitWeight
    rules.push({
      id: raw.id,
      childId: typeof raw.childId === 'string' && raw.childId ? raw.childId : undefined,
      sceneId: raw.sceneId,
      icon: typeof raw.icon === 'string' && raw.icon ? raw.icon : '📌',
      title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim().slice(0, 20) : '需要改进',
      expectedAction:
        typeof raw.expectedAction === 'string' && raw.expectedAction.trim()
          ? raw.expectedAction.trim().slice(0, 40)
          : '收拾好',
      weight,
      repeatThreshold: Math.max(1, Math.min(9, Math.floor(Number(raw.repeatThreshold) || 3))),
      deductMedals: Math.max(1, Math.min(99, Math.floor(Number(raw.deductMedals) || weight))),
      repairWindowHours: [2, 12, 24].includes(Number(raw.repairWindowHours))
        ? Number(raw.repairWindowHours)
        : 12,
      enabled: raw.enabled !== false,
      sort: Math.floor(Number(raw.sort) || 0),
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    })
  }
  // 已有自定义规则时也要补齐缺失的预设，避免用户删库后丢模板
  const existingIds = new Set(rules.map((rule) => rule.id))
  for (const preset of createPresetRules()) if (!existingIds.has(preset.id)) rules.push(preset)
  return rules
}

function normalizeHabitObservations(input: unknown): HabitObservation[] {
  if (!Array.isArray(input)) return []
  const observations: HabitObservation[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<HabitObservation>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.at !== 'string' ||
      !HABIT_STATUS.has(raw.status as HabitObservationStatus)
    ) {
      continue
    }
    const weight = Math.max(1, Math.min(3, Math.floor(Number(raw.weight) || 1))) as HabitWeight
    observations.push({
      id: raw.id,
      childId: raw.childId,
      ruleId: typeof raw.ruleId === 'string' ? raw.ruleId : undefined,
      batchId: typeof raw.batchId === 'string' ? raw.batchId : undefined,
      kind: raw.kind === 'civil' ? 'civil' : 'reminder',
      sceneId: typeof raw.sceneId === 'string' && raw.sceneId ? raw.sceneId : 'custom',
      title: typeof raw.title === 'string' && raw.title ? raw.title : '需要改进',
      expectedAction: typeof raw.expectedAction === 'string' ? raw.expectedAction : '收拾好',
      weight,
      at: raw.at,
      date:
        typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date)
          ? raw.date
          : raw.at.slice(0, 10),
      location: typeof raw.location === 'string' && raw.location ? raw.location : undefined,
      note: typeof raw.note === 'string' ? raw.note.slice(0, 60) : undefined,
      photoName: typeof raw.photoName === 'string' && raw.photoName ? raw.photoName : undefined,
      status: raw.status as HabitObservationStatus,
      repairDeadline:
        typeof raw.repairDeadline === 'string'
          ? raw.repairDeadline
          : new Date(new Date(raw.at).getTime() + 12 * 3600_000).toISOString(),
      repairedAt: typeof raw.repairedAt === 'string' ? raw.repairedAt : undefined,
      repairedBy:
        raw.repairedBy === 'child' || raw.repairedBy === 'parent' ? raw.repairedBy : undefined,
      deductionId: typeof raw.deductionId === 'string' ? raw.deductionId : undefined,
      actualDeducted: Number.isFinite(Number(raw.actualDeducted))
        ? Math.max(0, Math.floor(Number(raw.actualDeducted)))
        : undefined,
      settleReason: HABIT_SETTLE_REASONS.has(raw.settleReason as HabitSettleReason)
        ? (raw.settleReason as HabitSettleReason)
        : undefined,
      childVisible: raw.childVisible !== false,
      source:
        raw.source === 'desktop' || raw.source === 'mobile' || raw.source === 'tablet'
          ? raw.source
          : undefined,
      clientOpId: typeof raw.clientOpId === 'string' ? raw.clientOpId : undefined,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : raw.at,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : raw.at
    })
  }
  return observations
}

const STUDY_STAGES = new Set<ChildStage>(['lower', 'middle', 'upper', 'junior'])
const STUDY_HOMEWORK_STATUS = new Set(['assigned', 'done', 'reviewed'])
const STUDY_TEACHER_GRADES = new Set(['excellent', 'good', 'pass', 'improve'])

function studyDate(value: unknown): string | undefined {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined
}

function normalizeStudyHomework(
  input: unknown,
  stageOf: (childId: string) => ChildStage
): StudyHomework[] {
  if (!Array.isArray(input)) return []
  const items: StudyHomework[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<StudyHomework>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.date !== 'string' ||
      typeof raw.updatedAt !== 'string'
    ) {
      continue
    }
    const subject = typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 12) : ''
    if (!subject) continue
    const at = typeof raw.at === 'string' ? raw.at : raw.updatedAt
    const createdAt = typeof raw.createdAt === 'string' ? raw.createdAt : at
    const status = STUDY_HOMEWORK_STATUS.has(String(raw.status))
      ? (raw.status as StudyHomework['status'])
      : 'assigned'
    const completedAt =
      status === 'assigned'
        ? undefined
        : typeof raw.completedAt === 'string' && raw.completedAt
          ? raw.completedAt
          : at
    items.push({
      id: raw.id,
      childId: raw.childId,
      stage: STUDY_STAGES.has(raw.stage as ChildStage)
        ? (raw.stage as ChildStage)
        : stageOf(raw.childId),
      subject,
      title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 40) : '',
      content: typeof raw.content === 'string' ? raw.content.slice(0, 2000) : undefined,
      assignedImages: normalizeWorkImages(raw.assignedImages, 3),
      date: raw.date,
      dueDate: studyDate(raw.dueDate),
      status,
      completedAt,
      completedNote:
        typeof raw.completedNote === 'string' ? raw.completedNote.slice(0, 500) : undefined,
      completedImages: normalizeWorkImages(raw.completedImages, 3),
      teacherImages: normalizeWorkImages(raw.teacherImages, 3),
      teacherNote:
        typeof raw.teacherNote === 'string' ? raw.teacherNote.slice(0, 500) : undefined,
      teacherGrade: STUDY_TEACHER_GRADES.has(String(raw.teacherGrade))
        ? (raw.teacherGrade as StudyHomework['teacherGrade'])
        : undefined,
      knowledgePoints: normalizeKnowledgePoints(raw.knowledgePoints),
      at,
      by: raw.by === 'parent' ? 'parent' : 'child',
      createdAt,
      updatedAt: raw.updatedAt
    })
  }
  return items
}

function normalizeStudyScores(
  input: unknown,
  stageOf: (childId: string) => ChildStage
): StudyScore[] {
  if (!Array.isArray(input)) return []
  const items: StudyScore[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<StudyScore>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.date !== 'string' ||
      typeof raw.updatedAt !== 'string'
    ) {
      continue
    }
    const subject = typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 12) : ''
    const examName = typeof raw.examName === 'string' ? raw.examName.trim().slice(0, 40) : ''
    if (!subject || !examName) continue
    const score = Math.round(Number(raw.score))
    const fullScore = Math.round(Number(raw.fullScore))
    if (
      !Number.isFinite(score) ||
      !Number.isFinite(fullScore) ||
      fullScore <= 0 ||
      fullScore > 1000 ||
      score < 0 ||
      score > fullScore
    ) {
      continue
    }
    const at = typeof raw.at === 'string' ? raw.at : raw.updatedAt
    const rank = Math.round(Number(raw.rank))
    const classSize = Math.round(Number(raw.classSize))
    items.push({
      id: raw.id,
      childId: raw.childId,
      stage: STUDY_STAGES.has(raw.stage as ChildStage)
        ? (raw.stage as ChildStage)
        : stageOf(raw.childId),
      subject,
      examName,
      date: raw.date,
      score,
      fullScore,
      rank: Number.isFinite(rank) && rank > 0 ? rank : undefined,
      classSize: Number.isFinite(classSize) && classSize > 0 ? classSize : undefined,
      images: normalizeWorkImages(raw.images, 3),
      knowledgePoints: normalizeKnowledgePoints(raw.knowledgePoints),
      note: typeof raw.note === 'string' ? raw.note.slice(0, 200) : undefined,
      at,
      by: raw.by === 'parent' ? 'parent' : 'child',
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : at,
      updatedAt: raw.updatedAt
    })
  }
  return items
}

function normalizeStudyKnowledge(input: unknown): StudyKnowledgeCard[] {
  if (!Array.isArray(input)) return []
  const items: StudyKnowledgeCard[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<StudyKnowledgeCard>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.subject !== 'string' ||
      typeof raw.name !== 'string' ||
      typeof raw.due !== 'string'
    ) {
      continue
    }
    const state = Math.floor(Number(raw.state))
    const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString()
    items.push({
      id: raw.id,
      childId: raw.childId,
      subject: raw.subject,
      name: raw.name,
      due: raw.due,
      stability: Math.max(0, Number(raw.stability) || 0),
      difficulty: Math.max(0, Number(raw.difficulty) || 0),
      elapsedDays: Math.max(0, Math.floor(Number(raw.elapsedDays) || 0)),
      scheduledDays: Math.max(0, Math.floor(Number(raw.scheduledDays) || 0)),
      reps: Math.max(0, Math.floor(Number(raw.reps) || 0)),
      lapses: Math.max(0, Math.floor(Number(raw.lapses) || 0)),
      state: state >= 0 && state <= 3 ? state : 0,
      lastReview: typeof raw.lastReview === 'string' ? raw.lastReview : updatedAt,
      createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : updatedAt,
      updatedAt
    })
  }
  return items
}

function normalizeReciteAttempts(input: unknown): ReciteAttempt[] {
  if (!Array.isArray(input)) return []
  const items: ReciteAttempt[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<ReciteAttempt>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.at !== 'string' ||
      typeof raw.stageId !== 'string'
    ) {
      continue
    }
    const score = floorReciteScore(Number(raw.score) || 0)
    items.push({
      ...raw,
      id: raw.id,
      childId: raw.childId,
      epicId: raw.epicId ?? 'poetry',
      stageId: raw.stageId,
      stageTitle: raw.stageTitle ?? '',
      poemTitle: raw.poemTitle ?? raw.stageTitle ?? '',
      date: raw.date ?? raw.at.slice(0, 10),
      at: raw.at,
      score,
      accuracy: Math.max(0, Number(raw.accuracy) || 0),
      fluency: Math.max(0, Number(raw.fluency) || 0),
      completion: Math.max(0, Number(raw.completion) || 0),
      pass: raw.pass === true,
      passScore: Number(raw.passScore) || 90,
      attempts: Math.max(1, Math.floor(Number(raw.attempts) || 1)),
      missCount: Math.max(0, Math.floor(Number(raw.missCount) || 0)),
      misses: Array.isArray(raw.misses) ? raw.misses.filter((word) => typeof word === 'string') : [],
      missDetails: Array.isArray(raw.missDetails) ? raw.missDetails : [],
      recordingId: typeof raw.recordingId === 'string' ? raw.recordingId : undefined,
      provider: raw.provider ?? 'tencent-soe',
      source: raw.source === 'archive' ? 'archive' : 'desktop',
      createdAt: raw.createdAt ?? raw.at
    })
  }
  // 只保留最近 1000 次，全量同步写库时不会无限膨胀
  return items.sort((a, b) => (a.at < b.at ? -1 : 1)).slice(-1000)
}

/** 目标名里出现这些词，就认为是「背诵类」目标，可以绑定古诗史诗 */
const POETRY_GOAL_NAME = /背|古诗|诗词|诗文|诵读|记忆诗/

/**
 * v31：古诗背诵类目标绑定 poetry 史诗，并按历史已确认的通关记录回填进度。
 * 以前目标进度只由打卡推进，孩子背了几十首目标还是 0，家长自然会以为功能坏了。
 */
function bindPoetryGoals(goals: Goal[], input: AppData): Goal[] {
  const records = input.epicStageRecords ?? []
  const doneCount = (goal: Goal): number => {
    const stages = new Set<string>()
    for (const record of records) {
      if (record.childId !== goal.childId || record.epicId !== 'poetry') continue
      if (!record.stageId || !record.tell?.confirmedAt) continue
      if (goal.startDate && record.date < goal.startDate) continue
      if (goal.endDate && record.date > goal.endDate) continue
      stages.add(record.stageId)
    }
    return stages.size
  }
  return goals.map((goal) => {
    const boundEpicId =
      goal.boundEpicId ??
      (!goal.boundActivityId && goal.category === 'reading' && POETRY_GOAL_NAME.test(goal.name)
        ? 'poetry'
        : undefined)
    if (boundEpicId !== 'poetry') return goal
    const target = Math.max(1, goal.target ?? 1)
    const done = doneCount(goal)
    const progress = Math.max(goal.progress ?? 0, Math.min(target, done))
    if (progress === (goal.progress ?? 0)) return { ...goal, boundEpicId }
    const added = progress - (goal.progress ?? 0)
    const at = new Date().toISOString()
    return {
      ...goal,
      boundEpicId,
      progress,
      updatedAt: at,
      history: [
        ...(goal.history ?? []),
        {
          id: `gp_migrate_${goal.id}_${progress}`,
          at: progress,
          date: at.slice(0, 10),
          amount: added,
          note: '按历史背诵记录补记',
          by: 'checkin'
        }
      ]
    }
  })
}

export function normalizeData(input: AppData): AppData {  const version = input.schemaVersion ?? 0  // 旧数据（schemaVersion < 3）只有行为型项目，补上作品型默认模板，历史记录原样保留
  const legacyWork = version < 3
  // schemaVersion < 4 还没有目标类条目，补空数组与目标勋章规则
  const legacyGoal = version < 4
  // schemaVersion < 9 还没有周期重复勋章，补默认长期目标
  const legacyLongTerm = version < 9
  // schemaVersion < 10 还没有记账本，补记账勋章
  const legacyLedger = version < 10
  // schemaVersion < 30 内置「记一笔收入 / 支出」打卡项目下线：归档保留历史记录，
  // 记账本照常使用，只是不再自动生成打卡
  const legacyLedgerCardRetired = version < 30
  // schemaVersion < 31 古诗背诵类目标绑定 poetry 史诗，并按历史通关回填进度
  const legacyPoetryGoal = version < 31
  // schemaVersion < 11 冰淇淋默认成本从 1 枚调整为 2 枚
  const legacyIceCream = version < 11
  // schemaVersion < 23 还没有作业与学习，补内置「写作业」打卡项目
  const legacyStudy = version < 23
  // schemaVersion < 28 养成曲线从“一周满级”拉长为学期档并扩展宠物形态，
  // 需把旧宠物经验按阶段进度映射到新阈值，避免已领养/已成年宠物降级
  const legacyPetGrowth = version < 28
  // schemaVersion < 32：旧阳光（energyEarned/energySpent）与通用碎片（generic）清零丢弃，
  // 不折算、不补偿；owned 已解锁主题、当前装备主题等状态保留
  const legacyFragmentReset = version < 32
  const stageOf = (childId: string): ChildStage => {
    const child = (input.children ?? []).find((item) => item.id === childId)
    return child?.stage && STUDY_STAGES.has(child.stage) ? child.stage : 'lower'
  }
  const activities: Activity[] = (input.activities ?? []).map((activity) => {
    const type = activity.type ?? 'behavior'
    const required = Boolean(activity.required)
    return {
      ...activity,
      category: activity.category ?? 'reading',
      type,
      group:
        type === 'work'
          ? activity.group ?? (activity.id === 'act_ai' ? 'ai' : 'code')
          : undefined,
      ledgerTrigger:
        activity.ledgerTrigger === 'income' || activity.ledgerTrigger === 'expense'
          ? activity.ledgerTrigger
          : undefined,
      required,
      requiredDays: required
        ? activity.requiredDays === 'school' || activity.requiredDays === 'holiday'
          ? activity.requiredDays
          : 'everyday'
        : undefined,
      penalty: required ? normalizePenalty(activity.penalty) : undefined,
      requiredSince: required ? activity.requiredSince ?? todayKey() : undefined
    }
  })
  if (legacyWork) {
    for (const template of WORK_ACTIVITIES) {
      if (!activities.some((activity) => activity.id === template.id)) {
        activities.push({ ...template })
      }
    }
  }
  if (legacyStudy) {
    if (!activities.some((activity) => activity.id === 'act_homework')) {
      activities.push({
        id: 'act_homework',
        name: '写作业',
        emoji: '✍️',
        category: 'habit',
        type: 'behavior',
        weeklyGoal: 5
      })
    }
  }

  if (legacyLedgerCardRetired) {
    for (const activity of activities) {
      if (activity.id === 'act_ledger_income' || activity.id === 'act_ledger_expense') {
        activity.archived = true
      }
    }
  }

  const rules: BadgeRule[] = [...(input.rules ?? [])].map((rule) => {
    const template = DEFAULT_RULES.find((item) => item.id === rule.id)
    const levels =
      rule.levels ??
      (template?.levels && rule.threshold === template.levels[0] ? [...template.levels] : undefined)
    return {
      ...rule,
      threshold: levels?.[0] ?? rule.threshold,
      ...(levels ? { levels } : {})
    }
  })
  if (legacyWork) {
    for (const template of WORK_RULES) {
      if (!rules.some((rule) => rule.id === template.id)) rules.push({ ...template })
    }
  }
  if (legacyGoal) {
    for (const template of GOAL_RULES) {
      if (!rules.some((rule) => rule.id === template.id)) rules.push({ ...template })
    }
  }
  if (legacyLongTerm) {
    for (const template of LONG_TERM_RULES) {
      if (!rules.some((rule) => rule.id === template.id)) rules.push({ ...template })
    }
  }
  if (legacyLedger) {
    for (const template of LEDGER_RULES) {
      if (!rules.some((rule) => rule.id === template.id)) rules.push({ ...template })
    }
  }
  // 文明瞬间勋章不需要版本标记：缺就补，用户手动删掉后也会回来（可在勋章页停用）
  for (const template of HABIT_RULES) {
    if (!rules.some((rule) => rule.id === template.id)) rules.push({ ...template })
  }

  const goals: Goal[] = (input.goals ?? []).map((goal) => ({
    ...goal,
    category: goal.category ?? 'reading',
    status: goal.status ?? 'active',
    unit: goal.unit ?? '次',
    target: Math.max(1, goal.target ?? 1),
    progress: Math.max(0, Math.min(goal.target ?? 1, goal.progress ?? 0)),
    milestones: goal.milestones ?? [],
    history: goal.history ?? []
  }))
  const normalizedGoals = legacyPoetryGoal ? bindPoetryGoals(goals, input) : goals

  const legacySettings = input.settings as
    | (AppData['settings'] & { screenTimer?: AppData['settings']['timer'] })
    | undefined
  const timerSettings = legacySettings?.timer ?? legacySettings?.screenTimer

  const normalizedPets = normalizePets(input.pets)
  const growthPets = legacyPetGrowth ? migrateLegacyPetsGrowth(normalizedPets) : normalizedPets
  // 已庆祝标记缺失时按当前阶段兜底，避免老数据/缺列修复后一次性补弹历史进化。
  const pets = withCelebratedStage(growthPets)
  const petDex = mergePetDex(normalizePetDex(input.petDex), buildInitialPetDex(pets))
  const petMemories = normalizePetMemories(input.petMemories)
  const petAdventures = normalizePetAdventures(input.petAdventures)
  const chapterClaims = normalizeChapterClaims(input.chapterClaims)

  const data: AppData = {
    ...input,
    schemaVersion: 35,
    children: (input.children ?? []).map((child) => ({
      ...child,
      stage: child.stage ?? 'lower'
    })),
    activities,
    goals: normalizedGoals,
    ledger: normalizeLedger(input.ledger),
    ledgerAllowances: normalizeLedgerAllowances(input.ledgerAllowances),
    checkins: (input.checkins ?? []).map((checkin) => {
      // 早期作品打卡只有单图字段 image，升级为 images 数组
      const legacy = checkin as typeof checkin & { image?: WorkImage }
      if (!legacy.images && legacy.image) {
        const { image, ...rest } = legacy
        return { ...rest, images: [image] }
      }
      return checkin
    }),
    recordings: (input.recordings ?? []).flatMap((recording) => {
      const normalized = normalizeRecording(recording)
      return normalized ? [normalized] : []
    }),
    rules,
    awards: (input.awards ?? []).map((award) => ({
      ...award,
      level: award.level ?? 1,
      medals: award.medals ?? 1
    })),
    rewards: (input.rewards ?? DEFAULT_REWARDS).map((reward) => {
      const cost =
        legacyIceCream && reward.id === 'reward_icecream' && reward.cost < 2 ? 2 : reward.cost
      return {
        ...reward,
        cost,
        starCost:
          typeof reward.starCost === 'number' && reward.starCost > 0
            ? Math.floor(reward.starCost)
            : 0,
        category: reward.category ?? rewardCategoryOf(cost),
        gameId: reward.type === 'game' ? reward.gameId : undefined,
        playMode:
          reward.type === 'game'
            ? reward.playMode === 'rounds'
              ? 'rounds'
              : 'time'
            : undefined,
        plays:
          reward.type === 'game' && reward.playMode === 'rounds'
            ? Math.max(1, Math.floor(reward.plays ?? 1))
            : undefined,
        stock: reward.stock === undefined ? null : reward.stock,
        stockLimit:
          reward.stockLimit ?? (reward.stockReset ? reward.stock : null),
        stockReset: reward.stockReset ?? null,
        stockPeriod: reward.stockPeriod ?? null,
        allowedMonths: Array.isArray(reward.allowedMonths) ? reward.allowedMonths : null,
        allowedDays:
          reward.allowedDays === 'rest' || reward.allowedDays === 'weekday'
            ? reward.allowedDays
            : null,
        dailyLimit:
          typeof reward.dailyLimit === 'number' && reward.dailyLimit > 0
            ? Math.floor(reward.dailyLimit)
            : null,
        weekdayDailyLimit:
          typeof reward.weekdayDailyLimit === 'number' && reward.weekdayDailyLimit > 0
            ? Math.floor(reward.weekdayDailyLimit)
            : null,
        restDailyLimit:
          typeof reward.restDailyLimit === 'number' && reward.restDailyLimit > 0
            ? Math.floor(reward.restDailyLimit)
            : null,
        perChildLimit:
          typeof reward.perChildLimit === 'number' && reward.perChildLimit > 0
            ? Math.floor(reward.perChildLimit)
            : null
      }
    }),
    // 旧记录没有类型与核销状态，按已完成的普通奖励处理
    redemptions: (input.redemptions ?? []).map((record) => ({
      ...record,
      type: record.type ?? 'item',
      starCost:
        typeof record.starCost === 'number' && record.starCost > 0
          ? Math.floor(record.starCost)
          : 0,
      gameId: record.type === 'game' ? record.gameId : undefined,
      playMode:
        record.type === 'game'
          ? record.playMode === 'rounds'
            ? 'rounds'
            : 'time'
          : undefined,
      plays:
        record.type === 'game' && record.playMode === 'rounds'
          ? Math.max(1, Math.floor(record.plays ?? 1))
          : undefined,
      playsUsed:
        record.type === 'game' && record.playMode === 'rounds'
          ? Math.max(0, Math.floor(record.playsUsed ?? 0))
          : undefined,
      used: record.used ?? true
    })),
    timers: normalizeTimers(
      Array.isArray(input.timers)
        ? input.timers
        : (input as AppData & { screenSessions?: unknown[] }).screenSessions
    ),
    timerPresets: normalizeTimerPresets(input.timerPresets),
    medalAdjustments: input.medalAdjustments ?? [],
    badgeRounds: input.badgeRounds ?? [],
    epicEnrollments: (input.epicEnrollments ?? []).filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.childId === 'string' &&
        typeof item.epicId === 'string'
    ).map((item) => ({
      ...item,
      stageBand: item.stageBand ?? 'lower',
      startedAt: item.startedAt ?? new Date().toISOString(),
      titles: Array.isArray(item.titles) ? item.titles : [],
      collectibles: Array.isArray(item.collectibles) ? item.collectibles : []
    })),
    epicStageRecords: (input.epicStageRecords ?? []).filter(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        typeof item.childId === 'string' &&
        typeof item.epicId === 'string' &&
        typeof item.stageId === 'string'
    ).map((item) => ({
      ...item,
      date: item.date ?? new Date().toISOString().slice(0, 10),
      at: item.at ?? new Date().toISOString(),
      by: item.by === 'parent' ? 'parent' : 'child',
      tell:
        item.tell && typeof item.tell.requestedAt === 'string'
          ? {
              requestedAt: item.tell.requestedAt,
              confirmedAt:
                typeof item.tell.confirmedAt === 'string' ? item.tell.confirmedAt : undefined,
              ...(item.tell.auto === 'recite'
                ? { auto: 'recite' as const }
                : item.tell.auto === 'verify'
                  ? { auto: 'verify' as const }
                  : {})
            }
          : undefined
    })),
    reciteAttempts: normalizeReciteAttempts(input.reciteAttempts),
    hardwareEvents: (input.hardwareEvents ?? [])
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.deviceId === 'string' &&
          typeof item.type === 'string' &&
          typeof item.at === 'string' &&
          item.payload &&
          typeof item.payload === 'object'
      )
      .slice(-200),
    hardwareDrafts: (input.hardwareDrafts ?? [])
      .filter(
        (item) =>
          item &&
          typeof item.id === 'string' &&
          typeof item.childId === 'string' &&
          typeof item.epicId === 'string' &&
          typeof item.stageId === 'string'
      )
      .map((item) => ({
        ...item,
        assist: ['independent', 'hint', 'together', 'parent'].includes(item.assist)
          ? item.assist
          : 'hint',
        mode: item.mode === 'noHardware' ? 'noHardware' : 'build',
        completedSteps: Array.isArray(item.completedSteps)
          ? item.completedSteps.filter((step) => Number.isInteger(step) && step >= 0)
          : [],
        hintsUsed: Math.max(0, Math.floor(Number(item.hintsUsed) || 0)),
        attempts: Math.max(0, Math.floor(Number(item.attempts) || 0)),
        safetyConfirmed: Boolean(item.safetyConfirmed),
        parentConfirmed: Boolean(item.parentConfirmed),
        metrics: Array.isArray(item.metrics) ? item.metrics : [],
        updatedAt: item.updatedAt ?? new Date().toISOString()
      })),
    hardwareAiUsage:
      input.hardwareAiUsage && typeof input.hardwareAiUsage.date === 'string'
        ? {
            date: input.hardwareAiUsage.date,
            count: Math.max(0, Math.floor(Number(input.hardwareAiUsage.count) || 0))
          }
        : { date: todayKey(), count: 0 },
    hardwareAiAudit: (input.hardwareAiAudit ?? []).slice(-200),
    memories: normalizeMemories(input.memories),
    assistantTasks: normalizeAssistantTasks(input.assistantTasks),
    taskRuns: normalizeTaskRuns(input.taskRuns),
    insights: normalizeInsights(input.insights),
    growthMetrics: normalizeGrowthMetrics(input.growthMetrics),
    growthMeasurements: normalizeGrowthMeasurements(input.growthMeasurements),
    growthMoments: normalizeGrowthMoments(input.growthMoments),
    studyHomework: normalizeStudyHomework(input.studyHomework, stageOf),
    studyScores: normalizeStudyScores(input.studyScores, stageOf),
    studyKnowledge: normalizeStudyKnowledge(input.studyKnowledge),
    pets,
    habitRules: normalizeHabitRules(input.habitRules),
    habitObservations: normalizeHabitObservations(input.habitObservations),
    // 主题碎片：新字段，老数据补默认值，保证升级后不白屏
    // v32 迁移：旧阳光 / 通用碎片清零丢弃，仅保留 owned 与装备 / 试穿状态
    fragmentStates: (input.children ?? []).map((child) => {
      const state = normalizeFragmentState(
        (input.fragmentStates ?? []).find((item) => item?.childId === child.id),
        child.id,
        todayKey()
      )
      return legacyFragmentReset
        ? { ...state, energyEarned: 0, energySpent: 0, generic: 0 }
        : state
    }),
    // 星能：孩子级余额 / 当日计数与流水，按孩子隔离
    starEnergyStates: normalizeStarEnergyStates(input.starEnergyStates, todayKey()),
    starEnergyLogs: normalizeStarEnergyLogs(input.starEnergyLogs),
    // 孩子端 AI 伙伴聊天历史：本机分孩子存储，不上云、不与家长对话混写
    buddyChatMessagesByChild: normalizeBuddyChatMessages(input.buddyChatMessagesByChild),
    petMemories,
    petDex,
    petAdventures,
    chapterClaims,
    dayExemptions: normalizeDayExemptions(input.dayExemptions),
    settings: {
      parentPin: input.settings?.parentPin ?? DEFAULT_SETTINGS.parentPin,
      pinConfigured:
        input.settings?.pinConfigured ??
        Boolean(
          input.settings?.parentPin &&
            input.settings.parentPin !== DEFAULT_SETTINGS.parentPin
        ),
      autoLaunch: input.settings?.autoLaunch ?? DEFAULT_SETTINGS.autoLaunch,
      parent: {
        ...DEFAULT_SETTINGS.parent,
        ...(input.settings?.parent ?? {}),
        idleMinutes: clampNumber(
          input.settings?.parent?.idleMinutes,
          0,
          120,
          DEFAULT_SETTINGS.parent.idleMinutes
        )
      },
      checkin: {
        ...DEFAULT_SETTINGS.checkin,
        ...(input.settings?.checkin ?? {}),
        repair: resolveStreakRepairSettings(input.settings?.checkin)
      },
      display: {
        ...DEFAULT_SETTINGS.display,
        ...(input.settings?.display ?? {}),
        holidays: input.settings?.display?.holidays ?? []
      },
      tvCast: {
        ...DEFAULT_SETTINGS.tvCast,
        ...(input.settings?.tvCast ?? {}),
        times: normalizeTimes(input.settings?.tvCast?.times, DEFAULT_SETTINGS.tvCast.times),
        durationMinutes: clampNumber(
          input.settings?.tvCast?.durationMinutes,
          0,
          240,
          DEFAULT_SETTINGS.tvCast.durationMinutes
        ),
        refreshSeconds: clampNumber(
          input.settings?.tvCast?.refreshSeconds,
          30,
          300,
          DEFAULT_SETTINGS.tvCast.refreshSeconds
        ),
        powerOn: normalizePowerAction(
          input.settings?.tvCast?.powerOn,
          DEFAULT_SETTINGS.tvCast.powerOn
        ),
        powerOnSceneId: input.settings?.tvCast?.powerOnSceneId ?? '',
        powerOnSceneName: input.settings?.tvCast?.powerOnSceneName ?? '',
        powerOff: normalizePowerAction(
          input.settings?.tvCast?.powerOff,
          DEFAULT_SETTINGS.tvCast.powerOff
        ),
        powerOffSceneId: input.settings?.tvCast?.powerOffSceneId ?? '',
        powerOffSceneName: input.settings?.tvCast?.powerOffSceneName ?? '',
        weekendPush: normalizeWeekendPush(input.settings?.tvCast?.weekendPush)
      },
      tvClient: {
        ...DEFAULT_SETTINGS.tvClient,
        deviceId: input.settings?.tvClient?.deviceId ?? '',
        deviceName: input.settings?.tvClient?.deviceName ?? '',
        host: input.settings?.tvClient?.host ?? '',
        port: clampNumber(
          input.settings?.tvClient?.port,
          1,
          65535,
          DEFAULT_SETTINGS.tvClient.port
        ),
        token: input.settings?.tvClient?.token ?? '',
        appVersion: input.settings?.tvClient?.appVersion ?? '',
        installedAt:
          typeof input.settings?.tvClient?.installedAt === 'string'
            ? input.settings.tvClient.installedAt
            : null,
        lastSeenAt:
          typeof input.settings?.tvClient?.lastSeenAt === 'string'
            ? input.settings.tvClient.lastSeenAt
            : null,
        epicRequirePin:
          input.settings?.tvClient?.epicRequirePin ??
          DEFAULT_SETTINGS.tvClient.epicRequirePin
      },
      mi: {
        ...DEFAULT_SETTINGS.mi,
        ...(input.settings?.mi ?? {}),
        reminderTimes: normalizeReminderTimes(input.settings?.mi?.reminderTimes)
      },
      timer: {
        ...DEFAULT_SETTINGS.timer,
        ...(timerSettings ?? {}),
        warnMinutes: normalizeWarnMinutes(timerSettings?.warnMinutes),
        announce: timerSettings?.announce ?? DEFAULT_SETTINGS.timer.announce,
        autoOffTv: timerSettings?.autoOffTv ?? DEFAULT_SETTINGS.timer.autoOffTv,
        autoCast: timerSettings?.autoCast ?? DEFAULT_SETTINGS.timer.autoCast,
        tvDeviceId: timerSettings?.tvDeviceId ?? '',
        tvDeviceName: timerSettings?.tvDeviceName ?? ''
      },
      redeem: {
        ...DEFAULT_SETTINGS.redeem,
        ...(input.settings?.redeem ?? {})
      },
      epic: {
        ...DEFAULT_SETTINGS.epic,
        ...(input.settings?.epic ?? {})
      },
      assistant: {
        ...DEFAULT_SETTINGS.assistant,
        ...(input.settings?.assistant ?? {}),
        reminders: normalizeReminders(input.settings?.assistant?.reminders),
        weeklyDigestDay: Math.max(
          0,
          Math.min(6, Number(input.settings?.assistant?.weeklyDigestDay) || 0)
        ),
        reminderFires: normalizeReminderFires(input.settings?.assistant?.reminderFires),
        schoolReminder: normalizeSchoolReminder(input.settings?.assistant?.schoolReminder),
        deskCheck: normalizeDeskCheck(input.settings?.assistant?.deskCheck),
        lastSchoolReminderDate:
          typeof input.settings?.assistant?.lastSchoolReminderDate === 'string'
            ? input.settings.assistant.lastSchoolReminderDate
            : '',
        chatMessages: normalizeChatMessages(input.settings?.assistant?.chatMessages),
        coach: normalizeCoachSettings(input.settings?.assistant?.coach)
      },
      ai: {
        ...DEFAULT_SETTINGS.ai,
        ...(input.settings?.ai ?? {})
      },
      hardware: {
        ...DEFAULT_HARDWARE_SETTINGS,
        ...(input.settings?.hardware ?? {}),
        port: clampNumber(
          input.settings?.hardware?.port,
          1024,
          65535,
          DEFAULT_HARDWARE_SETTINGS.port
        ),
        devices: (input.settings?.hardware?.devices ?? []).filter(
          (device) => device && typeof device.id === 'string' && typeof device.tokenHash === 'string'
        ),
        cameraRetentionDays: clampNumber(
          input.settings?.hardware?.cameraRetentionDays,
          1,
          365,
          DEFAULT_HARDWARE_SETTINGS.cameraRetentionDays
        ),
        rfidBindings:
          input.settings?.hardware?.rfidBindings &&
          typeof input.settings.hardware.rfidBindings === 'object'
            ? input.settings.hardware.rfidBindings
            : {},
        terminal: normalizeTerminalSettings(input.settings?.hardware?.terminal),
        ai: {
          ...DEFAULT_HARDWARE_SETTINGS.ai,
          ...(input.settings?.hardware?.ai ?? {}),
          dailyLimit: clampNumber(
            input.settings?.hardware?.ai?.dailyLimit,
            0,
            200,
            DEFAULT_HARDWARE_SETTINGS.ai.dailyLimit
          )
        }
      },
      habit: {
        ...HABIT_DEFAULT_SETTINGS,
        ...(input.settings?.habit ?? {}),
        dailyLimit: clampNumber(
          input.settings?.habit?.dailyLimit,
          1,
          9,
          HABIT_DEFAULT_SETTINGS.dailyLimit
        ),
        civilDailyLimit: clampNumber(
          input.settings?.habit?.civilDailyLimit,
          1,
          9,
          HABIT_DEFAULT_SETTINGS.civilDailyLimit
        ),
        photoRetentionDays: clampNumber(
          input.settings?.habit?.photoRetentionDays,
          0,
          30,
          HABIT_DEFAULT_SETTINGS.photoRetentionDays
        ),
        rooms: normalizeHabitRooms(input.settings?.habit?.rooms)
      },
      // 小芽设置是本机界面偏好；老数据没有这一块，读的时候按默认补齐
      sprout: resolveSproutSettings(input.settings?.sprout),
      // 语音合成链与语音包：必须进白名单，否则重启时整块 voice 会被归一化丢掉
      voice: {
        ...(input.settings?.voice ?? {}),
        tts: normalizeVoiceTtsSettings(input.settings?.voice?.tts)
      },
      // 星能产出规则：缺失 / 非法回落默认值
      starEnergy: normalizeStarEnergyRules(input.settings?.starEnergy)
    }
  }

  // 多钱包一期：回填不按 schemaVersion 门控，任何版本读进来都能安全重跑
  const wallets = normalizeWalletData(data)
  data.wallets = wallets.data.wallets
  data.transfers = wallets.data.transfers
  data.ledger = wallets.data.ledger
  data.ledgerAllowances = wallets.data.ledgerAllowances

  if (!data.children.some((c) => c.id === data.activeChildId)) {
    data.activeChildId = data.children[0]?.id ?? null
  }
  // 旧字段迁移完成后不再写回，避免数据文件里同时存在两份计时
  delete (data as AppData & { screenSessions?: unknown[] }).screenSessions
  return data
}
