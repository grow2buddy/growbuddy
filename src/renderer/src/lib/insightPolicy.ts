import type { AssistantTask, Insight, TaskRun } from '@shared/types'

/** 归一化标题/内容：去常用前缀与标点空白，便于同主题归并 */
function normalizeText(text: string): string {
  return text
    .replace(/^(任务建议：|作业检查：|点评：|练习：)/, '')
    .replace(/[\s，。！？、,.!?·:：]/g, '')
    .toLowerCase()
}

/** 同主题去重键：类型 + 对象 + 归一化标题 + 内容前缀 */
export function insightDedupeKey(
  insight: Pick<Insight, 'kind' | 'audience' | 'title' | 'content'>
): string {
  const title = normalizeText(insight.title).slice(0, 12)
  const head = normalizeText(insight.content || insight.title).slice(0, 24)
  return `${insight.kind}|${insight.audience}|${title}|${head}`
}

/** 家长向建议优先级：可执行任务 > 一般建议/点评 > 其他 */
function parentPriority(kind: Insight['kind']): number {
  if (kind === 'taskPlan') return 0
  if (kind === 'parentSuggestion' || kind === 'homeworkReview' || kind === 'deskCheck') return 1
  return 2
}

export interface InsightPolicyOptions {
  today: string
  /** 每位孩子每日保留的家长向建议上限（不含每日小结与孩子向鼓励） */
  maxParentPerDay?: number
}

/**
 * 对本轮新生成的建议做去重与限量：
 * 1) 与既有未读同主题重复的，不再叠加；
 * 2) 同批次内同主题合并，保留优先级更高的一条；
 * 3) 家长向按优先级每日限量，每日小结与孩子向鼓励不参与限量。
 */
export function filterFreshInsights(
  fresh: Insight[],
  existing: Insight[],
  opts: InsightPolicyOptions
): Insight[] {
  const maxParent = opts.maxParentPerDay ?? 2
  const unreadKeys = new Set(
    existing.filter((item) => !item.dismissed && !item.read).map(insightDedupeKey)
  )

  const kept: Insight[] = []
  const keptKeys = new Set<string>()
  let parentCount = 0

  const isParentLimited = (item: Insight): boolean =>
    item.audience === 'parent' && item.kind !== 'habitSummary'

  const parents = fresh.filter(isParentLimited).sort(
    (a, b) => parentPriority(a.kind) - parentPriority(b.kind)
  )
  const others = fresh.filter((item) => !isParentLimited(item))

  for (const item of parents) {
    const key = insightDedupeKey(item)
    if (unreadKeys.has(key) || keptKeys.has(key)) continue
    if (parentCount >= maxParent) continue
    kept.push(item)
    keptKeys.add(key)
    parentCount += 1
  }

  for (const item of others) {
    const key = insightDedupeKey(item)
    if (unreadKeys.has(key) || keptKeys.has(key)) continue
    kept.push(item)
    keptKeys.add(key)
  }

  return kept
}

export interface InsightClosure {
  total: number
  adopted: number
  completed: number
  dismissed: number
}

/** 闭环统计：建议是否被采纳为任务、对应任务是否完成（状态完成或有完成记录） */
export function insightClosure(
  insights: Insight[],
  tasks: AssistantTask[],
  runs: TaskRun[]
): InsightClosure {
  const doneTaskIds = new Set(
    tasks.filter((task) => task.status === 'done' || task.doneAt).map((task) => task.id)
  )
  const completedByRun = new Set(runs.filter((run) => run.status === 'done').map((run) => run.taskId))

  let total = 0
  let adopted = 0
  let completed = 0
  let dismissed = 0
  for (const insight of insights) {
    total += 1
    if (insight.dismissed) dismissed += 1
    if (insight.adoptedTaskId) {
      adopted += 1
      if (doneTaskIds.has(insight.adoptedTaskId) || completedByRun.has(insight.adoptedTaskId)) {
        completed += 1
      }
    }
  }
  return { total, adopted, completed, dismissed }
}
