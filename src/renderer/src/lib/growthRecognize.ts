import type { AppData, GrowthMomentKind, WorkImage } from '@shared/types'
import { buildChildProfileContext } from '@shared/ai/context'
import { buildGrowthRecognizeMessages } from '@shared/ai/prompts'
import { asConfidence, asString, asStringArray, parseJsonLoose } from '@shared/ai/json'
import { persistWorkImage, type PreparedImage } from './image'
import { todayKey } from './date'
import { aiAvailable } from './assistant/engine'

export interface GrowthRecognitionMeasurement {
  metricId: string
  value: number
}

export interface GrowthRecognitionMoment {
  kind: GrowthMomentKind
  title: string
  note: string
  content: string
  tags: string[]
}

export interface GrowthRecognition {
  date: string
  confidence: number
  measurements: GrowthRecognitionMeasurement[]
  moment?: GrowthRecognitionMoment
  reason?: string
}

export interface GrowthRecognitionResponse {
  ok: boolean
  error?: string
  /** 已落盘的图片，供保存时挂到记录上；失败时已由内部清理 */
  image?: WorkImage
  result?: GrowthRecognition
}

const METRIC_ALIASES: Record<string, string> = {
  height: 'height',
  身高: 'height',
  weight: 'weight',
  体重: 'weight',
  vision_left: 'vision_left',
  'vision left': 'vision_left',
  left_eye: 'vision_left',
  'left eye': 'vision_left',
  左眼: 'vision_left',
  左眼度数: 'vision_left',
  vision_right: 'vision_right',
  'vision right': 'vision_right',
  right_eye: 'vision_right',
  'right eye': 'vision_right',
  右眼: 'vision_right',
  右眼度数: 'vision_right'
}

const METRIC_RANGES: Record<string, [number, number]> = {
  height: [30, 250],
  weight: [1, 200],
  vision_left: [0, 2000],
  vision_right: [0, 2000]
}

const MOMENT_KINDS = new Set<GrowthMomentKind>([
  'first',
  'essay',
  'award',
  'quote',
  'milestone',
  'health',
  'custom'
])

function normalizeMetric(value: unknown): string | null {
  const text = asString(value, 20)
  if (!text) return null
  return METRIC_ALIASES[text] ?? METRIC_ALIASES[text.toLowerCase()] ?? null
}

function normalizeDate(value: unknown): string {
  const text = asString(value, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return ''
  return text <= todayKey() ? text : ''
}

/** 解析模型返回的 JSON；所有字段都做范围与白名单校验，坏数据直接丢弃 */
export function parseGrowthRecognition(text: string): GrowthRecognition | null {
  const parsed = parseJsonLoose<Record<string, unknown>>(text)
  if (!parsed) return null

  const measurements: GrowthRecognitionMeasurement[] = []
  const seen = new Set<string>()
  if (Array.isArray(parsed.measurements)) {
    for (const item of parsed.measurements) {
      if (!item || typeof item !== 'object') continue
      const raw = item as Record<string, unknown>
      const metricId = normalizeMetric(raw.metric)
      if (!metricId || seen.has(metricId)) continue
      const value = Number(raw.value)
      if (!Number.isFinite(value)) continue
      const range = METRIC_RANGES[metricId]
      if (range && (value < range[0] || value > range[1])) continue
      seen.add(metricId)
      measurements.push({ metricId, value })
    }
  }

  let moment: GrowthRecognitionMoment | undefined
  if (parsed.moment && typeof parsed.moment === 'object') {
    const raw = parsed.moment as Record<string, unknown>
    const title = asString(raw.title, 40)
    if (title) {
      const kindText = asString(raw.kind, 20) as GrowthMomentKind
      const kind = MOMENT_KINDS.has(kindText) ? kindText : 'custom'
      moment = {
        kind,
        title,
        note: asString(raw.note, 120),
        content: kind === 'essay' ? asString(raw.content, 2000) : '',
        tags: asStringArray(raw.tags, 3, 20)
      }
    }
  }

  return {
    date: normalizeDate(parsed.date),
    confidence: asConfidence(parsed.confidence, 0.6),
    measurements,
    moment,
    reason: asString(parsed.reason, 200) || undefined
  }
}

async function removeImage(image?: WorkImage): Promise<void> {
  if (!image?.path || image.path.startsWith('data:')) return
  try {
    await window.babyAPI?.deleteWorkImage?.(image.path)
  } catch {
    // 清理失败不阻塞主流程
  }
}

/** 检查当前配置是否具备识图能力（AI 已启用 + 图片上送 + 视觉模型） */
export async function growthVisionStatus(
  data: AppData
): Promise<{ ok: boolean; error?: string }> {
  if (!aiAvailable(data)) {
    return { ok: false, error: 'AI 未启用，请先在家长中心 → 小芽助手开启' }
  }
  if (!data.settings.assistant.allowImageToCloud) {
    return { ok: false, error: '请先在小芽助手 → 模型 → 隐私设置中开启「图片上送」' }
  }
  let visionReady = Boolean(data.settings.ai.visionModel)
  if (!visionReady) {
    try {
      const providers = await window.babyAPI!.aiListProviders()
      const provider =
        providers.find((item) => item.id === data.settings.ai.activeProviderId) ?? providers[0]
      visionReady = Boolean(provider?.visionModel)
    } catch {
      // 读取不到模型能力时按不支持处理
    }
  }
  if (!visionReady) {
    return { ok: false, error: '当前模型不支持看图片，请在「小芽助手 → 模型」选择视觉模型' }
  }
  return { ok: true }
}

/** 拍照识别：落盘图片 → 调用视觉模型 → 解析为可编辑草稿 */
export async function recognizeGrowthPhoto(input: {
  data: AppData
  childId: string
  image: PreparedImage
  hint?: 'auto' | 'measurement' | 'moment'
}): Promise<GrowthRecognitionResponse> {
  const status = await growthVisionStatus(input.data)
  if (!status.ok) return { ok: false, error: status.error }

  let image: WorkImage
  try {
    image = await persistWorkImage(input.image)
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '图片保存失败' }
  }

  const api = window.babyAPI
  if (!api) {
    await removeImage(image)
    return { ok: false, error: '当前环境不支持拍照识别' }
  }

  const profile = buildChildProfileContext(input.data, input.childId, '成长档案')
  const messages = buildGrowthRecognizeMessages({
    childContext: profile.text,
    hint: input.hint ?? 'auto',
    hasImages: true
  })

  try {
    const result = await api.aiChat({
      messages,
      imagePaths: [image.path],
      maxTokens: input.data.settings.ai.maxTokens
    })
    if (!result.ok || !result.text) {
      await removeImage(image)
      return { ok: false, error: result.error || '模型没有返回内容' }
    }
    const parsed = parseGrowthRecognition(result.text)
    if (!parsed) {
      await removeImage(image)
      return { ok: false, error: '模型输出无法解析，请手动填写' }
    }
    return { ok: true, image, result: parsed }
  } catch (error) {
    await removeImage(image)
    return {
      ok: false,
      error: error instanceof Error ? error.message : '识别失败，请稍后再试'
    }
  }
}
