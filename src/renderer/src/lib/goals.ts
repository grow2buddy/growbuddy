import type { AppData, Category, Goal, GoalMilestone, GoalProgress, GoalStatus } from '@shared/types'
import { addDays, diffDays, nowISO, todayKey, uid } from './date'

export const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  active: '进行中',
  done: '已完成',
  abandoned: '已放弃'
}

export function goalsOf(data: AppData, childId: string): Goal[] {
  return (data.goals ?? []).filter((goal) => goal.childId === childId)
}

/** 进行中的目标，按结束日期从近到远 */
export function activeGoals(data: AppData, childId: string): Goal[] {
  return goalsOf(data, childId)
    .filter((goal) => goal.status === 'active')
    .sort((a, b) => (a.endDate === b.endDate ? (a.createdAt < b.createdAt ? -1 : 1) : a.endDate < b.endDate ? -1 : 1))
}

export function doneGoals(data: AppData, childId: string): Goal[] {
  return goalsOf(data, childId)
    .filter((goal) => goal.status === 'done')
    .sort((a, b) => ((a.completedAt ?? '') < (b.completedAt ?? '') ? 1 : -1))
}

export function goalPercent(goal: Goal): number {
  if (goal.target <= 0) return 0
  return Math.max(0, Math.min(100, Math.round((goal.progress / goal.target) * 100)))
}

export function daysLeft(goal: Goal, today = todayKey()): number {
  return diffDays(goal.endDate, today)
}

export function nextMilestone(goal: Goal): GoalMilestone | undefined {
  return (goal.milestones ?? []).filter((item) => item.at > goal.progress).sort((a, b) => a.at - b.at)[0]
}

export function isGoalFull(goal: Goal): boolean {
  return goal.progress >= goal.target
}

/** 打卡日期是否落在目标周期内 */
export function goalCoversDate(goal: Goal, date: string): boolean {
  return date >= goal.startDate && date <= goal.endDate
}

/**
 * 推进一次进度：封顶到目标总量，不会自动完成。
 * 返回 null 表示无法推进（已完成/已放弃/已满）。
 */
export function pushGoalProgress(
  goal: Goal,
  amount: number,
  options: { note?: string; by?: GoalProgress['by']; date?: string } = {}
): { goal: Goal; reached: boolean; delta: number } | null {
  if (goal.status !== 'active') return null
  const remaining = goal.target - goal.progress
  if (remaining <= 0) return null
  const step = Math.max(1, Math.round(Number(amount) || 1))
  const delta = Math.min(remaining, step)
  const at = goal.progress + delta
  const entry: GoalProgress = {
    id: uid('gp'),
    at,
    date: options.date ?? todayKey(),
    amount: delta,
    note: options.note?.trim() || undefined,
    by: options.by ?? 'child'
  }
  return {
    goal: {
      ...goal,
      progress: at,
      updatedAt: nowISO(),
      history: [...goal.history, entry]
    },
    reached: at >= goal.target,
    delta
  }
}

/** 常用目标模板：家长勾选后一键创建，免去逐个填写 */
export interface CommonGoalTemplate {
  id: string
  name: string
  description: string
  category: Category
  target: number
  unit: string
  /** 默认周期（天） */
  days: number
}

export interface CommonGoalGroup {
  key: string
  label: string
  goals: CommonGoalTemplate[]
}

