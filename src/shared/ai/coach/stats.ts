import type {
  AppData,
  CoachCounter,
  CoachDayStats,
  CoachSettings,
  CoachStateEvent,
  Insight,
  TaskRun
} from '../../types'
import { addDays } from '../time'
import type {
  CoachCardData,
  CoachCardEvent,
  CoachCardVia,
  CoachGenEvent,
  CoachSource,
  CoachTrigger
} from './types'

/** 教练统计保留天数，与计划一致 */
export const COACH_STATS_KEEP_DAYS = 90
/** append-only 状态事件上限，避免 settings 无限增长 */
const COACH_EVENTS_MAX = 500

export function emptyCoachCounter(): CoachCounter {
  return {
    exposed: 0,
    opened: 0,
    adoptedTask: 0,
    adoptedReminder: 0,
    snoozed: 0,
    dismissed: 0,
    ai: 0,
    template: 0,
    parseFail: 0,
    genCall: 0
  }
}

export function emptyCoachDay(): CoachDayStats {
  return { notifySent: 0, notifySuppressed: 0, cards: {} }
}

export function emptyCoachSettings(): CoachSettings {
  return {
    enabled: false,
    notify: true,
    lastEvaluateSlot: '',
    lastNotifyDate: '',
    days: {},
    events: []
  }
}

export function coachCardKey(trigger: string, childId: string): string {
  return `${trigger}|${childId}`
}

function normalizeCounter(input: unknown): CoachCounter {
  const base = emptyCoachCounter()
  if (!input || typeof input !== 'object') return base
  const record = input as Record<string, unknown>
  for (const key of Object.keys(base) as (keyof CoachCounter)[]) {
    const value = Number(record[key])
    if (Number.isFinite(value) && value > 0) base[key] = Math.floor(value)
  }
  return base
}

