import type {
  AppData,
  AssistantTask,
  BadgeAward,
  BadgeRule,
  Child,
  Recording,
  Redemption,
  Settings,
  Timer
} from '@shared/types'
import type { TaskSchedule } from '@shared/types'
import { deviceEmoji } from '../constants'
import { nowISO, uid } from '../date'
import { gameEmoji } from '../games/labels'
import { formatMoneyCN } from '../ledger'
import type { AllowanceGrant } from '../allowance'
import { buildTimer } from '../timer'

/** 零花钱自动到账提示：按孩子名字拼一条可读的 toast */
export function allowanceGrantMessage(grants: AllowanceGrant[], children: Child[]): string {
  const parts = grants.map((grant) => {
    const name = children.find((child) => child.id === grant.childId)?.name ?? '孩子'
    return `${name} ${formatMoneyCN(grant.amount)}`
  })
  return `零花钱已自动到账：${parts.join('、')}`
}

/** 同一规则可能一次补发多个等级，庆祝与播报只展示一次 */
export function uniqueAwardRules(awards: BadgeAward[], rules: BadgeRule[]): BadgeRule[] {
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
export function logCheckinWrite(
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

/** 删除作品打卡时同步清理图片文件，避免留下孤儿文件 */
export function removeImageFiles(paths: string[]): void {
  const api = window.babyAPI
  if (!api) return
  for (const path of paths) {
    if (path && !path.startsWith('data:')) void api.deleteWorkImage(path)
  }
}

/** 删除录屏记录时同步清理视频与封面文件 */
export function removeRecordingFiles(recordings: Recording[]): void {
  const api = window.babyAPI
  if (!api) return
  for (const recording of recordings) {
    if (recording?.path) void api.deleteRecording(recording.path, recording.thumb)
  }
}

/** 用一张屏幕时间券自动创建计时 */
export function buildRewardTimer(record: Redemption, settings: Settings): Timer {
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

export function hasRunningRewardTimer(data: AppData, childId: string, device: string): boolean {
  return (data.timers ?? []).some(
    (timer) =>
      timer.status === 'running' &&
      timer.source === 'reward' &&
      timer.childId === childId &&
      timer.device === device
  )
}

/** 用一份游戏时间券创建计时；不绑定设备，到点只提醒 */
export function buildGameTimer(record: Redemption): Timer {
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

export function hasRunningGameTimer(data: AppData, childId: string): boolean {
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
export function buildTaskFromIdea(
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