export const COMMON_GOAL_GROUPS: CommonGoalGroup[] = [
  {
    key: 'primary-low',
    label: '小学低年级（1–2 年级）',
    goals: [
      {
        id: 'cl-read-picture',
        name: '读完 10 本绘本',
        description: '每天读一点，读完一本就前进一步',
        category: 'reading',
        target: 10,
        unit: '本',
        days: 60
      },
      {
        id: 'cl-bag',
        name: '自己整理书包',
        description: '每天睡前自己把书包收拾好',
        category: 'habit',
        target: 21,
        unit: '天',
        days: 21
      },
      {
        id: 'cl-shoelace',
        name: '学会系鞋带',
        description: '自己的鞋带自己系',
        category: 'habit',
        target: 1,
        unit: '项',
        days: 14
      },
      {
        id: 'cl-rope',
        name: '累计跳绳 1000 下',
        description: '每天跳一点，慢慢就跳够啦',
        category: 'sport',
        target: 1000,
        unit: '下',
        days: 30
      },
      {
        id: 'cl-words',
        name: '认识 100 个生字',
        description: '每天认几个字，积少成多',
        category: 'reading',
        target: 100,
        unit: '个',
        days: 60
      }
    ]
  },
  {
    key: 'primary-mid',
    label: '小学中年级（3–4 年级）',
    goals: [
      {
        id: 'cm-books',
        name: '读完 6 本课外书',
        description: '读完一本记一句最想说的话',
        category: 'reading',
        target: 6,
        unit: '本',
        days: 90
      },
      {
        id: 'cm-poems',
        name: '背诵 30 首古诗',
        description: '每周背两首，越背越顺口',
        category: 'reading',
        target: 30,
        unit: '首',
        days: 90
      },
      {
        id: 'cm-mental',
        name: '完成 60 次口算练习',
        description: '每天几分钟，算得又快又准',
        category: 'habit',
        target: 60,
        unit: '次',
        days: 60
      },
      {
        id: 'cm-swim',
        name: '学会游泳',
        description: '从怕水到能自己游一段',
        category: 'sport',
        target: 1,
        unit: '项',
        days: 90
      },
      {
        id: 'cm-room',
        name: '整理房间 8 次',
        description: '每周收拾一次自己的小天地',
        category: 'chores',
        target: 8,
        unit: '次',
        days: 60
      }
    ]
  },
  {
    key: 'primary-high',
    label: '小学高年级（5–6 年级）',
    goals: [
      {
        id: 'ch-classics',
        name: '读完 5 本经典名著',
        description: '读完一本就写几句感想',
        category: 'reading',
        target: 5,
        unit: '本',
        days: 120
      },
      {
        id: 'ch-sport',
        name: '累计运动 30 小时',
        description: '每次运动记一笔，坚持最重要',
        category: 'sport',
        target: 30,
        unit: '小时',
        days: 60
      },
      {
        id: 'ch-writing',
        name: '完成 60 页硬笔练字',
        description: '每天一页，字越写越好看',
        category: 'talent',
        target: 60,
        unit: '页',
        days: 60
      },
      {
        id: 'ch-project',
        name: '完成 1 个科创小项目',
        description: '想一个点子，动手做出来',
        category: 'create',
        target: 1,
        unit: '项',
        days: 60
      },
      {
        id: 'ch-chores',
        name: '累计做 20 次家务',
        description: '擦桌、洗碗、扫地都算',
        category: 'chores',
        target: 20,
        unit: '次',
        days: 60
      }
    ]
  },
  {
    key: 'junior',
    label: '初中（7–9 年级）',
    goals: [
      {
        id: 'jr-books',
        name: '读完 8 本名著',
        description: '给自己定一个学期阅读计划',
        category: 'reading',
        target: 8,
        unit: '本',
        days: 120
      },
      {
        id: 'jr-poems',
        name: '背完 50 篇必背古诗文',
        description: '每周背几篇，考试更从容',
        category: 'reading',
        target: 50,
        unit: '篇',
        days: 120
      },
      {
        id: 'jr-run',
        name: '累计跑步 50 公里',
        description: '每次跑步记下里程',
        category: 'sport',
        target: 50,
        unit: '公里',
        days: 90
      },
      {
        id: 'jr-cooking',
        name: '学会做 5 道家常菜',
        description: '从番茄炒蛋开始，学会照顾自己',
        category: 'chores',
        target: 5,
        unit: '道',
        days: 60
      },
      {
        id: 'jr-project',
        name: '完成 1 项科创作品',
        description: '可以参加比赛，也可以自己研究',
        category: 'create',
        target: 1,
        unit: '项',
        days: 90
      }
    ]
  }
]

/** 所有常用目标模板，按学段顺序展开 */
export function allCommonGoals(): CommonGoalTemplate[] {
  return COMMON_GOAL_GROUPS.flatMap((group) => group.goals)
}

