import type { AppData } from '../../shared/types'
import type { TvBoardPayload } from '../../shared/tv'
import { buildFrameChildren, buildFrameTimers } from '../tvcast/board'

const WEEKDAY_LABELS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

/** 电视「今日打卡」数据，与投屏截图共用同一份看板构造 */
export function buildBoardPayload(data: AppData | null, now = new Date()): TvBoardPayload {
  const dateLabel = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日`
  return {
    now: now.toISOString(),
    dateLabel,
    weekdayLabel: WEEKDAY_LABELS[now.getDay()] ?? '',
    children: buildFrameChildren(data, 3),
    timers: buildFrameTimers(data, now),
    totalChildren: data?.children.length ?? 0
  }
}
