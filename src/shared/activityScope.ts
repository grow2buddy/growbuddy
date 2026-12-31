import type { Activity } from './types'

/**
 * 打卡项目是否适用于某个孩子。
 * 未限定（缺省或空数组）表示全家共用；限定了就只对列出的孩子生效。
 * 传了孩子 id 但项目没有任何孩子范围的，视为全家——老数据无需迁移。
 */
export function activityAppliesToChild(
  activity: Pick<Activity, 'childIds'>,
  childId?: string | null
): boolean {
  const ids = activity.childIds
  if (!ids || ids.length === 0) return true
  if (!childId) return true
  return ids.includes(childId)
}

/** 从一份项目清单里挑出这个孩子看得见的部分（归档状态由调用方另行处理） */
export function activitiesForChild<T extends Pick<Activity, 'childIds'>>(
  activities: readonly T[],
  childId?: string | null
): T[] {
  return activities.filter((activity) => activityAppliesToChild(activity, childId))
}

/**
 * 表单保存时归一化：全选或一个都没选都存 undefined（= 全家），
 * 避免出现「只勾了一个孩子」以外的模糊状态。
 */
export function normalizeActivityChildIds(
  ids: readonly string[] | null | undefined,
  allChildIds: readonly string[] = []
): string[] | undefined {
  const picked = [...new Set((ids ?? []).filter((id) => id))].sort()
  if (picked.length === 0) return undefined
  const all = [...new Set(allChildIds.filter((id) => id))].sort()
  if (all.length > 0 && picked.length === all.length && picked.every((id, index) => id === all[index])) {
    return undefined
  }
  return picked
}

/** 家长端项目卡片上的一句话：全家共用 / 适用哪几个孩子 */
export function activityChildScopeText(
  activity: Pick<Activity, 'childIds'>,
  childNameOf: (id: string) => string | undefined
): string {
  const ids = activity.childIds ?? []
  if (ids.length === 0) return '全家共用'
  const names = ids.map((id) => childNameOf(id)).filter((name): name is string => Boolean(name))
  // 名字查不到说明挂着已删除孩子的 id（正常删档会摘掉，这里只兜历史脏数据）
  if (names.length === 0) return '只给 已删除的孩子'
  return `只给 ${names.join('、')}`
}
