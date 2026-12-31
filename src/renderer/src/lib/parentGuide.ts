import type { AppData } from '@shared/types'
import { activityAppliesToChild } from '@shared/activityScope'
import { activeGoals } from './goals'
import { addDays, diffDays, todayKey } from './date'

/** 可一键直达的家长中心页签（与 ParentPanel 的 PanelTab 对齐） */
export type GuideTarget =
  | 'children'
  | 'activities'
  | 'checkin'
  | 'goals'
  | 'study'
  | 'rewards'
  | 'badges'
  | 'habits'
  | 'works'
  | 'ledger'
  | 'assistant'

export interface GuideSuggestion {
  /** 直达页签 */
  target: GuideTarget
  /** 排序优先级，数字越小越靠前 */
  priority: number
  /** 建议标题 */
  title: string
  /** 现状 + 建议动作的一句说明 */
  detail: string
}

/** 最多同时展示的建议条数，避免卡片过长打扰 */
export const MAX_GUIDE_SUGGESTIONS = 4

function validActivities(data: AppData) {
  return data.activities.filter((activity) => !activity.archived)
}

function validRewards(data: AppData) {
  return data.rewards.filter((reward) => !reward.archived)
}

function validRules(data: AppData) {
  return data.rules.filter((rule) => rule.enabled !== false)
}

function validHabitRules(data: AppData) {
  return (data.habitRules ?? []).filter((rule) => rule.enabled !== false)
}

/** 近 7 天（含今天）该孩子的打卡次数 */
function recentCheckinCount(data: AppData, childId: string | null, today: string): number {
  if (!childId) return 0
  return data.checkins.filter((checkin) => {
    if (checkin.childId !== childId) return false
    const gap = diffDays(checkin.date, today)
    return gap >= 0 && gap <= 6
  }).length
}

/** 作品类记录：成长瞬间 + 录屏 + 身体数据 */
function workCount(data: AppData): number {
  return (
    (data.memories?.length ?? 0) +
    (data.recordings?.length ?? 0) +
    (data.growthMoments?.length ?? 0)
  )
}

/**
 * 根据当前使用情况生成家长端引导建议。
 * 只在某块功能尚未用起来、或近期活跃度偏低时产出对应条目；
 * 数据已较完整时返回空数组，由界面决定是否展示卡片。
 */
export function buildGuideSuggestions(
  data: AppData,
  childId: string | null,
  today = todayKey()
): GuideSuggestion[] {
  const suggestions: GuideSuggestion[] = []

  if (data.children.length === 0) {
    suggestions.push({
      target: 'children',
      priority: 1,
      title: '先把孩子信息建档',
      detail: '添加孩子的姓名、年级和头像，成长记录才挂到对应孩子名下。'
    })
  }

  if (validActivities(data).filter((item) => activityAppliesToChild(item, childId)).length === 0) {
    suggestions.push({
      target: 'activities',
      priority: 2,
      title: '添加日常打卡项目',
      detail: '把刷牙、阅读、运动等做成打卡项，孩子每天完成即可获得勋章。'
    })
  }

  if (childId && recentCheckinCount(data, childId, today) < 3) {
    suggestions.push({
      target: 'checkin',
      priority: 3,
      title: '近几天打卡偏少',
      detail: '看看是项目没安排，还是孩子忘了打卡；可到打卡管理提醒或调整项目。'
    })
  }

  if (childId && activeGoals(data, childId).length === 0) {
    suggestions.push({
      target: 'goals',
      priority: 4,
      title: '设一个进行中的成长目标',
      detail: '长周期目标（如读完一本书、坚持运动）可以单独跟踪进度。'
    })
  }

  if ((data.studyHomework ?? []).length === 0) {
    suggestions.push({
      target: 'study',
      priority: 5,
      title: '接入作业与学习记录',
      detail: '录入作业、批阅照片和成绩，沉淀知识点与复习安排。'
    })
  }

  if (validRewards(data).length === 0) {
    suggestions.push({
      target: 'rewards',
      priority: 6,
      title: '配置可兑换的奖励',
      detail: '设置孩子能用勋章兑换的礼物或特权，激励闭环才完整。'
    })
  }

  if (validRules(data).length === 0) {
    suggestions.push({
      target: 'badges',
      priority: 7,
      title: '配置勋章获取规则',
      detail: '定义哪些项目、目标或作品能拿到勋章，规则透明才好坚持。'
    })
  }

  if (validHabitRules(data).length === 0) {
    suggestions.push({
      target: 'habits',
      priority: 8,
      title: '建立家庭公约习惯',
      detail: '把作息、整理、家务等习惯设为提醒，未完成会按规则扣章并可修复。'
    })
  }

  if (workCount(data) === 0) {
    suggestions.push({
      target: 'works',
      priority: 9,
      title: '记录成长瞬间',
      detail: '把作品、录屏和身体数据归入作品集，形成可回看的成长档案。'
    })
  }

  if (data.ledger.length === 0) {
    suggestions.push({
      target: 'ledger',
      priority: 10,
      title: '开启零花钱记账',
      detail: '记录孩子的收支与自动发放，培养财商。'
    })
  }

  if (data.insights.length === 0) {
    suggestions.push({
      target: 'assistant',
      priority: 11,
      title: '找小芽助手聊聊',
      detail: '可以让助手汇总本周表现、生成提醒或练习建议。'
    })
  }

  return suggestions
    .sort((a, b) => a.priority - b.priority)
    .slice(0, MAX_GUIDE_SUGGESTIONS)
}

/** 供界面判断：近 7 天基准日（暴露出来便于测试） */
export function recentWindowStart(today: string): string {
  return addDays(today, -6)
}
