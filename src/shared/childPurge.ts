import type { AppData } from './types'

/**
 * 删除孩子档案时的数据级联清理（GB-007）。
 *
 * 背景：早先 `deleteChild` 只清了打卡、目标、勋章等 20 来个集合，漏掉了
 * pets / fragmentStates / habitRules / habitObservations / ledgerAllowances /
 * badgeRounds / hardwareDrafts，导致删档后养成物、习惯记录等残留在库里，
 * 既占空间也污染统计口径。
 *
 * 这里把所有“按 childId 归属”的集合集中一处清理，新增集合时只改这一个函数，
 * 避免再次漏删。图片/录音等文件清理由调用方负责。
 */
export function purgeChildData(data: AppData, childId: string): AppData {
  const remaining = data.children.filter((child) => child.id !== childId)
  const goalIds = new Set(
    data.goals.filter((goal) => goal.childId === childId).map((goal) => goal.id)
  )
  // 「目标达成」类勋章规则是目标派生的，目标删了规则也要删
  const goalRuleIds = new Set(
    data.rules
      .filter((rule) => rule.type === 'goalDone' && rule.goalId && goalIds.has(rule.goalId))
      .map((rule) => rule.id)
  )

  return {
    ...data,
    children: remaining,
    // 打卡项目若限定了这个孩子，删档后必须把 id 摘掉：留着的话这一项谁都不显示，
    // 家长端还会剩一个「只给某人」的幽灵项目；摘空了就当回家里共用。
    activities: (data.activities ?? []).map((activity) => {
      const scoped = activity.childIds
      if (!scoped || !scoped.includes(childId)) return activity
      const rest = scoped.filter((id) => id !== childId)
      return { ...activity, childIds: rest.length > 0 ? rest : undefined }
    }),
    goals: data.goals.filter((goal) => goal.childId !== childId),
    checkins: data.checkins.filter((item) => item.childId !== childId),
    recordings: (data.recordings ?? []).filter((item) => item.childId !== childId),
    ledger: (data.ledger ?? []).filter((entry) => entry.childId !== childId),
    rules: data.rules.filter((rule) => !goalRuleIds.has(rule.id)),
    awards: data.awards.filter((award) => award.childId !== childId),
    redemptions: data.redemptions.filter((item) => item.childId !== childId),
    timers: (data.timers ?? []).filter((timer) => timer.childId !== childId),
    medalAdjustments: data.medalAdjustments.filter((item) => item.childId !== childId),
    dayExemptions: (data.dayExemptions ?? []).filter((item) => item.childId !== childId),
    epicEnrollments: (data.epicEnrollments ?? []).filter((item) => item.childId !== childId),
    epicStageRecords: (data.epicStageRecords ?? []).filter((item) => item.childId !== childId),
    memories: data.memories.filter((item) => item.childId !== childId),
    // 家庭级任务（childId 为 null）不属于任何孩子，保留
    assistantTasks: data.assistantTasks.filter(
      (item) => item.childId === null || item.childId !== childId
    ),
    taskRuns: data.taskRuns.filter((item) => item.childId !== childId),
    insights: data.insights.filter((item) => item.childId !== childId),
    growthMeasurements: (data.growthMeasurements ?? []).filter((item) => item.childId !== childId),
    growthMoments: (data.growthMoments ?? []).filter((item) => item.childId !== childId),
    studyHomework: (data.studyHomework ?? []).filter((item) => item.childId !== childId),
    studyScores: (data.studyScores ?? []).filter((item) => item.childId !== childId),
    studyKnowledge: (data.studyKnowledge ?? []).filter((item) => item.childId !== childId),
    pets: (data.pets ?? []).filter((item) => item.childId !== childId),
    fragmentStates: (data.fragmentStates ?? []).filter((item) => item.childId !== childId),
    // 习惯规则 childId 为空表示家庭共用，只删归属该孩子的
    habitRules: (data.habitRules ?? []).filter((item) => item.childId !== childId),
    habitObservations: (data.habitObservations ?? []).filter((item) => item.childId !== childId),
    ledgerAllowances: (data.ledgerAllowances ?? []).filter((item) => item.childId !== childId),
    badgeRounds: (data.badgeRounds ?? []).filter((item) => item.childId !== childId),
    hardwareDrafts: (data.hardwareDrafts ?? []).filter((item) => item.childId !== childId),
    activeChildId:
      data.activeChildId === childId ? (remaining[0]?.id ?? null) : data.activeChildId
  }
}