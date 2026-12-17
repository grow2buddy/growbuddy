import type { AppData, AssistantDigestScope } from '@shared/types'
import type { DigestOutcome } from '@shared/ai/digest'
import { parseDigestOutcome } from '@shared/ai/digest'
import { buildChildDigestInput } from '@shared/ai/context'
import { buildDigestMessages } from '@shared/ai/prompts'
import { localDigestSummary } from '@shared/ai/stats'
import { dateKey } from '@shared/ai/time'
import { isDesktop } from '../storage'

export interface DigestActions {
  recordDigestResult: (outcome: DigestOutcome) => void
  markDigestRun: (scope: AssistantDigestScope, date: string) => void
}

export interface DigestRunResult {
  ok: boolean
  usedAI: boolean
  /** AI 是否启用；用于区分「未启用」与「调用失败」 */
  aiEnabled: boolean
  error?: string
}

export function aiAvailable(data: AppData): boolean {
  if (!isDesktop()) return false
  if (typeof window.babyAPI?.aiChat !== 'function') return false
  return Boolean(data.settings.ai?.enabled)
}

function localOutcome(
  data: AppData,
  childId: string,
  date: string,
  error?: string
): { outcome: DigestOutcome; error?: string } {
  const input = buildChildDigestInput(data, childId, date)
  const summary = localDigestSummary(input.metrics, input.comparison)
  return {
    outcome: {
      childId,
      date,
      memories: [],
      summary,
      suggestions: [],
      taskIdeas: []
    },
    error
  }
}

/** 单个孩子的每日/每周总结：AI 不可用或失败时退化为本地统计总结 */
export async function runDigestForChild(
  data: AppData,
  childId: string,
  scope: AssistantDigestScope,
  date = dateKey(new Date())
): Promise<{ outcome: DigestOutcome; error?: string }> {
  if (!aiAvailable(data)) return localOutcome(data, childId, date)
  const input = buildChildDigestInput(data, childId, date, 7)
  const messages = buildDigestMessages({ contextText: input.contextText, scope })
  const api = window.babyAPI!
  try {
    const result = await api.aiChat({
      messages,
      maxTokens: data.settings.ai.maxTokens
    })
    if (!result.ok || !result.text) {
      return localOutcome(data, childId, date, result.error || '模型没有返回内容')
    }
    const parsed = parseDigestOutcome(result.text, {
      childId,
      date,
      model: result.model
    })
    if (!parsed) return localOutcome(data, childId, date, '模型输出无法解析，已使用本地总结')
    return { outcome: parsed }
  } catch (error) {
    return localOutcome(
      data,
      childId,
      date,
      error instanceof Error ? error.message : 'AI 调用失败'
    )
  }
}

async function runDigestForAllQueued(
  data: AppData,
  actions: DigestActions,
  scope: AssistantDigestScope
): Promise<DigestRunResult> {
  const date = dateKey(new Date())
  const aiEnabled = aiAvailable(data)
  let usedAI = aiEnabled
  let error: string | undefined
  for (const child of data.children) {
    const result = await runDigestForChild(data, child.id, scope, date)
    actions.recordDigestResult(result.outcome)
    if (result.error) error = result.error
    if (!result.outcome.model) usedAI = false
  }
  actions.markDigestRun(scope, date)
  return { ok: !error, usedAI, aiEnabled, error }
}

let digestQueue: Promise<void> = Promise.resolve()

/** 全部孩子串行生成；手动与定时请求进入同一队列，避免重复调用模型 */
export function runDigestForAll(
  data: AppData,
  actions: DigestActions,
  scope: AssistantDigestScope
): Promise<DigestRunResult> {
  const result = digestQueue.then(() => runDigestForAllQueued(data, actions, scope))
  digestQueue = result.then(
    () => undefined,
    () => undefined
  )
  return result
}
