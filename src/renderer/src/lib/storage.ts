import type { Activity, AppData, BabyAPI, Goal, WorkImage } from '@shared/types'
import { DEFAULT_REWARDS, DEFAULT_SETTINGS, GOAL_RULES, WORK_ACTIVITIES, WORK_RULES } from './seed'

const STORAGE_KEY = 'baobei-kuai-zhang-da:data:v1'

function api(): BabyAPI | undefined {
  return (window as Window & { babyAPI?: BabyAPI }).babyAPI
}

export function isElectron(): boolean {
  return Boolean(api())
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
    schemaVersion: 5,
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
      }
    }
  }

  if (!data.children.some((c) => c.id === data.activeChildId)) {
    data.activeChildId = data.children[0]?.id ?? null
  }
  return data
}
