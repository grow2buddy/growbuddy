/** 主动式成长教练：规则、事实、卡片与动作的共享类型（不新增数据表） */

/** 7 条本地触发规则，顺序即优先级（1 最高） */
export type CoachTrigger =
  | 'inactive_3d'
  | 'weekly_goal_at_risk'
  | 'goal_too_high'
  | 'goal_too_low_or_streak'
  | 'repair_repeat'
  | 'study_decline'
  | 'milestone'

export type CoachActionType = 'task' | 'reminder' | 'none'

/** ai=模型生成并通过校验；template=本地模板兜底 */
export type CoachSource = 'ai' | 'template'

/** 卡片状态以 insight.data.coach.state 为准 */
export type CoachCardState = 'unread' | 'exposed' | 'opened' | 'adopted' | 'snoozed' | 'dismissed'

export interface CoachAction {
  type: CoachActionType
  /** 最多 20 字 */
  title: string
  /** 最多 3 步，每步最多 20 字 */
  steps: string[]
  /** HH:mm */
  time: string
  childId: string
}

/**
 * 传给模型的事实白名单：只有聚合数值与名称，不含原始 AppData、图片、聊天记录。
 * 允许键值扩展，规则负责保证每个值都能从 AppData 复算。
 */
export interface CoachFacts {
  childId: string
  childName: string
  trigger: CoachTrigger
  [key: string]: string | number | boolean
}

export interface CoachCandidate {
  trigger: CoachTrigger
  /** 1 最高，7 最低 */
  priority: 1 | 2 | 3 | 4 | 5 | 6 | 7
  /** 关联的 activity / habitRule / subject 等 id 或名称 */
  refId: string
  /** 本地生成的事实标题，模型不写标题 */
  title: string
  facts: CoachFacts
  defaultAction: CoachAction
  /** 该规则允许的采纳动作类型，模型只能在其中选择 */
  allowedActions: CoachActionType[]
}

/** 采纳提醒时写入的快照：提醒被删除后仍可追溯 */
export interface CoachReminderSnapshot {
  id: string
  title: string
  time: string
  createdAt: string
}

/** 任务删除/完成后的快照，保证 7 日完成率在 task_runs 级联删除后仍可复算 */
export interface CoachTaskSnapshot {
  id: string
  title: string
  /** 任务创建时间，7 日完成率起点 */
  createdAt: string
  /** 采纳时间（insight.data.coach.adoptedAt），与 createdAt 偏差 >5 分钟写入日志 */
  adoptedAt?: string
  removedAt?: string
  /** 删除时刻的结论：创建后 7×24 小时内是否有 done 记录 */
  completedWithin7d?: boolean
  doneRunAt?: string
  runCount?: number
}

/** 曝光/打开来源：卡片内可见或点击、通知点击 */
export type CoachCardVia = 'card' | 'notification'

/** 写入 insight.data.coach 的卡片数据 */
export interface CoachCardData {
  trigger: CoachTrigger
  state: CoachCardState
  title: string
  message: string
  action: CoachAction
  facts: CoachFacts
  evidence: string[]
  source: CoachSource
  createdAt: string
  exposedAt?: string
  openedAt?: string
  /** 系统通知实际发出的时间：与 exposedAt 取较早者作为 M4 的观察起点 */
  notifiedAt?: string
  /** 曝光来源：用于拆分「卡片曝光后打开」与「通知直点打开」 */
  exposedVia?: CoachCardVia
  /** 打开来源：card=卡片内点击，notification=通知点击 */
  openedVia?: CoachCardVia
  adoptedAt?: string
  snoozedUntil?: string
  dismissedAt?: string
  adoptedReminder?: CoachReminderSnapshot
  adoptedTask?: CoachTaskSnapshot
  model?: string
  parseFail?: boolean
  latencyMs?: number
  /** 数据截止日，卡片上标注 */
  dataDate: string
}

/** 卡片事件：与日志事件同名 */
export type CoachCardEvent =
  | 'exposed'
  | 'opened'
  | 'adopted_task'
  | 'adopted_reminder'
  | 'snoozed'
  | 'dismissed'

/** 生成类指标事件：解析失败与模板降级独立计数 */
export type CoachGenEvent = 'gen_call' | 'gen_parse_fail' | 'gen_fallback' | 'gen_ok'
