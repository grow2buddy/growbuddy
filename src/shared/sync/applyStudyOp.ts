/**
 * 桌面端应用手机端上行学习操作的纯函数实现。
 * 抽离到共享层便于单元测试；store.tsx 的 applyIncomingOp 直接调用这里。
 * 关键点：按 updatedAt / at 做幂等，避免手机端重试导致重复落库或重复累计复习 reps。
 */
import type { AppData } from '../types'
import type { StudyHomework, StudyRating } from '../study'
import { reviewKnowledgeCard } from '../study-logic'
import { findEquivalentCard } from '../study-knowledge'
import { nowISO } from '../date'

export interface StudyOpOutcome {
  data: AppData
  changed: boolean
  duplicate: boolean
  /** 本次复习落到的知识点卡片 id（仅 knowledge.review 填充），供桌面裁决结算星能 */
  cardId?: string
}

export function applyStudyHomeworkOp(
  data: AppData,
  record: StudyHomework
): StudyOpOutcome {
  if (!record?.id || !record.childId || !record.title?.trim()) {
    throw new Error('作业记录不完整')
  }
  const list = data.studyHomework ?? []
  const existing = list.find((item) => item.id === record.id)
  // 幂等：同一记录（updatedAt 未更新）重试时跳过
  if (existing && existing.updatedAt >= record.updatedAt) {
    return { data, changed: false, duplicate: true }
  }
  const next: StudyHomework = { ...record, updatedAt: record.updatedAt || nowISO() }
  return {
    data: {
      ...data,
      studyHomework: existing
        ? list.map((item) => (item.id === record.id ? next : item))
        : [...list, next]
    },
    changed: true,
    duplicate: false
  }
}

export function applyStudyKnowledgeReviewOp(
  data: AppData,
  payload: {
    childId?: string
    subject?: string
    name?: string
    rating?: StudyRating
    at?: string
  }
): StudyOpOutcome {
  const name = payload.name?.trim().slice(0, 16)
  if (!payload.childId || !payload.subject?.trim() || !name || !payload.rating) {
    throw new Error('知识点复习参数不完整')
  }
  const list = data.studyKnowledge ?? []
  // 归一化后再找：手机上说的「分数加减法」和电脑上记的「分数加减」是同一张卡
  const existing = findEquivalentCard(list, {
    childId: payload.childId,
    subject: payload.subject,
    name
  })
  // 幂等：同一复习事件（at 相同或更早）已应用则跳过，避免重试重复累计 reps
  if (existing && payload.at && existing.updatedAt >= payload.at) {
    return { data, changed: false, duplicate: true }
  }
  const card = reviewKnowledgeCard({
    existing,
    childId: payload.childId,
    subject: payload.subject,
    name: existing?.name ?? name,
    rating: payload.rating,
    at: payload.at
  })
  return {
    data: {
      ...data,
      studyKnowledge: existing
        ? list.map((item) => (item.id === existing.id ? card : item))
        : [...list, card]
    },
    changed: true,
    duplicate: false,
    cardId: card.id
  }
}
