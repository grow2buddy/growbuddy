import type { AppData, Child, MemoryItem } from '../types'
import type { ChildStage } from '../epic'
import type { HealthCandidate, ChildDigestMetrics } from './stats'
import { collectDigestMetrics, projectHealth } from './stats'
import { memoryKindLabel, selectMemories } from './memory'
import { dateKey, weekdayCN } from './time'

export function stageLabel(stage?: ChildStage): string {
  switch (stage) {
    case 'middle':
      return '小学中年级'
    case 'upper':
      return '小学高年级'
    case 'junior':
      return '初中'
    default:
      return '小学低年级'
  }
}

function memoryLines(memories: MemoryItem[]): string {
  if (memories.length === 0) return '（暂无）'
  return memories
    .map((memory) => `- [${memoryKindLabel(memory.kind)}] ${memory.content}`)
    .join('\n')
}

export interface ChildDigestInput {
  metrics: ChildDigestMetrics
  health: HealthCandidate[]
  memories: MemoryItem[]
  contextText: string
}

export function buildChildDigestInput(
  data: AppData,
  childId: string,
  today: string,
  days = 7
): ChildDigestInput {
  const metrics = collectDigestMetrics(data, childId, today, days)
  const health = projectHealth(data, childId, today)
  const memories = selectMemories(data.memories, childId, {}, { limit: 20, maxChars: 1200 })
  const activityLines = metrics.activityStats
    .filter((stat) => stat.count > 0 || stat.weeklyGoal > 0)
    .map((stat) => {
      const parts = [`${stat.activity.name} ${stat.count}/${stat.weeklyGoal} 次`]
      if (stat.streak > 0) parts.push(`连续 ${stat.streak} 天`)
      if (!stat.lastDate) parts.push('近期无记录')
      return `- ${parts.join('，')}`
    })
  const workLines = metrics.works.map((work) => {
    const activity = data.activities.find((item) => item.id === work.activityId)
    const images = work.images?.length ? '（含图片）' : ''
    return `- ${work.date} ${activity?.name ?? '作品'}：${work.note?.trim() || '未填写说明'}${images}`
  })
  const goalLines = metrics.goals.map(
    (goal) =>
      `- ${goal.name}：${goal.progress}/${goal.target}${goal.unit}（${goal.status === 'done' ? '已完成' : `截止 ${goal.endDate}`}）`
  )
  const taskLines = metrics.activeTasks.map(
    (task) =>
      `- ${task.title}：${task.steps.filter((step) => step.done).length}/${task.steps.length} 步完成`
  )
  const runDone = metrics.taskRuns.filter((run) => run.status === 'done').length
  const awardLines = data.awards
    .filter((award) => award.childId === childId)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5)
    .map((award) => {
      const rule = data.rules.find((item) => item.id === award.ruleId)
      return `- ${award.date} 获得「${rule?.name ?? '勋章'}」`
    })
  const healthLines = health.map(
    (item) => `- ${item.title}：${item.detail}${item.refId ? `（refId=${item.refId}）` : ''}`
  )

  const contextText = [
    `孩子：${metrics.child.name}（${stageLabel(metrics.child.stage)}）`,
    `时间范围：${metrics.startDate} ~ ${metrics.today}（共 ${metrics.days} 天，今天是 ${weekdayCN(metrics.today)}）`,
    `打卡：共 ${metrics.totalCheckins} 次，覆盖 ${metrics.activeDays} 天`,
    '',
    '各项目：',
    activityLines.length > 0 ? activityLines.join('\n') : '（暂无）',
    '',
    '作品说明：',
    workLines.length > 0 ? workLines.join('\n') : '（暂无）',
    '',
    '长期目标：',
    goalLines.length > 0 ? goalLines.join('\n') : '（暂无）',
    '',
    '家庭任务：',
    taskLines.length > 0 ? taskLines.join('\n') : '（暂无）',
    `近 ${metrics.days} 天任务完成 ${runDone} 次`,
    '',
    '最近勋章：',
    awardLines.length > 0 ? awardLines.join('\n') : '（暂无）',
    '',
    '孩子长期记忆（家长可查看）：',
    memoryLines(memories),
    '',
    '项目健康检查候选（仅供建议，不要直接复述）：',
    healthLines.length > 0 ? healthLines.join('\n') : '（暂无）'
  ].join('\n')

  return { metrics, health, memories, contextText }
}

export interface ChildProfileContext {
  child: Child
  memories: MemoryItem[]
  text: string
}

/** 作品点评等单次调用的轻量上下文 */
export function buildChildProfileContext(
  data: AppData,
  childId: string,
  queryText?: string
): ChildProfileContext {
  const metrics = collectDigestMetrics(data, childId, dateKey(new Date()), 14)
  const memories = selectMemories(
    data.memories,
    childId,
    { text: queryText },
    { limit: 12, maxChars: 800 }
  )
  const activityNames = data.activities
    .filter((activity) => !activity.archived)
    .map((activity) => activity.name)
    .join('、')
  const text = [
    `孩子：${metrics.child.name}（${stageLabel(metrics.child.stage)}）`,
    `参与项目：${activityNames || '（暂无）'}`,
    `近 14 天打卡 ${metrics.totalCheckins} 次`,
    '长期记忆：',
    memoryLines(memories)
  ].join('\n')
  return { child: metrics.child, memories, text }
}
