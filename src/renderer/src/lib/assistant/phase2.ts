import type { AppData, Insight } from '@shared/types'
import { buildChildProfileContext } from '@shared/ai/context'
import {
  buildDeskCheckMessages,
  buildHomeworkReviewMessages,
  buildSchoolReminderMessages
} from '@shared/ai/prompts'
import {
  parseDeskCheck,
  parseHomeworkReview,
  parseSchoolReminder,
  type DeskCheckResult,
  type HomeworkReviewResult,
  type SchoolReminderResult
} from '@shared/ai/phase2'
import { dateKey } from '@shared/ai/time'
import { nowISO, uid } from '../date'
import { aiAvailable } from './engine'

export {
  parseDeskCheck,
  parseHomeworkReview,
  parseSchoolReminder,
  type DeskCheckResult,
  type HomeworkReviewResult,
  type SchoolReminderResult
}

const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function currentChildId(data: AppData): string {
  return data.activeChildId ?? data.children[0]?.id ?? ''
}

function insightBase(
  data: AppData,
  childId: string | null,
  kind: Insight['kind'],
  title: string,
  content: string,
  model?: string
): Insight {
  return {
    id: uid('insight'),
    childId,
    kind,
    audience: 'parent',
    title,
    content,
    date: dateKey(new Date()),
    at: nowISO(),
    read: false,
    dismissed: false,
    model
  }
}

export interface ToolResponse {
  ok: boolean
  error?: string
  insight?: Insight
}

