import type { Activity, AppData, BabyAPI, Goal, ScreenSession, WorkImage } from '@shared/types'
import { isAndroid } from './native'
import { DEFAULT_REWARDS, DEFAULT_SETTINGS, GOAL_RULES, WORK_ACTIVITIES, WORK_RULES } from './seed'

const STORAGE_KEY = 'baobei-kuai-zhang-da:data:v1'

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
    const raw = localStorage.getItem(STORAGE_KEY)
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

function normalizeScreenSessions(input: unknown): ScreenSession[] {
  if (!Array.isArray(input)) return []
  const now = Date.now()
  const sessions: ScreenSession[] = []
  for (const item of input) {
    if (!item || typeof item !== 'object') continue
    const raw = item as Partial<ScreenSession>
    if (
      typeof raw.id !== 'string' ||
      typeof raw.childId !== 'string' ||
      typeof raw.redemptionId !== 'string' ||
      typeof raw.startedAt !== 'string' ||
      typeof raw.endsAt !== 'string'
    ) {
      continue
    }
    const status = raw.status === 'finished' || raw.status === 'stopped' ? raw.status : 'running'
    // 已结束的计时只保留一天，避免数据文件长期堆积
    if (status !== 'running') {
      const ended = Date.parse(raw.endedAt ?? raw.endsAt)
      if (!Number.isFinite(ended) || now - ended > 24 * 60 * 60 * 1000) continue
    }
    sessions.push({
      id: raw.id,
      childId: raw.childId,
      redemptionId: raw.redemptionId,
      reward: raw.reward ?? '屏幕时间',
      device: raw.device ?? '屏幕',
      minutes: Math.max(1, Math.round(Number(raw.minutes) || 1)),
      startedAt: raw.startedAt,
      endsAt: raw.endsAt,
      status,
      warnedAt: raw.warnedAt,
      endedAt: raw.endedAt,
      tvOff: raw.tvOff,
      tvOffError: raw.tvOffError
    })
  }
  return sessions
}

function normalizeWarnMinutes(value: unknown): number {
  const num = Number(value)
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.screenTimer.warnMinutes
  return Math.min(15, Math.max(0, Math.round(num)))
}

export function normalizeData(input: AppData): AppData {
  // 旧数据（schemaVersion < 3）只有行为型项目，补上作品型默认模板，历史记录原样保留
  const legacyWork = (input.schemaVersion ?? 0) < 3
  // schemaVersion < 4 还没有目标类条目，补空数组与目标勋章规则
  const legacyGoal = (input.schemaVersion ?? 0) < 4
  const activities: Activity[] = (input.activities ?? []).map((activity) => {
    const type = activity.type ?? 'behavior'
    return {
      ...activity,
      category: activity.category ?? 'reading',
      type,
      group:
        type === 'work'
          ? activity.group ?? (activity.id === 'act_ai' ? 'ai' : 'code')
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

  const rules = [...(input.rules ?? [])]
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

  const data: AppData = {
    ...input,
    schemaVersion: 6,
    children: input.children ?? [],
    activities,
    goals,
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
    awards: input.awards ?? [],
    rewards: input.rewards ?? DEFAULT_REWARDS.map((reward) => ({ ...reward })),
    // 旧记录没有类型与核销状态，按已完成的普通奖励处理
    redemptions: (input.redemptions ?? []).map((record) => ({
      ...record,
      type: record.type ?? 'item',
      used: record.used ?? true
    })),
    screenSessions: normalizeScreenSessions(input.screenSessions),
    medalAdjustments: input.medalAdjustments ?? [],
    settings: {
      ...DEFAULT_SETTINGS,
      ...(input.settings ?? {}),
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
      screenTimer: {
        ...DEFAULT_SETTINGS.screenTimer,
        ...(input.settings?.screenTimer ?? {}),
        warnMinutes: normalizeWarnMinutes(input.settings?.screenTimer?.warnMinutes),
        announce: input.settings?.screenTimer?.announce ?? DEFAULT_SETTINGS.screenTimer.announce,
        autoOffTv: input.settings?.screenTimer?.autoOffTv ?? DEFAULT_SETTINGS.screenTimer.autoOffTv,
        tvDeviceId: input.settings?.screenTimer?.tvDeviceId ?? '',
        tvDeviceName: input.settings?.screenTimer?.tvDeviceName ?? ''
      }
    }
  }

  if (!data.children.some((c) => c.id === data.activeChildId)) {
    data.activeChildId = data.children[0]?.id ?? null
  }
  return data
}
