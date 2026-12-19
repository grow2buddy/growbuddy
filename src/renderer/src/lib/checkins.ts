import type { AppData, BadgeAward, Checkin, Goal } from '@shared/types'
import { revokeUnsupportedAwards } from './badges'
import { nowISO } from './date'

export interface UndoCheckinResult {
  data: AppData
  /** 被撤销的打卡记录 */
  removed: Checkin
  /** 因撤销而回退了进度的目标名称 */
  rollbackGoals: string[]
  /** 因撤销而同步收回的勋章 */
  revoked: BadgeAward[]
}

/** 找到该次打卡自动推进的目标进度记录（取最后一条匹配记录） */
function checkinProgressIndex(goal: Goal, checkin: Checkin): number {
  for (let index = goal.history.length - 1; index >= 0; index -= 1) {
    const entry = goal.history[index]
    if (entry.by !== 'checkin' || entry.date !== checkin.date) continue
    return index
  }
  return -1
}

/**
 * 撤销一条打卡：
 * - 删除打卡记录
 * - 回退该打卡自动推进的进行中目标进度（已完成/已放弃目标保持原状）
 * - 重新核对勋章，收回因此不再满足条件的勋章
 * 返回 null 表示记录不存在。
 */
export function undoCheckinInData(data: AppData, checkinId: string): UndoCheckinResult | null {
  const removed = data.checkins.find((item) => item.id === checkinId)
  if (!removed) return null

  const rollbackGoals: string[] = []
  const goals = (data.goals ?? []).map((goal) => {
    if (goal.childId !== removed.childId || goal.status !== 'active') return goal
    if (goal.boundActivityId !== removed.activityId) return goal
    const index = checkinProgressIndex(goal, removed)
    if (index < 0) return goal
    const entry = goal.history[index]
    rollbackGoals.push(goal.name)
    return {
      ...goal,
      progress: Math.max(0, goal.progress - Math.max(0, entry.amount)),
      updatedAt: nowISO(),
      history: goal.history.filter((_, itemIndex) => itemIndex !== index)
    }
  })

  const withoutCheckin: AppData = {
    ...data,
    checkins: data.checkins.filter((item) => item.id !== checkinId),
    goals
  }
  const checked = revokeUnsupportedAwards(withoutCheckin, {
    source: { kind: 'checkin', id: removed.id, occurredAt: removed.at }
  })

  return {
    data: checked.data,
    removed,
    rollbackGoals,
    revoked: checked.revoked
  }
}
