import type { AppData } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import type { TvEpicPendingItem, TvEpicPendingPayload } from '../../shared/tv'

/** 还没有被家人点亮的「讲给家人听」关卡 */
export function pendingTellRecords(data: AppData) {
  return (data.epicStageRecords ?? []).filter(
    (record) => record.tell && !record.tell.confirmedAt
  )
}

/** 电视「亲子点亮」待处理列表；childId 为空时展示全部孩子 */
export function buildEpicPendingPayload(
  data: AppData,
  childId: string | null
): TvEpicPendingPayload {
  const visible = childrenForChannel(data.children, 'tv')
  const visibleIds = new Set(visible.map((child) => child.id))
  const childNames = new Map(visible.map((child) => [child.id, child.name] as const))
  const items: TvEpicPendingItem[] = pendingTellRecords(data)
    .filter((record) => visibleIds.has(record.childId))
    .filter((record) => !childId || record.childId === childId)
    .sort((a, b) => (b.tell?.requestedAt ?? '').localeCompare(a.tell?.requestedAt ?? ''))
    .map((record) => ({
      recordId: record.id,
      childId: record.childId,
      childName: childNames.get(record.childId) ?? '孩子',
      stageTitle: record.stageTitle,
      stageEmoji: record.stageEmoji,
      date: record.date,
      requestedAt: record.tell?.requestedAt ?? record.at
    }))
  return {
    requirePin: data.settings.tvClient?.epicRequirePin !== false,
    children: visible.map((child) => ({
      id: child.id,
      name: child.name,
      avatar: child.avatar
    })),
    items
  }
}
