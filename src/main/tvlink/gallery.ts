import type { AppData, Child } from '../../shared/types'
import { childrenForChannel } from '../../shared/childChannels'
import type { TvGalleryPayload, TvGalleryRecording, TvGalleryWork } from '../../shared/tv'
import type { TvMediaUrl } from './growth'

/** 展厅最多展示的条目，避免老电视一次加载过多图片 */
const WORK_LIMIT = 30
const RECORDING_LIMIT = 20

function resolveChild(data: AppData, childId: string | null): Child | undefined {
  const visible = childrenForChannel(data.children, 'tv')
  return (
    (childId ? visible.find((child) => child.id === childId) : undefined) ??
    visible.find((child) => child.id === data.activeChildId) ??
    visible[0]
  )
}

/** 电视「作品展厅」：作品照片与录屏 */
export function buildGalleryPayload(
  data: AppData,
  childId: string | null,
  mediaUrl: TvMediaUrl
): TvGalleryPayload | null {
  const child = resolveChild(data, childId)
  if (!child) return null

  const activityNames = new Map(
    data.activities.map((activity) => [activity.id, activity.name] as const)
  )
  const works: TvGalleryWork[] = data.checkins
    .filter((checkin) => checkin.childId === child.id && (checkin.images?.length ?? 0) > 0)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, WORK_LIMIT)
    .map((checkin) => ({
      id: checkin.id,
      title: activityNames.get(checkin.activityId) ?? '我的作品',
      ...(checkin.note ? { note: checkin.note } : {}),
      date: checkin.date,
      shared: Boolean(checkin.shared),
      images: (checkin.images ?? [])
        .map((image) => image.path)
        .filter((path) => Boolean(path) && !path.startsWith('data:'))
        .map((path) => mediaUrl('works', path))
    }))
    .filter((work) => work.images.length > 0)

  const recordings: TvGalleryRecording[] = (data.recordings ?? [])
    .filter((recording) => recording.childId === child.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, RECORDING_LIMIT)
    .map((recording) => ({
      id: recording.id,
      title: recording.title,
      date: recording.date,
      durationSec: recording.durationSec,
      video: mediaUrl('recordings', recording.path),
      ...(recording.thumb ? { thumb: mediaUrl('recordings', recording.thumb) } : {})
    }))

  return {
    children: childrenForChannel(data.children, 'tv').map((item) => ({
      id: item.id,
      name: item.name,
      avatar: item.avatar
    })),
    works,
    recordings
  }
}