/** 作业检查：最多 2 张图片，图片需开启上送开关 */
export async function requestHomeworkReview(
  data: AppData,
  input: {
    subject: string
    grade?: string
    note?: string
    imageDataUrls?: string[]
  },
  saveInsight: (insight: Insight) => void
): Promise<ToolResponse> {
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }
  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }

  const childId: string | null = currentChildId(data) || null
  const savedPaths: string[] = []
  if ((input.imageDataUrls?.length ?? 0) > 0) {
    if (!data.settings.assistant.allowImageToCloud) {
      return { ok: false, error: '请先在智能助手 → 模型 → 隐私设置中开启「作品图片上送」' }
    }
    for (const dataUrl of (input.imageDataUrls ?? []).slice(0, 2)) {
      const saved = await api.saveWorkImage(dataUrl)
      if (saved?.path) savedPaths.push(saved.path)
    }
  }

  const profile = buildChildProfileContext(data, childId ?? '', input.subject)
  const messages = buildHomeworkReviewMessages({
    childContext: profile.text,
    subject: input.subject,
    grade: input.grade,
    note: input.note,
    hasImages: savedPaths.length > 0
  })

  try {
    const result = await api.aiChat({
      messages,
      imagePaths: savedPaths,
      maxTokens: data.settings.ai.maxTokens
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    const review = parseHomeworkReview(result.text)
    if (!review) return { ok: false, error: '模型输出无法解析，请重试' }

    const insight = insightBase(
      data,
      childId,
      'homeworkReview',
      `作业检查：${input.subject}`,
      [
        ...review.strengths,
        ...review.mistakes.map((item) => `可改进：${item}`),
        ...review.tips.map((item) => `建议：${item}`)
      ].join('\n'),
      result.model
    )
    insight.data = review
    saveInsight(insight)
    if (review.encouragement) {
      saveInsight({
        id: uid('insight'),
        childId,
        kind: 'encouragement',
        audience: 'child',
        title: '小助手想对你说',
        content: review.encouragement,
        date: insight.date,
        at: insight.at,
        read: false,
        dismissed: false,
        model: result.model
      })
    }
    return { ok: true, insight }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  } finally {
    // 图片只用于本次检查，避免长期占用磁盘
    for (const path of savedPaths) void api.deleteWorkImage?.(path)
  }
}

/** 书桌检查：RTSP 抓帧后交给视觉模型核对清单 */
export async function requestDeskCheck(
  data: AppData,
  deviceId: string,
  saveInsight: (insight: Insight) => void
): Promise<ToolResponse> {
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }
  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持摄像头检查' }
  if (!deviceId) return { ok: false, error: '请先选择摄像头设备' }
  if (!data.settings.assistant.allowImageToCloud) {
    return { ok: false, error: '书桌画面会上送到模型厂商，请先开启「作品图片上送」' }
  }

  const capture = await api.cameraCapture(deviceId)
  if (!capture.ok || !capture.path) {
    return { ok: false, error: capture.error || '摄像头抓帧失败' }
  }

  const childId: string | null = currentChildId(data) || null
  const profile = buildChildProfileContext(data, childId ?? '', '书桌检查')
  const messages = buildDeskCheckMessages({
    childContext: profile.text,
    checklist: data.settings.assistant.deskCheck.checklist,
    hasImages: true
  })

  try {
    const result = await api.aiChat({
      messages,
      imagePaths: [capture.path],
      maxTokens: data.settings.ai.maxTokens
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    const check = parseDeskCheck(result.text)
    if (!check) return { ok: false, error: '模型输出无法解析，请重试' }

    const insight = insightBase(
      data,
      childId,
      'deskCheck',
      `书桌检查：${check.overall}`,
      [
        ...check.found.map((item) => `看到：${item}`),
        ...check.missing.map((item) => `未见：${item}`),
        ...check.suggestions.map((item) => `建议：${item}`)
      ].join('\n'),
      result.model
    )
    insight.data = check
    saveInsight(insight)
    return { ok: true, insight }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  }
}

/** 上学提醒：有城市时查天气，无城市时按通用建议生成 */
export async function requestSchoolReminder(
  data: AppData,
  saveInsight: (insight: Insight) => void
): Promise<ToolResponse> {
  if (!aiAvailable(data)) return { ok: false, error: 'AI 未启用，请先在家长中心开启' }
  const api = window.babyAPI
  if (!api) return { ok: false, error: '当前环境不支持 AI 调用' }

  const settings = data.settings.assistant.schoolReminder
  let weatherSummary = '未提供天气信息'
  if (settings.city.trim()) {
    const weather = await api.weatherFetch(settings.city.trim())
    if (weather.ok) {
      weatherSummary = [
        `${settings.city} ${weather.tempC ?? '?'}℃`,
        weather.condition,
        `湿度 ${weather.humidity ?? '?'}%`,
        `风速 ${weather.windKph ?? '?'} km/h`
      ]
        .filter(Boolean)
        .join('，')
    } else {
      weatherSummary = `天气查询失败（${weather.error ?? '未知原因'}），按季节给通用建议`
    }
  }

  const now = new Date()
  const childId: string | null = currentChildId(data) || null
  const profile = buildChildProfileContext(data, childId ?? '', '上学提醒')
  const messages = buildSchoolReminderMessages({
    childContext: profile.text,
    weekday: WEEKDAY_NAMES[now.getDay()],
    weatherSummary,
    customItems: settings.customItems
  })

  try {
    const result = await api.aiChat({
      messages,
      maxTokens: Math.min(data.settings.ai.maxTokens, 800)
    })
    if (!result.ok || !result.text) {
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    const reminder = parseSchoolReminder(result.text)
    if (!reminder) return { ok: false, error: '模型输出无法解析，请重试' }

    const insight = insightBase(
      data,
      childId,
      'schoolReminder',
      reminder.title,
      [
        reminder.items.length > 0 ? `书包：${reminder.items.join('、')}` : '',
        reminder.clothing ? `穿衣：${reminder.clothing}` : '',
        reminder.notes ? `注意：${reminder.notes}` : ''
      ]
        .filter(Boolean)
        .join('\n'),
      result.model
    )
    insight.data = { ...reminder, weather: weatherSummary }
    saveInsight(insight)
    return { ok: true, insight }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'AI 调用失败' }
  }
}
