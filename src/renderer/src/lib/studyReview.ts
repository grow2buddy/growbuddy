import type { AppData, Insight } from '@shared/types'
import { buildChildProfileContext } from '@shared/ai/context'
import {
  buildScoreCardRecognizeMessages,
  buildStudyHomeworkReviewMessages
} from '@shared/ai/prompts'
import {
  parseScoreCard,
  parseStudyHomeworkReview,
  type ScoreCardResult,
  type StudyHomeworkReviewResult
} from '@shared/ai/study'
import { dateKey } from '@shared/ai/time'
import { nowISO, uid } from './date'
import type { PreparedImage } from './image'
import { aiAvailable } from './assistant/engine'
import { stageLabelOf } from './study'

export interface StudyReviewResponse {
  ok: boolean
  error?: string
  insight?: Insight
  review?: StudyHomeworkReviewResult
}

/** 作业点评：结果写入 studyReview 洞察，并生成一条给孩子看的鼓励 */
export async function requestStudyHomeworkReview(
  data: AppData,
  homeworkId: string,
  saveInsight: (insight: Insight) => void
): Promise<StudyReviewResponse> {
  const homework = (data.studyHomework ?? []).find((item) => item.id === homeworkId)
  if (!homework) return { ok: false, error: '找不到这条作业' }
  const existing = data.insights.find(
    (insight) => insight.kind === 'studyReview' && insight.refId === homeworkId && !insight.dismissed
  )
  if (existing) {
    return { ok: true, insight: existing, review: existing.data as StudyHomeworkReviewResult }
  }
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }

  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }

  let images = homework.completedImages?.length
    ? homework.completedImages
    : homework.assignedImages ?? []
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
    return { ok: false, error: '请先在小芽助手 → 模型 → 隐私设置中开启「图片上送」' }
  }

  const profile = buildChildProfileContext(data, homework.childId, homework.subject)
  const messages = buildStudyHomeworkReviewMessages({
    childContext: profile.text,
    stage: stageLabelOf(homework.stage),
    subject: homework.subject,
    title: homework.title,
    content: homework.content,
    note: homework.completedNote,
    knowledgePoints: homework.knowledgePoints,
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

  const review = parseStudyHomeworkReview(text)
  if (!review) return { ok: false, error: '模型输出无法解析，请重试' }

  const at = nowISO()
  const insight: Insight = {
    id: uid('insight'),
    childId: homework.childId,
    kind: 'studyReview',
    audience: 'parent',
    title: `作业点评：${homework.subject}`,
    content: [
      ...review.strengths,
      ...review.mistakes.map((item) => `可改进：${item}`),
      ...review.tips.map((item) => `建议：${item}`)
    ].join('\n'),
    data: review,
    refId: homeworkId,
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
      childId: homework.childId,
      kind: 'encouragement',
      audience: 'child',
      title: '小芽想对你说',
      content: review.encouragement,
      refId: homeworkId,
      date: insight.date,
      at,
      read: false,
      dismissed: false,
      model
    })
  }
  return { ok: true, insight, review }
}

export interface ScoreCardResponse {
  ok: boolean
  error?: string
  card?: ScoreCardResult
}

/** 成绩单识别：临时图片落盘后调用视觉模型，结束后立即删除 */
export async function recognizeScoreCard(
  data: AppData,
  prepared: PreparedImage
): Promise<ScoreCardResponse> {
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }
  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }
  if (!data.settings.assistant.allowImageToCloud) {
    return { ok: false, error: '成绩单会发送给模型厂商，请先开启「图片上送」' }
  }

  const child = data.children.find((item) => item.id === data.activeChildId) ?? data.children[0]
  const childId = child?.id ?? ''
  const stage = child?.stage ?? 'lower'
  const profile = buildChildProfileContext(data, childId, '成绩单识别')
  const messages = buildScoreCardRecognizeMessages({
    childContext: profile.text,
    stage: stageLabelOf(stage)
  })

  let savedPath: string | undefined
  try {
    const saved = await api.saveWorkImage(prepared.dataUrl)
    if (!saved?.path) return { ok: false, error: '成绩单图片保存失败，请重试' }
    savedPath = saved.path
    const result = await api.aiChat({
      messages,
      imagePaths: [saved.path],
      maxTokens: Math.min(data.settings.ai.maxTokens, 1200)
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    const card = parseScoreCard(result.text)
    if (!card) return { ok: false, error: '模型输出无法解析，请改用手动录入' }
    if (card.items.length === 0) {
      return {
        ok: false,
        error: card.warnings[0] || '没有识别到可用的成绩，请换一张更清晰的照片'
      }
    }
    return { ok: true, card }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  } finally {
    if (savedPath) void api.deleteWorkImage?.(savedPath)
  }
}
