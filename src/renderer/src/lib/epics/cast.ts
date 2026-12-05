/**
 * 投屏看板用的史诗摘要。
 * 史诗包定义、关卡筛选与进度判断都在渲染层，这里算成极简卡片，
 * 经 IPC 推给主进程渲染投屏画面；不写进 AppData，不参与同步。
 */
import type { ChildStage } from '@shared/epic'
import type { AppData } from '@shared/types'
import type { TvEpicCard } from '@shared/tv'
import { todayKey } from '../date'
import { EPIC_PACKS } from './index'
import {
  chapterViews,
  completedStageIds,
  getEnrollment,
  isStageConfirmed,
  pendingStageIds,
  recordsOf,
  requiredStageIds
} from './progress'

function bandOf(data: AppData, childId: string, fallback?: ChildStage): ChildStage {
  const child = (data.children ?? []).find((item) => item.id === childId)
  return fallback ?? child?.stage ?? 'lower'
}

/** 单个孩子已开营史诗的卡片，最多 2 个：未通关的优先 */
export function epicCardsOf(data: AppData, childId: string): TvEpicCard[] {
  const today = todayKey()
  const cards: TvEpicCard[] = []
  for (const pack of EPIC_PACKS) {
    const enrollment = getEnrollment(data, childId, pack.id)
    if (!enrollment) continue
    const band = bandOf(data, childId, enrollment.stageBand)
    const required = requiredStageIds(pack, band)
    if (required.length === 0) continue
    const records = recordsOf(data, childId, pack.id)
    const completed = completedStageIds(data, childId, pack.id)
    const done = required.filter((id) => completed.has(id)).length
    const pendingSet = pendingStageIds(data, childId, pack.id)
    const pending = required.filter((id) => pendingSet.has(id)).length
    const views = chapterViews(pack, band, completed, records)
    const current = views.find((view) => view.done < view.total)
    const todayDone = records.filter((item) => isStageConfirmed(item) && item.date === today).length
    cards.push({
      packId: pack.id,
      title: pack.title,
      emoji: pack.emoji,
      done,
      total: required.length,
      chapter: current?.chapter.title,
      pending,
      todayDone,
      finished: done >= required.length
    })
  }
  cards.sort((a, b) => Number(Boolean(a.finished)) - Number(Boolean(b.finished)))
  return cards.slice(0, 2)
}

/** 按孩子 id 汇总，供一次 IPC 推送 */
export function epicCastSummary(data: AppData): Record<string, TvEpicCard[]> {
  const summary: Record<string, TvEpicCard[]> = {}
  for (const child of data.children ?? []) {
    const cards = epicCardsOf(data, child.id)
    if (cards.length > 0) summary[child.id] = cards
  }
  return summary
}