/** 该模板是否已经创建过（同名目标视为已添加，避免重复建目标） */
export function isCommonGoalAdded(template: CommonGoalTemplate, existingNames: Set<string>): boolean {
  return existingNames.has(template.name)
}

/** 当前学段里还可以勾选的模板 */
export function selectableCommonGoals(group: CommonGoalGroup, existingNames: Set<string>): CommonGoalTemplate[] {
  return group.goals.filter((template) => !isCommonGoalAdded(template, existingNames))
}

/** 学段全选/取消全选：返回新的已选 id 列表，保留其他学段的选择 */
export function toggleGroupSelection(picked: string[], selectableIds: string[]): string[] {
  if (selectableIds.length === 0) return picked
  const allPicked = selectableIds.every((id) => picked.includes(id))
  return allPicked
    ? picked.filter((id) => !selectableIds.includes(id))
    : Array.from(new Set([...picked, ...selectableIds]))
}

/** 把勾选的常用模板转换成目标：今天开始、按模板周期结束、零进度且不带专属勋章 */
export function createGoalsFromCommon(
  templates: CommonGoalTemplate[],
  options: { childId: string; startDate: string; existingNames?: Set<string> }
): Goal[] {
  const now = nowISO()
  const existingNames = options.existingNames ?? new Set<string>()
  return templates
    .filter((template) => !isCommonGoalAdded(template, existingNames))
    .map((template) => ({
      id: uid('goal'),
      childId: options.childId,
      name: template.name,
      description: template.description,
      category: template.category,
      startDate: options.startDate,
      endDate: addDays(options.startDate, template.days),
      target: template.target,
      unit: template.unit,
      progress: 0,
      status: 'active' as const,
      milestones: [],
      stepPerCheckin: 1,
      createdAt: now,
      updatedAt: now,
      history: []
    }))
}



/**
 * 打卡后自动推进绑定了该项目的进行中目标，封顶不自动完成。
 *
 * 原来写在 `store.tsx` 里，语音侧（主进程）也要走同一套规则，
 * 所以下沉到这里，两边 import 同一份，行为不会分叉。
 */
export function advanceBoundGoals(
  data: AppData,
  childId: string,
  activityId: string,
  date: string
): { goals: Goal[]; reachedNames: string[] } {
  const reachedNames: string[] = []
  const activity = data.activities.find((item) => item.id === activityId)
  const goals = (data.goals ?? []).map((goal) => {
    if (goal.childId !== childId || goal.status !== 'active') return goal
    if (goal.boundActivityId !== activityId || !goalCoversDate(goal, date)) return goal
    const advanced = pushGoalProgress(goal, goal.stepPerCheckin ?? 1, {
      by: 'checkin',
      date,
      note: activity ? `打卡：${activity.name}` : '打卡'
    })
    if (!advanced) return goal
    if (advanced.reached) reachedNames.push(advanced.goal.name)
    return advanced.goal
  })
  return { goals, reachedNames }
}

/**
 * 史诗关卡确认完成后推进绑定了该史诗的进行中目标。
 *
 * 背诵类目标以前只能靠打卡推进，孩子背了几十首进度还是 0；
 * 绑定 boundEpicId='poetry' 后，每确认完成一关就自动 +1，封顶不自动完成。
 */
export function advanceEpicGoals(
  data: AppData,
  childId: string,
  epicId: string,
  date: string
): { goals: Goal[]; reachedNames: string[] } {
  const reachedNames: string[] = []
  const goals = (data.goals ?? []).map((goal) => {
    if (goal.childId !== childId || goal.status !== 'active') return goal
    if (goal.boundEpicId !== epicId || !goalCoversDate(goal, date)) return goal
    const advanced = pushGoalProgress(goal, 1, {
      by: 'checkin',
      date,
      note: epicId === 'poetry' ? '背诵通关' : '史诗通关'
    })
    if (!advanced) return goal
    if (advanced.reached) reachedNames.push(advanced.goal.name)
    return advanced.goal
  })
  return { goals, reachedNames }
}
