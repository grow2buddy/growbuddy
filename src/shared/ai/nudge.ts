import type { AppData } from '../types'
import { activityAppliesToChild } from '../activityScope'
import { addDays, startOfWeekKey } from './time'

export interface AssistantNudge {
  id: string
  icon: string
  title: string
  detail: string
  /** 可直接带入对话的问题；空字符串表示只是设置提示 */
  prompt: string
}

/** 纯本地规则生成的小芽建议：不调用模型、不写入洞察库 */
export function buildAssistantNudges(
  data: AppData,
  childId: string,
  today: string
): AssistantNudge[] {
  const nudges: AssistantNudge[] = []
  const child = data.children.find((item) => item.id === childId)
  const childName = child?.name ?? '孩子'
  const childCheckins = data.checkins
    .filter((checkin) => checkin.childId === childId && checkin.repair !== true)
    .sort((a, b) => a.date.localeCompare(b.date))
  const lastDate = childCheckins.at(-1)?.date

  if (!lastDate || lastDate < addDays(today, -2)) {
    nudges.push({
      id: 'inactive',
      icon: '🌱',
      title: `近 3 天还没有${childName}的打卡`,
      detail: lastDate ? `上次打卡是 ${lastDate}，可以从最容易的一项目重新开始。` : '还没有任何打卡记录，先选一个最喜欢的小项目吧。',
      prompt: '孩子最近几天没有打卡，帮我分析可能的原因，并给一个容易开始的小任务'
    })
  }

  const weekStart = startOfWeekKey(today)
  const nextWeekStart = addDays(weekStart, 7)
  const remainingDays = Math.max(
    0,
    Math.round((Date.parse(nextWeekStart) - Date.parse(today)) / 86400000)
  )
  if (remainingDays <= 2) {
    for (const activity of data.activities.filter(
      (item) => !item.archived && activityAppliesToChild(item, childId)
    )) {
      const goal = Math.max(1, activity.weeklyGoal)
      const count = childCheckins.filter(
        (checkin) =>
          checkin.activityId === activity.id &&
          checkin.date >= weekStart &&
          checkin.date < nextWeekStart
      ).length
      if (count < goal) {
        nudges.push({
          id: `goal_${activity.id}`,
          icon: '🎯',
          title: `本周「${activity.name}」还差 ${goal - count} 次`,
          detail: `目标每周 ${goal} 次，本周还剩 ${remainingDays} 天，可以安排一次轻松的补上。`,
          prompt: `帮我安排本周剩余时间的「${activity.name}」打卡计划`
        })
        break
      }
    }
  }

  const reminders = data.settings.assistant.reminders ?? []
  if (!reminders.some((reminder) => reminder.enabled)) {
    nudges.push({
      id: 'reminder_off',
      icon: '⏰',
      title: '主动提醒还没有开启',
      detail: reminders.length > 0 ? '已有提醒都处于关闭状态，可以开启常用的几条。' : '设置一条固定提醒，比每天口头催促更省心。',
      prompt: '帮我设置几个日常提醒，比如阅读、护眼和喝水'
    })
  }

  const ai = data.settings.ai
  if (!ai.enabled || !ai.activeProviderId) {
    nudges.push({
      id: 'ai_off',
      icon: '🧠',
      title: '小芽还没配置模型',
      detail: '配置一个兼容的模型后，就能对话、生成总结和检查作业。',
      prompt: ''
    })
  } else if (!data.settings.assistant.schoolReminder.city.trim()) {
    nudges.push({
      id: 'city_missing',
      icon: '🎒',
      title: '上学提醒还没设置城市',
      detail: '设置城市后，可以结合天气生成书包清单和穿衣建议。',
      prompt: ''
    })
  }

  return nudges.slice(0, 3)
}
