import type { AppData, Insight } from '@shared/types'
import { buildChildProfileContext } from '@shared/ai/context'
import { buildWorkReviewMessages } from '@shared/ai/prompts'
import { asString, asStringArray, parseJsonLoose } from '@shared/ai/json'
import { dateKey } from '@shared/ai/time'
import { nowISO, uid } from '../date'
import { aiAvailable } from './engine'

export interface WorkReviewResult {
  score?: number
  highlights: string[]
  suggestions: string[]
  encouragement: string
}

interface ReviewPayload {
  score?: number
  highlights?: unknown
  suggestions?: unknown
  encouragement?: unknown
}

export function parseWorkReview(text: string): WorkReviewResult | null {
  const parsed = parseJsonLoose<ReviewPayload>(text)
  if (!parsed) return null
  const rawScore = Number(parsed.score)
  const score = Number.isFinite(rawScore)
    ? Math.max(1, Math.min(5, Math.round(rawScore)))
    : undefined
  return {
    score,
    highlights: asStringArray(parsed.highlights, 3, 120),
    suggestions: asStringArray(parsed.suggestions, 3, 120),
    encouragement: asString(parsed.encouragement, 120)
  }
}

export interface WorkReviewResponse {
  ok: boolean
  error?: string
  insight?: Insight
}

/** 作品点评：结果写入 workReview 洞察，并生成一条给孩子看的鼓励 */
export async function requestWorkReview(
  data: AppData,
  checkinId: string,
  saveInsight: (insight: Insight) => void
): Promise<WorkReviewResponse> {
  const checkin = data.checkins.find((item) => item.id === checkinId)
  if (!checkin) return { ok: false, error: '找不到这条作品记录' }
  const existing = data.insights.find(
    (insight) => insight.kind === 'workReview' && insight.refId === checkinId && !insight.dismissed
  )
  if (existing) return { ok: true, insight: existing }
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }

  const api = window.babyAPI!
  let images = checkin.images ?? []
  if (images.length > 0 && api.aiListProviders) {
    try {
      const providers = await api.aiListProviders()
      const provider =
        providers.find((item) => item.id === data.settings.ai.activeProviderId) ?? providers[0]
      if (provider && !data.settings.ai.visionModel && !provider.visionModel) images = []
    } catch {
      // 无法读取模型能力时仍由主进程校验并处理本次请求
    }
  }
  if (images.length > 0 && !data.settings.assistant.allowImageToCloud) {
    return { ok: false, error: '请先在智能助手 → 模型 → 隐私设置中开启「作品图片上送」' }
  }

  const activity = data.activities.find((item) => item.id === checkin.activityId)
  const profile = buildChildProfileContext(data, checkin.childId, activity?.name)
  const messages = buildWorkReviewMessages({
    childContext: profile.text,
    activityName: activity?.name ?? '作品',
    note: checkin.note ?? '',
    hasImages: images.length > 0
  })

  let text: string
  let model: string | undefined
  try {
    const result = await api.aiChat({
      messages,
      imagePaths: images.map((image) => image.path),
      maxTokens: data.settings.ai.maxTokens
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    text = result.text
    model = result.model
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  }

  const review = parseWorkReview(text)
  if (!review) return { ok: false, error: '模型输出无法解析，请重试' }

  const at = nowISO()
  const insight: Insight = {
    id: uid('insight'),
    childId: checkin.childId,
    kind: 'workReview',
    audience: 'parent',
    title: `作品点评：${activity?.name ?? '作品'}`,
    content: [...review.highlights, ...review.suggestions].join('\n'),
    data: review,
    refId: checkinId,
    date: dateKey(new Date()),
    at,
    read: false,
    dismissed: false,
    model
  }
  saveInsight(insight)
  if (review.encouragement) {
    saveInsight({
      id: uid('insight'),
      childId: checkin.childId,
      kind: 'encouragement',
      audience: 'child',
      title: '小助手想对你说',
      content: review.encouragement,
      refId: checkinId,
      date: insight.date,
      at,
      read: false,
      dismissed: false,
      model
    })
  }
  return { ok: true, insight }
}
