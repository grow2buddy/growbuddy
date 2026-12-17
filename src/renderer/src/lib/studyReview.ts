import type { AppData, Insight } from '@shared/types'
import type { StudyHomework } from '@shared/study'
import { buildChildProfileContext } from '@shared/ai/context'
import {
  buildScoreCardRecognizeMessages,
  buildStudyHomeworkBriefMessages,
  buildStudyHomeworkReviewMessages
} from '@shared/ai/prompts'
import {
  parseScoreCard,
  parseStudyHomeworkBrief,
  parseStudyHomeworkReview,
  type ScoreCardResult,
  type StudyHomeworkBriefResult,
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
  target: string | StudyHomework,
  saveInsight: (insight: Insight) => void,
  options?: { refresh?: boolean; fallbackToText?: boolean }
): Promise<StudyReviewResponse> {
  const homework =
    typeof target === 'string'
      ? (data.studyHomework ?? []).find((item) => item.id === target)
      : target
  if (!homework) return { ok: false, error: '找不到这条作业' }
  const existing = data.insights.find(
    (insight) =>
      insight.kind === 'studyReview' && insight.refId === homework.id && !insight.dismissed
  )
  if (existing && !options?.refresh) {
    return { ok: true, insight: existing, review: existing.data as StudyHomeworkReviewResult }
  }
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }

  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }

  let images = homework.completedImages?.length
    ? homework.completedImages
    : homework.assignedImages?.length
      ? homework.assignedImages
      : homework.teacherImages ?? []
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
    // 自动点评不打断记录流程：未开启图片上送时退化为纯文字点评
    if (!options?.fallbackToText) {
      return { ok: false, error: '请先在小芽助手 → 模型 → 隐私设置中开启「图片上送」' }
    }
    images = []
  }

  const profile = buildChildProfileContext(data, homework.childId, homework.subject)
  const teacherLine = homework.teacherNote
    ? `${homework.teacherNote}${homework.teacherGrade ? `（等级：${homework.teacherGrade}）` : ''}`
    : ''
  const messages = buildStudyHomeworkReviewMessages({
    childContext: profile.text,
    stage: stageLabelOf(homework.stage),
    subject: homework.subject,
    title: homework.title,
    content: homework.content,
    note: [homework.completedNote, teacherLine].filter(Boolean).join('\n老师批语：'),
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
      const emptyHint =
        result.finishReason === 'length'
          ? '模型把输出预算都用在了思考上，没有生成内容，请重试或在家长中心调高最大输出 token'
          : '模型没有返回内容'
      return { ok: false, error: result.error || emptyHint }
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
      ...review.tips.map((item) => `建议：${item}`),
      ...(review.actions.explain ? [`讲解：${review.actions.explain}`] : []),
      ...(review.actions.drills.length > 0 ? [`口头练习：${review.actions.drills.join(' / ')}`] : []),
      ...review.actions.parentTips.map((item) => `陪写提示：${item}`)
    ].join('\n'),
    data: review,
    refId: homework.id,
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
      refId: homework.id,
      date: insight.date,
      at,
      read: false,
      dismissed: false,
      model
    })
  }
  return { ok: true, insight, review }
}

export interface StudyBriefResponse {
  ok: boolean
  error?: string
  insight?: Insight
  brief?: StudyHomeworkBriefResult
}

/**
 * 记作业时的 AI 解读：讲清这次练什么、难点与完成建议。
 * 结果写入 studyBrief 洞察，供作业详情窗口展示。
 */
export async function requestStudyHomeworkBrief(
  data: AppData,
  target: string | StudyHomework,
  saveInsight: (insight: Insight) => void,
  options?: { refresh?: boolean }
): Promise<StudyBriefResponse> {
  const homework =
    typeof target === 'string'
      ? (data.studyHomework ?? []).find((item) => item.id === target)
      : target
  if (!homework) return { ok: false, error: '找不到这条作业' }
  const existing = data.insights.find(
    (insight) =>
      insight.kind === 'studyBrief' && insight.refId === homework.id && !insight.dismissed
  )
  if (existing && !options?.refresh) {
    return { ok: true, insight: existing, brief: existing.data as StudyHomeworkBriefResult }
  }
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }
  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }

  let images = homework.assignedImages ?? []
  if (images.length > 0 && api.aiListProviders) {
    try {
      const providers = await api.aiListProviders()
      const provider =
        providers.find((item) => item.id === data.settings.ai.activeProviderId) ?? providers[0]
      if (provider && !data.settings.ai.visionModel && !provider.visionModel) images = []
    } catch {
      // 读取不到模型能力时交给主进程处理，最多只是少带一张图
    }
  }
  // 图片上送未开启时退化为纯文字解读，不打断记录流程
  if (images.length > 0 && !data.settings.assistant.allowImageToCloud) images = []

  const profile = buildChildProfileContext(data, homework.childId, homework.subject)
  const messages = buildStudyHomeworkBriefMessages({
    childContext: profile.text,
    stage: stageLabelOf(homework.stage),
    subject: homework.subject,
    title: homework.title,
    content: homework.content,
    knowledgePoints: homework.knowledgePoints,
    hasImages: images.length > 0
  })

  let text: string
  let model: string | undefined
  try {
    const result = await api.aiChat({
      messages,
      imagePaths: images.map((image) => image.path),
      maxTokens: Math.min(data.settings.ai.maxTokens, 1200)
    })
    if (!result.ok || !result.text) {
      const emptyHint =
        result.finishReason === 'length'
          ? '模型把输出预算都用在了思考上，没有生成内容，请重试或在家长中心调高最大输出 token'
          : '模型没有返回内容'
      return { ok: false, error: result.error || emptyHint }
    }
    text = result.text
    model = result.model
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  }

  const brief = parseStudyHomeworkBrief(text)
  if (!brief) return { ok: false, error: '模型输出无法解析，请重试' }

  const at = nowISO()
  const insight: Insight = {
    id: uid('insight'),
    childId: homework.childId,
    kind: 'studyBrief',
    audience: 'parent',
    title: `作业解读：${homework.subject}`,
    content: [
      brief.summary,
      ...brief.focus.map((item) => `重点：${item}`),
      ...brief.tips.map((item) => `建议：${item}`),
      ...(brief.actions.explain ? [`讲解：${brief.actions.explain}`] : []),
      ...(brief.actions.drills.length > 0 ? [`口头练习：${brief.actions.drills.join(' / ')}`] : []),
      ...brief.actions.parentTips.map((item) => `陪写提示：${item}`)
    ]
      .filter(Boolean)
      .join('\n'),
    data: brief,
    refId: homework.id,
    date: dateKey(new Date()),
    at,
    read: false,
    dismissed: false,
    model
  }
  saveInsight(insight)
  return { ok: true, insight, brief }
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
      const emptyHint =
        result.finishReason === 'length'
          ? '模型把输出预算都用在了思考上，没有生成内容，请重试或在家长中心调高最大输出 token'
          : '模型没有返回内容'
      return { ok: false, error: result.error || emptyHint }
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