/** 从旧数据读入时补齐教练设置，未知字段一律丢弃 */
export function normalizeCoachSettings(input: unknown): CoachSettings {
  const base = emptyCoachSettings()
  if (!input || typeof input !== 'object') return base
  const record = input as Record<string, unknown>
  const days: Record<string, CoachDayStats> = {}
  const rawDays = record.days
  if (rawDays && typeof rawDays === 'object') {
    for (const [date, value] of Object.entries(rawDays as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
      const day = emptyCoachDay()
      if (value && typeof value === 'object') {
        const dayRecord = value as Record<string, unknown>
        day.notifySent = Math.max(0, Math.floor(Number(dayRecord.notifySent) || 0))
        day.notifySuppressed = Math.max(0, Math.floor(Number(dayRecord.notifySuppressed) || 0))
        if (dayRecord.cards && typeof dayRecord.cards === 'object') {
          for (const [key, counter] of Object.entries(dayRecord.cards as Record<string, unknown>)) {
            day.cards[key] = normalizeCounter(counter)
          }
        }
      }
      days[date] = day
    }
  }
  const events: CoachStateEvent[] = []
  if (Array.isArray(record.events)) {
    for (const item of record.events) {
      if (!item || typeof item !== 'object') continue
      const event = item as Record<string, unknown>
      if (typeof event.at !== 'string' || typeof event.type !== 'string') continue
      if (!COACH_EVENT_TYPES.has(event.type)) continue
      events.push({
        type: event.type as CoachStateEvent['type'],
        at: event.at,
        ...(typeof event.refId === 'string' ? { refId: event.refId } : {})
      })
    }
  }
  return {
    enabled: record.enabled === true,
    notify: record.notify !== false,
    lastEvaluateSlot: typeof record.lastEvaluateSlot === 'string' ? record.lastEvaluateSlot : '',
    lastNotifyDate: typeof record.lastNotifyDate === 'string' ? record.lastNotifyDate : '',
    days,
    events: events.slice(-COACH_EVENTS_MAX)
  }
}

const COACH_EVENT_TYPES = new Set<string>([
  'notify_off',
  'notify_on',
  'coach_off',
  'coach_on',
  'assistant_off',
  'assistant_on',
  'task_removed'
])

export interface CoachMetricInput {
  date: string
  trigger?: string
  childId?: string
  event: CoachCardEvent | CoachGenEvent | 'notify_sent' | 'notify_suppressed'
  source?: CoachSource
}

/** 记一次教练事件：卡片类写入按触发+孩子聚合，通知类写入当日总量 */
export function recordCoachMetric(
  settings: CoachSettings,
  input: CoachMetricInput
): CoachSettings {
  const days = { ...settings.days }
  const day: CoachDayStats = { ...(days[input.date] ?? emptyCoachDay()) }
  if (input.event === 'notify_sent') {
    day.notifySent += 1
  } else if (input.event === 'notify_suppressed') {
    day.notifySuppressed += 1
  } else if (input.trigger && input.childId) {
    const key = coachCardKey(input.trigger, input.childId)
    const counter: CoachCounter = { ...(day.cards[key] ?? emptyCoachCounter()) }
    switch (input.event) {
      case 'exposed':
        counter.exposed += 1
        break
      case 'opened':
        counter.opened += 1
        break
      case 'adopted_task':
        counter.adoptedTask += 1
        break
      case 'adopted_reminder':
        counter.adoptedReminder += 1
        break
      case 'snoozed':
        counter.snoozed += 1
        break
      case 'dismissed':
        counter.dismissed += 1
        break
      case 'gen_call':
        counter.genCall += 1
        break
      case 'gen_parse_fail':
        counter.parseFail += 1
        break
      case 'gen_fallback':
        counter.template += 1
        break
      case 'gen_ok':
        counter.ai += 1
        break
    }
    day.cards = { ...day.cards, [key]: counter }
  }
  days[input.date] = day
  return { ...settings, days }
}

/** 10 秒内撤销采纳时回退计数，避免采纳率被撤销的卡片抬高 */
export function decrementCoachMetric(
  settings: CoachSettings,
  input: { date: string; trigger: string; childId: string; event: 'adopted_task' | 'adopted_reminder' }
): CoachSettings {
  const day = settings.days[input.date]
  if (!day) return settings
  const key = coachCardKey(input.trigger, input.childId)
  const counter = day.cards[key]
  if (!counter) return settings
  const field = input.event === 'adopted_task' ? 'adoptedTask' : 'adoptedReminder'
  if (counter[field] <= 0) return settings
  return {
    ...settings,
    days: {
      ...settings.days,
      [input.date]: {
        ...day,
        cards: { ...day.cards, [key]: { ...counter, [field]: counter[field] - 1 } }
      }
    }
  }
}

/** append-only 状态变更：关闭通知率与开关区分都靠它 */
export function appendCoachStateEvent(
  settings: CoachSettings,
  type: CoachStateEvent['type'],
  at: string,
  refId?: string
): CoachSettings {
  const events = [...settings.events, { type, at, ...(refId ? { refId } : {}) }]
  return { ...settings, events: events.slice(-COACH_EVENTS_MAX) }
}

/** 裁剪 90 天前的按日数据与事件 */
export function pruneCoachSettings(
  settings: CoachSettings,
  today: string,
  days = COACH_STATS_KEEP_DAYS
): CoachSettings {
  const cutoff = addDays(today, -days)
  const keptDays: Record<string, CoachDayStats> = {}
  for (const [date, value] of Object.entries(settings.days)) {
    if (date >= cutoff) keptDays[date] = value
  }
  const keptEvents = settings.events.filter((event) => event.at.slice(0, 10) >= cutoff)
  if (
    Object.keys(keptDays).length === Object.keys(settings.days).length &&
    keptEvents.length === settings.events.length
  ) {
    return settings
  }
  return { ...settings, days: keptDays, events: keptEvents }
}

function eachDate(from: string, to: string): string[] {
  const dates: string[] = []
  let cursor = from
  let guard = 0
  while (cursor <= to && guard < 400) {
    dates.push(cursor)
    cursor = addDays(cursor, 1)
    guard += 1
  }
  return dates
}

/** 汇总区间内的卡片计数 */
export function coachCountersInRange(
  settings: CoachSettings,
  from: string,
  to: string,
  filter?: { trigger?: string; childId?: string }
): CoachCounter {
  const total = emptyCoachCounter()
  for (const date of eachDate(from, to)) {
    const day = settings.days[date]
    if (!day) continue
    for (const [key, counter] of Object.entries(day.cards)) {
      const [trigger, childId] = key.split('|')
      if (filter?.trigger && trigger !== filter.trigger) continue
      if (filter?.childId && childId !== filter.childId) continue
      for (const field of Object.keys(total) as (keyof CoachCounter)[]) {
        total[field] += counter[field]
      }
    }
  }
  return total
}

export function coachNotifyTotals(
  settings: CoachSettings,
  from: string,
  to: string
): { sent: number; suppressed: number } {
  let sent = 0
  let suppressed = 0
  for (const date of eachDate(from, to)) {
    const day = settings.days[date]
    if (!day) continue
    sent += day.notifySent
    suppressed += day.notifySuppressed
  }
  return { sent, suppressed }
}

export interface CoachSuppressionResult {
  suppressed: boolean
  reason?: 'dismissed_twice' | 'snoozed' | 'adopted'
  until?: string
}

/**
 * 回灌抑制：
 * - 同一触发「不再提示」2 次 → 14 天不再出现；
 * - 「稍后」→ 3 天；
 * - 已采纳同一触发 → 7 天。
 */
export function coachSuppression(
  settings: CoachSettings,
  input: { childId: string; trigger: string; today: string }
): CoachSuppressionResult {
  const key = coachCardKey(input.trigger, input.childId)
  const lastDismissed = mostRecentDay(settings, key, 'dismissed', input.today, 14)
  if (lastDismissed) {
    const count = coachCountersInRange(settings, addDays(input.today, -13), input.today, {
      trigger: input.trigger,
      childId: input.childId
    }).dismissed
    if (count >= 2) {
      return {
        suppressed: true,
        reason: 'dismissed_twice',
        until: addDays(lastDismissed, 14)
      }
    }
  }
  const lastSnoozed = mostRecentDay(settings, key, 'snoozed', input.today, 3)
  if (lastSnoozed) {
    return { suppressed: true, reason: 'snoozed', until: addDays(lastSnoozed, 3) }
  }
  const lastAdopted = mostRecentAdoptDay(settings, key, input.today, 7)
  if (lastAdopted) {
    return { suppressed: true, reason: 'adopted', until: addDays(lastAdopted, 7) }
  }
  return { suppressed: false }
}

function mostRecentDay(
  settings: CoachSettings,
  key: string,
  field: 'dismissed' | 'snoozed',
  today: string,
  withinDays: number
): string | null {
  for (let offset = 0; offset < withinDays; offset += 1) {
    const date = addDays(today, -offset)
    const counter = settings.days[date]?.cards[key]
    if (counter && counter[field] > 0) return date
  }
  return null
}

function mostRecentAdoptDay(
  settings: CoachSettings,
  key: string,
  today: string,
  withinDays: number
): string | null {
  for (let offset = 0; offset < withinDays; offset += 1) {
    const date = addDays(today, -offset)
    const counter = settings.days[date]?.cards[key]
    if (counter && counter.adoptedTask + counter.adoptedReminder > 0) return date
  }
  return null
}

export interface CoachPriorityDecision {
  /** 建议的优先级偏移：值越大越靠后 */
  penalty: number
  /** 连续低采纳，停用该触发 */
  disabled: boolean
}

/**
 * 近 14 天采纳率 <5% 降优先级；28 天曝光 ≥20 且采纳为 0 时停用该触发。
 */
export function coachTriggerPriority(
  settings: CoachSettings,
  trigger: string,
  today: string
): CoachPriorityDecision {
  const recent = coachCountersInRange(settings, addDays(today, -13), today, { trigger })
  const exposures = recent.exposed
  const adopted = recent.adoptedTask + recent.adoptedReminder
  const penalty = exposures >= 20 && adopted / exposures < 0.05 ? 3 : 0
  const long = coachCountersInRange(settings, addDays(today, -27), today, { trigger })
  const disabled = long.exposed >= 20 && long.adoptedTask + long.adoptedReminder === 0
  return { penalty, disabled }
}

/** 家庭近 14 天关闭率：关闭数 / 曝光数 >50% 时降频并停发通知 */
export function coachFamilyCloseRate(
  settings: CoachSettings,
  today: string
): { closeRate: number; degrade: boolean } {
  const recent = coachCountersInRange(settings, addDays(today, -13), today)
  const exposures = recent.exposed
  if (exposures === 0) return { closeRate: 0, degrade: false }
  const closeRate = recent.dismissed / exposures
  return { closeRate, degrade: closeRate > 0.5 }
}

/** 读取 insight 上的教练卡片数据 */
export function coachDataOf(insight: Insight): CoachCardData | null {
  const data = insight.data
  if (!data || typeof data !== 'object') return null
  const coach = (data as { coach?: unknown }).coach
  if (!coach || typeof coach !== 'object') return null
  return coach as CoachCardData
}

/**
 * 卡片事件落库：打开必须同时补曝光，避免 M1 打开率 >100%；
 * 已记录过的曝光/打开直接返回 null，由调用方跳过。
 * via 记录来源，用于拆分「卡片曝光后打开」与「通知直点打开」。
 */
export function applyCoachCardEvent(
  card: CoachCardData,
  event: CoachCardEvent,
  at: string,
  snoozedUntil?: string,
  via: CoachCardVia = 'card'
): { card: CoachCardData; counted: CoachCardEvent[] } | null {
  if (event === 'exposed') {
    if (card.exposedAt) return null
    return {
      card: {
        ...card,
        exposedAt: at,
        exposedVia: via,
        state: card.state === 'unread' ? 'exposed' : card.state
      },
      counted: ['exposed']
    }
  }
  if (event === 'opened') {
    if (card.openedAt) return null
    const first = !card.exposedAt
    return {
      card: {
        ...card,
        openedAt: at,
        openedVia: via,
        exposedAt: card.exposedAt ?? at,
        exposedVia: card.exposedVia ?? via,
        state: 'opened'
      },
      counted: first ? ['exposed', 'opened'] : ['opened']
    }
  }
  if (event === 'snoozed') {
    return { card: { ...card, state: 'snoozed', snoozedUntil }, counted: ['snoozed'] }
  }
  if (event === 'dismissed') {
    return { card: { ...card, state: 'dismissed', dismissedAt: at }, counted: ['dismissed'] }
  }
  return null
}

/** 通知发出时间只记第一次，供 M4 与 exposedAt 取较早者 */
export function markCoachCardNotified(card: CoachCardData, at: string): CoachCardData {
  if (card.notifiedAt) return card
  return { ...card, notifiedAt: at }
}

export interface CoachAdoptionOutcome {
  taskId: string
  createdAt: string
  adoptedAt?: string
  /** 只有 task_runs.status='done' 且落在 7×24 小时内才算完成 */
  completedWithin7d: boolean
  source: 'live' | 'snapshot'
  doneRunAt?: string
  /** adoptedAt 与 createdAt 偏差超过 5 分钟，需要写日志 */
  mismatch: boolean
}

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
const ADOPT_DRIFT_MS = 5 * 60 * 1000

/**
 * 采纳任务的 7 日完成结论：
 * 先看在线任务与 task_runs；任务已被删除时回落到 insight.data.coach.adoptedTask 快照，
 * 保证 deleteAssistantTask 级联清理后仍可复算。
 */
export function coachAdoptionOutcome(
  data: AppData,
  insight: Insight
): CoachAdoptionOutcome | null {
  const coach = coachDataOf(insight)
  const taskId = insight.adoptedTaskId ?? coach?.adoptedTask?.id
  if (!taskId) return null
  const task = data.assistantTasks.find((item) => item.id === taskId)
  const snapshot = coach?.adoptedTask
  const adoptedAt = coach?.adoptedAt ?? snapshot?.adoptedAt
  if (task) {
    const start = Date.parse(task.createdAt)
    const done = data.taskRuns
      .filter((run) => run.taskId === task.id && run.status === 'done')
      .sort((a, b) => a.at.localeCompare(b.at))[0]
    const completedWithin7d = Boolean(
      done && Number.isFinite(start) && Date.parse(done.at) <= start + SEVEN_DAYS_MS
    )
    const mismatch = Boolean(
      adoptedAt && Number.isFinite(start) && Math.abs(Date.parse(adoptedAt) - start) > ADOPT_DRIFT_MS
    )
    return {
      taskId,
      createdAt: task.createdAt,
      adoptedAt,
      completedWithin7d,
      source: 'live',
      doneRunAt: done?.at,
      mismatch
    }
  }
  if (!snapshot) return null
  return {
    taskId,
    createdAt: snapshot.createdAt,
    adoptedAt: snapshot.adoptedAt ?? adoptedAt,
    completedWithin7d: snapshot.completedWithin7d === true,
    source: 'snapshot',
    doneRunAt: snapshot.doneRunAt,
    mismatch: false
  }
}

/** 任务被删除前写入快照，保住 M3 可复算 */
export function snapshotCoachTaskBeforeRemoval(
  data: AppData,
  taskId: string,
  at: string
): AppData {
  const insights = data.insights.map((insight) => {
    const coach = coachDataOf(insight)
    const linked = insight.adoptedTaskId === taskId || coach?.adoptedTask?.id === taskId
    if (!linked || !coach) return insight
    const task = data.assistantTasks.find((item) => item.id === taskId)
    const runs = data.taskRuns.filter(
      (run): run is TaskRun => run.taskId === taskId
    )
    const done = runs
      .filter((run) => run.status === 'done')
      .sort((a, b) => a.at.localeCompare(b.at))[0]
    const createdAt = task?.createdAt ?? coach.adoptedTask?.createdAt ?? at
    const start = Date.parse(createdAt)
    const completedWithin7d = Boolean(
      done && Number.isFinite(start) && Date.parse(done.at) <= start + SEVEN_DAYS_MS
    )
    return {
      ...insight,
      data: {
        ...(insight.data as Record<string, unknown>),
        coach: {
          ...coach,
          adoptedTask: {
            id: taskId,
            title: task?.title ?? coach.adoptedTask?.title ?? '',
            createdAt,
            adoptedAt: coach.adoptedAt,
            removedAt: at,
            completedWithin7d,
            doneRunAt: done?.at,
            runCount: runs.length
          }
        }
      }
    }
  })
  return { ...data, insights }
}

export interface CoachMetrics {
  /** 1 曝光→打开 */
  openRate: number
  /** 2 采纳率 */
  adoptRate: number
  /** 3 采纳任务 7 日完成率 */
  task7dCompletionRate: number
  /** 4 3 天未打卡孩子 48 小时内恢复率 */
  recoveryRate: number
  /** 5 通知关闭率（只算 notify true→false；开关关闭单列） */
  notifyCloseRate: number
  /** 5b 教练总开关关闭次数（单独统计，不并入关闭率） */
  coachOffEvents: number
  /** 5c 助手总开关关闭次数（单独统计） */
  assistantOffEvents: number
  /** 6 模型降级率：模板卡片 / 生成次数 */
  fallbackRate: number
  /** 7 JSON 解析失败率：解析失败 / 模型调用次数 */
  parseFailRate: number
  /** 8 每户每日最大通知条数 */
  notifyPerDayMax: number
  /** 1a 卡片曝光后打开率：卡片曝光中由卡片内打开的占比 */
  openRateByCard: number
  /** 1b 通知直点打开率：发出通知的卡片中被通知点击打开的占比 */
  openRateByNotification: number
}

/** 四周复盘所需指标，全部从本地 settings + insights + checkins 复算 */
export function coachMetrics(
  data: AppData,
  today: string,
  windowDays = 28
): CoachMetrics {
  const settings = data.settings.assistant.coach
  const from = addDays(today, -(windowDays - 1))
  const counters = coachCountersInRange(settings, from, today)
  const generations = counters.ai + counters.template
  const openRate = counters.exposed === 0 ? 0 : counters.opened / counters.exposed
  const adoptRate =
    counters.exposed === 0 ? 0 : (counters.adoptedTask + counters.adoptedReminder) / counters.exposed
  const fallbackRate = generations === 0 ? 0 : counters.template / generations
  const parseFailRate = counters.genCall === 0 ? 0 : counters.parseFail / counters.genCall

  let adoptedTasks = 0
  let completedTasks = 0
  // M1 子口径：卡片曝光后打开 vs 通知直点打开，主口径仍用合并 openRate
  let cardExposed = 0
  let cardOpened = 0
  let notifiedCards = 0
  let notifiedOpened = 0
  // M4 按 R1「每孩首触发」口径：同一孩子只取最早送达的 inactive_3d 卡片
  const firstInactive = new Map<string, { insight: Insight; card: CoachCardData }>()
  for (const insight of data.insights) {
    const coach = coachDataOf(insight)
    if (!coach) continue
    if (insight.date < from || insight.date > today) continue
    if (coach.exposedVia === 'card') cardExposed += 1
    if (coach.openedVia === 'card') cardOpened += 1
    if (coach.notifiedAt) {
      notifiedCards += 1
      if (coach.openedVia === 'notification') notifiedOpened += 1
    }
    if (coach.trigger === 'inactive_3d' && (coach.exposedAt || coach.notifiedAt || coach.state !== 'unread')) {
      const childId = insight.childId ?? String(coach.facts.childId)
      const existing = firstInactive.get(childId)
      if (!existing || Date.parse(insight.at) < Date.parse(existing.insight.at)) {
        firstInactive.set(childId, { insight, card: coach })
      }
    }
    const outcome = coachAdoptionOutcome(data, insight)
    if (outcome) {
      adoptedTasks += 1
      if (outcome.completedWithin7d) completedTasks += 1
    }
  }

  let inactiveTriggers = 0
  let recovered = 0
  for (const { insight, card } of firstInactive.values()) {
    inactiveTriggers += 1
    // 「曝光或通知先发生者」：通知点击后可能还没曝光过
    const start = Math.min(
      ...[card.exposedAt, card.notifiedAt, insight.at]
        .map((value) => (value ? Date.parse(value) : Number.NaN))
        .filter((value) => Number.isFinite(value))
    )
    if (!Number.isFinite(start)) continue
    const childId = insight.childId ?? String(card.facts.childId)
    const hit = data.checkins.some(
      (checkin) =>
        checkin.childId === childId &&
        checkin.repair !== true &&
        Date.parse(checkin.at) > start &&
        Date.parse(checkin.at) <= start + 48 * 60 * 60 * 1000
    )
    if (hit) recovered += 1
  }

  const notify = coachNotifyTotals(settings, from, today)
  const offEvents = settings.events.filter((event) => event.at.slice(0, 10) >= from)
  const notifyOff = offEvents.filter((event) => event.type === 'notify_off').length
  // 单户数据：收到过通知且发生过 true→false 即视为关闭；没有发送过通知则不计入分母
  const notifyCloseRate = notify.sent === 0 ? 0 : notifyOff > 0 ? 1 : 0
  let notifyPerDayMax = 0
  for (const day of Object.values(settings.days)) {
    if (day.notifySent > notifyPerDayMax) notifyPerDayMax = day.notifySent
  }

  return {
    openRate,
    adoptRate,
    task7dCompletionRate: adoptedTasks === 0 ? 0 : completedTasks / adoptedTasks,
    recoveryRate: inactiveTriggers === 0 ? 0 : recovered / inactiveTriggers,
    notifyCloseRate,
    coachOffEvents: offEvents.filter((event) => event.type === 'coach_off').length,
    assistantOffEvents: offEvents.filter((event) => event.type === 'assistant_off').length,
    fallbackRate,
    parseFailRate,
    notifyPerDayMax,
    openRateByCard: cardExposed === 0 ? 0 : cardOpened / cardExposed,
    openRateByNotification: notifiedCards === 0 ? 0 : notifiedOpened / notifiedCards
  }
}

/** 某触发采纳任务的 7 日完成率：低于 30% 时动作从任务降为提醒 */
export function coachTaskCompletionRate(
  data: AppData,
  trigger: string,
  today: string,
  days = 28
): { rate: number; samples: number } {
  const from = addDays(today, -(days - 1))
  let adopted = 0
  let completed = 0
  for (const insight of data.insights) {
    const coach = coachDataOf(insight)
    if (!coach || coach.trigger !== trigger) continue
    if (insight.date < from || insight.date > today) continue
    const outcome = coachAdoptionOutcome(data, insight)
    if (!outcome) continue
    adopted += 1
    if (outcome.completedWithin7d) completed += 1
  }
  return { rate: adopted === 0 ? 0 : completed / adopted, samples: adopted }
}

/** 同一触发 7 天内事实没变就不重复出卡 */
export function coachFactsFingerprint(facts: Record<string, string | number | boolean>): string {
  const keys = Object.keys(facts)
    .filter((key) => !['dataDate', 'childName'].includes(key))
    .sort()
  return keys.map((key) => `${key}=${String(facts[key])}`).join('|')
}

export function coachRecentlyShown(
  data: AppData,
  input: { childId: string; trigger: string; today: string; facts: Record<string, string | number | boolean> }
): boolean {
  const since = addDays(input.today, -6)
  const fingerprint = coachFactsFingerprint(input.facts)
  return data.insights.some((insight) => {
    if (insight.childId !== input.childId) return false
    if (insight.date < since) return false
    const coach = coachDataOf(insight)
    if (!coach || coach.trigger !== input.trigger) return false
    return coachFactsFingerprint(coach.facts) === fingerprint
  })
}
