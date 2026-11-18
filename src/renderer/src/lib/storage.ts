import type {
  Activity,
  AppData,
  BabyAPI,
  BadgeRule,
  Goal,
  LedgerEntry,
  Timer,
  TimerPreset,
  WorkImage
} from '@shared/types'
import { deviceEmoji, rewardCategoryOf } from './constants'
import { isAndroid } from './native'
import {
  DEFAULT_REWARDS,
  DEFAULT_RULES,
  DEFAULT_SETTINGS,
  DEFAULT_TIMER_PRESETS,
  GOAL_RULES,
  LEDGER_ACTIVITIES,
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

export async function saveData(data: AppData): Promise<void> {
  const bridge = api()
  try {
    if (bridge) {
      await bridge.saveData(data)
      return
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    localStorage.removeItem(LEGACY_STORAGE_KEY)
  } catch (error) {
    console.error('保存数据失败', error)
  }
}

function normalizeReminderTimes(times: unknown): string[] {
  if (!Array.isArray(times)) return [...DEFAULT_SETTINGS.mi.reminderTimes]
  const valid = times
    .filter(
      (time): time is string =>
        typeof time === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(time)
    )
    .map((time) => time.padStart(5, '0'))
  return Array.from(new Set(valid)).sort()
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
      checkinId: typeof raw.checkinId === 'string' ? raw.checkinId : undefined
    })
  }
  return entries
}

export function normalizeData(input: AppData): AppData {
  const version = input.schemaVersion ?? 0
  // 旧数据（schemaVersion < 3）只有行为型项目，补上作品型默认模板，历史记录原样保留
  const legacyWork = version < 3
  // schemaVersion < 4 还没有目标类条目，补空数组与目标勋章规则
  const legacyGoal = version < 4
  // schemaVersion < 9 还没有周期重复勋章，补默认长期目标
  const legacyLongTerm = version < 9
  // schemaVersion < 10 还没有记账本，补内置记账项目与相关勋章
  const legacyLedger = version < 10
  // schemaVersion < 11 冰淇淋默认成本从 1 枚调整为 2 枚
  const legacyIceCream = version < 11
  const activities: Activity[] = (input.activities ?? []).map((activity) => {
    const type = activity.type ?? 'behavior'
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
          : undefined
    }
  })
  if (legacyWork) {
    for (const template of WORK_ACTIVITIES) {
      if (!activities.some((activity) => activity.id === template.id)) {
        activities.push({ ...template })
      }
    }
  }
  if (legacyLedger) {
    for (const template of LEDGER_ACTIVITIES) {
      if (!activities.some((activity) => activity.id === template.id)) {
        activities.push({ ...template })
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

  const legacySettings = input.settings as
    | (AppData['settings'] & { screenTimer?: AppData['settings']['timer'] })
    | undefined
  const timerSettings = legacySettings?.timer ?? legacySettings?.screenTimer

  const data: AppData = {
    ...input,
    schemaVersion: 14,
    children: (input.children ?? []).map((child) => ({
      ...child,
      stage: child.stage ?? 'lower'
    })),
    activities,
    goals,
    ledger: normalizeLedger(input.ledger),
    checkins: (input.checkins ?? []).map((checkin) => {
      // 早期作品打卡只有单图字段 image，升级为 images 数组
      const legacy = checkin as typeof checkin & { image?: WorkImage }
      if (!legacy.images && legacy.image) {
        const { image, ...rest } = legacy
        return { ...rest, images: [image] }
      }
      return checkin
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
        category: reward.category ?? rewardCategoryOf(cost),
        stock: reward.stock === undefined ? null : reward.stock,
        stockLimit:
          reward.stockLimit ?? (reward.stockReset ? reward.stock : null),
        stockReset: reward.stockReset ?? null,
        stockPeriod: reward.stockPeriod ?? null,
        allowedMonths: Array.isArray(reward.allowedMonths) ? reward.allowedMonths : null,
        allowedDays:
          reward.allowedDays === 'rest' || reward.allowedDays === 'weekday'
            ? reward.allowedDays
            : null
      }
    }),
    // 旧记录没有类型与核销状态，按已完成的普通奖励处理
    redemptions: (input.redemptions ?? []).map((record) => ({
      ...record,
      type: record.type ?? 'item',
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
                typeof item.tell.confirmedAt === 'string' ? item.tell.confirmedAt : undefined
            }
          : undefined
    })),
    settings: {
      parentPin: input.settings?.parentPin ?? DEFAULT_SETTINGS.parentPin,
      autoLaunch: input.settings?.autoLaunch ?? DEFAULT_SETTINGS.autoLaunch,
      checkin: {
        ...DEFAULT_SETTINGS.checkin,
        ...(input.settings?.checkin ?? {})
      },
      display: {
        ...DEFAULT_SETTINGS.display,
        ...(input.settings?.display ?? {}),
        holidays: input.settings?.display?.holidays ?? []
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
      }
    }
  }

  if (!data.children.some((c) => c.id === data.activeChildId)) {
    data.activeChildId = data.children[0]?.id ?? null
  }
  // 旧字段迁移完成后不再写回，避免数据文件里同时存在两份计时
  delete (data as AppData & { screenSessions?: unknown[] }).screenSessions
  return data
}
