import type { AppData, Child, MemoryItem } from '../types'
import type { ChildStage } from '../epic'
import { activityAppliesToChild } from '../activityScope'
import type { HealthCandidate, ChildDigestMetrics, DigestComparison } from './stats'
import { buildDigestComparison, collectDigestMetrics, projectHealth } from './stats'
import { memoryKindLabel, selectMemories } from './memory'
import { buildAssistantNudges } from './nudge'
import { addDays, dateKey, weekdayCN } from './time'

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

/** 档案里填的具体年级；出练习题必须按它来，不能只用「低/中/高年级」这种粗档 */
export function gradeLabel(grade?: number | null): string {
  if (!grade) return ''
  const cn = ['零', '一', '二', '三', '四', '五', '六']
  if (grade >= 1 && grade <= 6) return `${cn[grade]}年级`
  if (grade === 7) return '初一'
  if (grade === 8) return '初二'
  if (grade === 9) return '初三'
  return `${grade}年级`
}

/** 「三年级（小学中年级）」这种组合标签，没有年级时退回学段 */
export function childStageText(child: { grade?: number | null; stage?: ChildStage }): string {
  const grade = gradeLabel(child.grade)
  const stage = stageLabel(child.stage)
  return grade ? `${grade}·${stage}` : stage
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
  comparison: DigestComparison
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
  const comparison = buildDigestComparison(data, childId, today, days)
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
  const comparisonLines = comparison.activities
    .filter((item) => item.current > 0 || item.previous > 0)
    .map(
      (item) =>
        `- ${item.name}：本周 ${item.current} 次，上一个 ${comparison.days} 天 ${item.previous} 次（目标每周 ${item.goal} 次）`
    )

  const contextText = [
    `孩子：${metrics.child.name}（${childStageText(metrics.child)}）`,
    `年级：${gradeLabel(metrics.child.grade) || `${stageLabel(metrics.child.stage)}（档案未填具体年级）`}`,
    `时间范围：${metrics.startDate} ~ ${metrics.today}（共 ${metrics.days} 天，今天是 ${weekdayCN(metrics.today)}）`,
    `打卡：共 ${metrics.totalCheckins} 次，覆盖 ${metrics.activeDays} 天`,
    `与上一个 ${comparison.days} 天对比：打卡 ${comparison.previousCheckins} → ${comparison.currentCheckins} 次，活跃天数 ${comparison.previousActiveDays} → ${comparison.currentActiveDays} 天`,
    '',
    '各项目（含与上一周期对比）：',
    activityLines.length > 0 ? activityLines.join('\n') : '（暂无）',
    comparisonLines.length > 0 ? comparisonLines.join('\n') : '（暂无对比数据）',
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

  return { metrics, health, memories, comparison, contextText }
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
    .filter((activity) => !activity.archived && activityAppliesToChild(activity, childId))
    .map((activity) => activity.name)
    .join('、')
  const text = [
    `孩子：${metrics.child.name}（${childStageText(metrics.child)}）`,
    `年级：${gradeLabel(metrics.child.grade) || `${stageLabel(metrics.child.stage)}（档案未填具体年级）`}`,
    `参与项目：${activityNames || '（暂无）'}`,
    `近 14 天打卡 ${metrics.totalCheckins} 次`,
    '长期记忆：',
    memoryLines(memories)
  ].join('\n')
  return { child: metrics.child, memories, text }
}

const WEEKDAY_CHARS = '日一二三四五六'

function reminderLines(data: AppData): string {
  const reminders = data.settings.assistant.reminders ?? []
  if (reminders.length === 0) return '（暂无）'
  return reminders
    .map((reminder) => {
      const weekdays =
        reminder.weekdays && reminder.weekdays.length > 0
          ? `周${reminder.weekdays.map((day) => WEEKDAY_CHARS[day]).join('、')}`
          : '每天'
      const owner = reminder.childId
        ? data.children.find((child) => child.id === reminder.childId)?.name ?? '孩子'
        : '全家'
      return `- ${reminder.title}：${reminder.times.join('、')}，${weekdays}，${
        reminder.enabled ? '启用' : '已关闭'
      }，${owner}`
    })
    .join('\n')
}

function taskLines(data: AppData): string {
  const tasks = data.assistantTasks.filter((task) => task.status === 'active')
  if (tasks.length === 0) return '（暂无）'
  return tasks
    .map((task) => {
      const owner = task.childId
        ? data.children.find((child) => child.id === task.childId)?.name ?? '孩子'
        : '全家'
      const steps =
        task.steps.length > 0
          ? `${task.steps.filter((step) => step.done).length}/${task.steps.length} 步完成`
          : '无步骤'
      return `- ${task.title}（${owner}，${steps}）`
    })
    .join('\n')
}

/** 对话上下文：在总结上下文中补充提醒、任务、本地建议与相对日期 */
export function buildAssistantContext(
  data: AppData,
  childId: string,
  question: string
): string {
  const today = dateKey(new Date())
  const digest = buildChildDigestInput(data, childId, today, 7)
  const memories = selectMemories(
    data.memories,
    childId,
    { text: question },
    { limit: 12, maxChars: 800 }
  )
  const children = data.children.map((child) => `${child.name}（id=${child.id}）`).join('、')
  const nudges = buildAssistantNudges(data, childId, today)
  return [
    digest.contextText,
    '',
    '与本次问题相关的记忆：',
    memoryLines(memories),
    '',
    '家庭成员：',
    children || '（暂无）',
    '',
    '当前提醒：',
    reminderLines(data),
    '',
    '进行中的家庭任务：',
    taskLines(data),
    '',
    '今日建议（本地规则，仅供参考）：',
    nudges.length > 0
      ? nudges.map((nudge) => `- ${nudge.title}：${nudge.detail}`).join('\n')
      : '（暂无）',
    '',
    `今天：${today}（${weekdayCN(today)}）；明天：${addDays(today, 1)}（${weekdayCN(
      addDays(today, 1)
    )}）`
  ].join('\n')
}
