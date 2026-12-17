import type { AiChatRequest, AiChatResult, AppData } from '../../types'
import { buildCoachMessages } from './prompt'
import { buildCoachCandidates, pickDailyCards } from './rules'
import {
  coachCountersInRange,
  coachRecentlyShown,
  coachSuppression,
  coachTaskCompletionRate,
  coachTriggerPriority,
  coachFamilyCloseRate
} from './stats'
import { templateCoachCard } from './templates'
import type {
  CoachActionType,
  CoachCandidate,
  CoachCardData,
  CoachSource
} from './types'
import { validateCoachOutput } from './validate'

export type CoachChat = (request: AiChatRequest) => Promise<AiChatResult>

export interface CoachGeneration {
  candidate: CoachCandidate
  card: CoachCardData
  source: CoachSource
  /** 只有模型返回内容但解析/校验失败才为 true */
  parseFail: boolean
  modelCalls: number
  error?: string
  latencyMs: number
}

/** 单张卡片：本地标题 + 模型一句话 + 一个动作；失败走本地模板 */
export async function generateCoachCard(input: {
  candidate: CoachCandidate
  today: string
  now: string
  chat?: CoachChat
  otherChildNames?: string[]
}): Promise<CoachGeneration> {
  const { candidate, today, now } = input
  const started = Date.now()
  const fallback = (error?: string, parseFail = false, modelCalls = 0): CoachGeneration => {
    const template = templateCoachCard(candidate)
    return {
      candidate,
      source: 'template',
      parseFail,
      modelCalls,
      error,
      latencyMs: Date.now() - started,
      card: {
        trigger: candidate.trigger,
        state: 'unread',
        title: candidate.title,
        message: template.message,
        action: template.action,
        facts: candidate.facts,
        evidence: template.evidence,
        source: 'template',
        createdAt: now,
        parseFail,
        latencyMs: Date.now() - started,
        dataDate: today
      }
    }
  }

  if (!input.chat) return fallback('未启用 AI')

  const messages = buildCoachMessages({
    facts: candidate.facts,
    allowedActions: candidate.allowedActions,
    defaultTime: candidate.defaultAction.time
  })

  let result: AiChatResult
  try {
    result = await input.chat({
      messages,
      temperature: 0.3,
      maxTokens: 300,
      timeoutMs: 20_000,
      maxRetries: 0
    })
  } catch (error) {
    return fallback(error instanceof Error ? error.message : 'AI 调用失败', false, 1)
  }
  if (!result.ok || !result.text?.trim()) {
    return fallback(result.error || '模型没有返回内容', false, 1)
  }

  const validated = validateCoachOutput(result.text, {
    facts: candidate.facts,
    allowedActions: candidate.allowedActions,
    defaultTime: candidate.defaultAction.time,
    otherChildNames: input.otherChildNames
  })
  if (!validated.ok) {
    return fallback(`校验未通过：${validated.reason}`, true, 1)
  }

  const latencyMs = Date.now() - started
  return {
    candidate,
    source: 'ai',
    parseFail: false,
    modelCalls: 1,
    latencyMs,
    card: {
      trigger: candidate.trigger,
      state: 'unread',
      title: candidate.title,
      message: validated.value.message,
      action: validated.value.action,
      facts: candidate.facts,
      evidence: validated.value.evidence,
      source: 'ai',
      createdAt: now,
      model: result.model,
      latencyMs,
      dataDate: today
    }
  }
}

export interface EvaluateCoachInput {
  data: AppData
  today: string
  now: string
  chat?: CoachChat
}

export interface EvaluateCoachResult {
  skipped: boolean
  reason?: 'assistant_off' | 'coach_off' | 'ai_off' | 'degraded_weekly_limit'
  generations: CoachGeneration[]
  /** 因 28 天曝光 ≥20 且零采纳被跳过的触发，写日志供灰度观察，数据恢复后自动复活 */
  downranked?: string[]
}

/** 家庭每日评估：7 条规则 → 抑制 → 每孩 1 张、全家 ≤2 张 → 单卡 1 次模型调用 */
export async function evaluateCoach(input: EvaluateCoachInput): Promise<EvaluateCoachResult> {
  const { data, today, now } = input
  const assistant = data.settings.assistant
  const coach = assistant.coach
  if (!assistant.enabled) return { skipped: true, reason: 'assistant_off', generations: [] }
  if (!coach.enabled) return { skipped: true, reason: 'coach_off', generations: [] }
  if (!data.settings.ai.enabled) return { skipped: true, reason: 'ai_off', generations: [] }

  const close = coachFamilyCloseRate(coach, today)
  if (close.degrade) {
    const weekStart = weekStartOf(today)
    const weekly = coachCountersInRange(coach, weekStart, today)
    if (weekly.ai + weekly.template >= 2) {
      return { skipped: true, reason: 'degraded_weekly_limit', generations: [] }
    }
  }

  const otherNames = (childId: string): string[] =>
    data.children.filter((child) => child.id !== childId).map((child) => child.name)

  const perChild: CoachCandidate[][] = []
  const downranked = new Set<string>()
  for (const child of data.children) {
    const candidates = buildCoachCandidates(data, child.id, today)
      .filter((candidate) => {
        const priority = coachTriggerPriority(coach, candidate.trigger, today)
        if (priority.disabled) {
          downranked.add(candidate.trigger)
          return false
        }
        const suppressed = coachSuppression(coach, {
          childId: child.id,
          trigger: candidate.trigger,
          today
        })
        if (suppressed.suppressed) return false
        if (coachRecentlyShown(data, {
          childId: child.id,
          trigger: candidate.trigger,
          today,
          facts: candidate.facts
        })) {
          return false
        }
        return true
      })
      .map((candidate) => {
        // 低采纳触发按偏移降优先级；采纳任务完成率 <30% 时动作从任务降为提醒
        const penalty = coachTriggerPriority(coach, candidate.trigger, today).penalty
        const priority = Math.min(7, candidate.priority + penalty) as CoachCandidate['priority']
        const completion = coachTaskCompletionRate(data, candidate.trigger, today)
        if (
          candidate.defaultAction.type === 'task' &&
          completion.samples >= 3 &&
          completion.rate < 0.3
        ) {
          const allowed = candidate.allowedActions.filter((action) => action !== 'task')
          return {
            ...candidate,
            priority,
            defaultAction: { ...candidate.defaultAction, type: 'reminder' as const },
            allowedActions: allowed.length > 0 ? allowed : (['none'] as CoachActionType[])
          }
        }
        return { ...candidate, priority }
      })
    perChild.push(candidates)
  }

  const picked = pickDailyCards(perChild, close.degrade ? 1 : 2)
  const generations: CoachGeneration[] = []
  for (const candidate of picked) {
    generations.push(
      await generateCoachCard({
        candidate,
        today,
        now,
        chat: input.chat,
        otherChildNames: otherNames(String(candidate.facts.childId))
      })
    )
  }
  return { skipped: false, generations, downranked: [...downranked] }
}

function weekStartOf(today: string): string {
  const [year, month, day] = today.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const offset = (date.getDay() + 6) % 7
  date.setDate(date.getDate() - offset)
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
