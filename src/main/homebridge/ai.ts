import type { AiChatRequest, AiChatResult, AppData } from '../../shared/types'
import type {
  HardwareAiAudit,
  HardwareAiResult,
  HardwareAnalysis,
  HardwareIntent,
  HardwareStory,
  HardwareVision
} from '../../shared/hardware'
import type { MainDataStore } from './store'

export type HardwareAiMode = HardwareAiAudit['mode']
export interface HardwareAiInput {
  mode: HardwareAiMode
  input: string
  imagePath?: string
}

type HardwareAiData = HardwareIntent | HardwareStory | HardwareVision | HardwareAnalysis

interface HardwareAiDependencies {
  store: MainDataStore
  getData: () => AppData | null
  configured: () => boolean
  chat: (
    input: AiChatRequest,
    overrides?: { timeoutMs?: number; maxRetries?: number }
  ) => Promise<AiChatResult>
  now?: () => Date
}

class DailyLimitError extends Error {}

function exactObject(value: unknown, fields: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('结果必须是对象')
  const object = value as Record<string, unknown>
  const keys = Object.keys(object)
  if (keys.length !== fields.length || keys.some((key) => !fields.includes(key))) {
    throw new Error('结果含未知或缺失字段')
  }
  return object
}

function string(value: unknown, max: number, allowEmpty = false): string {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim())) {
    throw new Error('文本字段不合规')
  }
  return value
}

function enumValue<T extends string>(value: unknown, values: readonly T[]): T {
  if (typeof value !== 'string' || !values.includes(value as T)) throw new Error('枚举字段不合规')
  return value as T
}

export function parseHardwareAiOutput(mode: HardwareAiMode, text: string): HardwareAiData {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('模型结果不是严格 JSON')
  }
  if (mode === 'intent') {
    const value = exactObject(raw, ['color', 'bright'])
    const color = enumValue(value.color, ['red', 'green', 'blue', 'warm', 'off'] as const)
    if (typeof value.bright !== 'number' || !Number.isFinite(value.bright) ||
        value.bright < 0 || value.bright > 1) {
      throw new Error('亮度必须在 0 到 1 之间')
    }
    return { color, bright: value.bright }
  }
  if (mode === 'story') {
    const value = exactObject(raw, ['title', 'segments'])
    if (!Array.isArray(value.segments) || value.segments.length !== 3) {
      throw new Error('故事必须恰好三段')
    }
    return {
      title: string(value.title, 40),
      segments: value.segments.map((segment) => {
        const item = exactObject(segment, ['text', 'mood'])
        return {
          text: string(item.text, 60),
          mood: enumValue(item.mood, ['calm', 'happy', 'curious'] as const)
        }
      })
    }
  }
  if (mode === 'vision') {
    const value = exactObject(raw, ['problem', 'confidence', 'action'])
    const problem = enumValue(value.problem, ['healthy', 'dry', 'overwatered', 'pests', 'light', 'unclear'] as const)
    if (typeof value.confidence !== 'number' || !Number.isFinite(value.confidence) ||
        value.confidence < 0.6 || value.confidence > 1) {
      throw new Error('视觉诊断置信度不足或越界')
    }
    return {
      problem,
      confidence: value.confidence,
      action: enumValue(value.action, ['none', 'water', 'check', 'retake'] as const)
    }
  }
  const value = exactObject(raw, ['suggestions'])
  if (!Array.isArray(value.suggestions) || value.suggestions.length < 1 || value.suggestions.length > 3) {
    throw new Error('建议数量必须为 1 到 3 条')
  }
  return {
    suggestions: value.suggestions.map((suggestion) => {
      const item = exactObject(suggestion, ['condition', 'action', 'expected', 'risk'])
      return {
        condition: string(item.condition, 100),
        action: enumValue(item.action, ['announce', 'light', 'record'] as const),
        expected: string(item.expected, 100),
        risk: enumValue(item.risk, ['low', 'medium'] as const)
      }
    })
  }
}

export function stripHardwarePrivacy(input: string, names: string[] = []): string {
  let output = input.slice(0, 2000)
  for (const name of [...new Set(names)].filter(Boolean).sort((a, b) => b.length - a.length)) {
    output = output.split(name).join('孩子')
  }
  return output
    .replace(/(?<!\d)1[3-9]\d{9}(?!\d)/g, '某电话')
    .replace(/(?<!\d)\d{3,4}-\d{7,8}(?!\d)/g, '某电话')
    .replace(/我叫[\p{L}\p{N}_-]{1,20}/gu, '我叫孩子')
    .replace(/[\p{L}\p{N}]{2,30}(?:小学|中学|学校|幼儿园)/gu, '某学校')
    .replace(/[\p{L}\p{N}]{2,12}(?:省|市|区|县)[\p{L}\p{N}]{1,20}(?:路|街|道|巷|小区|花园)[\p{L}\p{N}-]{0,20}/gu, '某地址')
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function fallbackData(mode: HardwareAiMode, data: AppData | null, now: Date): HardwareAiData {
  if (mode === 'intent') return { color: 'warm', bright: 0.5 }
  if (mode === 'story') {
    return {
      title: '小芽的种子',
      segments: [
        { text: '小芽把一粒种子轻轻放进土里，决定每天观察它。', mood: 'curious' },
        { text: '种子喝了一点水，在暖暖的阳光下慢慢探出头。', mood: 'happy' },
        { text: '小芽明白，耐心记录也是一种了不起的照顾。', mood: 'calm' }
      ]
    }
  }
  if (mode === 'vision') return { problem: 'unclear', confidence: 0, action: 'retake' }
  const since = now.getTime() - 7 * 24 * 60 * 60_000
  const events = (data?.hardwareEvents ?? []).filter((event) => Date.parse(event.at) >= since)
  const focus = events.filter((event) => event.type === 'focus_done').length
  return {
    suggestions: [{
      condition: `近 7 天本地记录 ${events.length} 条硬件事件，完成专注 ${focus} 次`,
      action: 'record',
      expected: '继续保留本地记录，下周再观察变化',
      risk: 'low'
    }]
  }
}

function messagesFor(mode: HardwareAiMode, input: string): AiChatRequest['messages'] {
  const schemas: Record<HardwareAiMode, string> = {
    intent: '只输出 JSON {"color":"red|green|blue|warm|off","bright":0到1的数字}，不要输出其他字段或 Markdown。',
    story: '只输出 JSON {"title":"不超过40字","segments":[{"text":"不超过60字","mood":"calm|happy|curious"}]}，segments 恰好三段，不要其他字段或 Markdown。',
    vision: '只输出 JSON {"problem":"healthy|dry|overwatered|pests|light|unclear","confidence":0到1的数字,"action":"none|water|check|retake"}，不要其他字段或 Markdown。',
    analysis: '只输出 JSON {"suggestions":[{"condition":"不超过100字","action":"announce|light|record","expected":"不超过100字","risk":"low|medium"}]}，建议1到3条，不要其他字段或 Markdown。'
  }
  return [
    { role: 'system', content: `${schemas[mode]} 所有现实动作都只是待家长确认的建议，不得声称已经执行。` },
    { role: 'user', content: input }
  ]
}

function success(mode: HardwareAiMode, data: HardwareAiData, offline: boolean, audit: HardwareAiAudit): HardwareAiResult {
  return { mode, ok: true, offline, data, audit } as HardwareAiResult
}

function failure(mode: HardwareAiMode, offline: boolean, error: string, audit: HardwareAiAudit): HardwareAiResult {
  return { mode, ok: false, offline, error, audit }
}

function auditOf(
  mode: HardwareAiMode,
  started: number,
  result: HardwareAiAudit['result'],
  offline: boolean,
  model?: string
): HardwareAiAudit {
  return {
    at: new Date().toISOString(),
    mode,
    model,
    durationMs: Math.max(0, Date.now() - started),
    valid: result === 'ok',
    offline,
    result
  }
}

export async function runHardwareAi(
  rawInput: HardwareAiInput,
  deps: HardwareAiDependencies
): Promise<HardwareAiResult> {
  const started = Date.now()
  const now = deps.now?.() ?? new Date()
  if (!rawInput || typeof rawInput !== 'object' ||
      Object.keys(rawInput).some((key) => !['mode', 'input', 'imagePath'].includes(key)) ||
      !['intent', 'story', 'vision', 'analysis'].includes(rawInput.mode) ||
      typeof rawInput.input !== 'string' || rawInput.input.length > 1000 || !rawInput.input.trim() ||
      (rawInput.mode === 'intent' && rawInput.input.length > 100) ||
      (rawInput.mode === 'story' && rawInput.input.length > 300) ||
      (rawInput.mode === 'vision' && rawInput.input.length > 200) ||
      (rawInput.imagePath !== undefined &&
        (typeof rawInput.imagePath !== 'string' || rawInput.imagePath.length > 512 || rawInput.imagePath.includes('\0')))) {
    const audit = auditOf(rawInput?.mode ?? 'intent', started, 'rejected', false)
    return failure(audit.mode, false, '硬件 AI 输入不合规', audit)
  }
  const input = rawInput
  if (input.mode !== 'vision' && input.imagePath !== undefined) {
    const audit = auditOf(input.mode, started, 'rejected', false)
    return failure(input.mode, false, '只有视觉诊断可以包含图片', audit)
  }

  const recordAudit = async (audit: HardwareAiAudit): Promise<void> => {
    try {
      await deps.store.mutate((data) => {
        data.hardwareAiAudit = [...(data.hardwareAiAudit ?? []), audit].slice(-200)
      })
    } catch {
      // 审计落盘失败不影响设备离线回退。
    }
  }
  const fallback = async (): Promise<HardwareAiResult> => {
    const audit = auditOf(input.mode, started, 'fallback', true)
    await recordAudit(audit)
    return success(input.mode, fallbackData(input.mode, deps.getData(), now), true, audit)
  }

  const data = deps.getData()
  const settings = data?.settings
  if (!settings?.ai.enabled || !settings.hardware.ai.enabled || !deps.configured()) return fallback()
  if ((input.mode === 'story' && !settings.hardware.ai.allowStory) ||
      (input.mode === 'vision' && !settings.hardware.ai.allowVision) ||
      (input.mode === 'analysis' && !settings.hardware.ai.allowAnalysis)) return fallback()
  if (input.mode === 'vision' &&
      (!input.imagePath || !settings.assistant.allowImageToCloud)) return fallback()

  const date = localDate(now)
  const dailyLimit = Number.isFinite(settings.hardware.ai.dailyLimit)
    ? Math.max(0, Math.floor(settings.hardware.ai.dailyLimit))
    : 20
  try {
    await deps.store.mutate((current) => {
      const usage = current.hardwareAiUsage?.date === date
        ? current.hardwareAiUsage
        : { date, count: 0 }
      if (usage.count >= dailyLimit) throw new DailyLimitError()
      current.hardwareAiUsage = { date, count: usage.count + 1 }
    })
  } catch (error) {
    if (error instanceof DailyLimitError) return fallback()
    const audit = auditOf(input.mode, started, 'fallback', true)
    await recordAudit(audit)
    return failure(input.mode, true, '本地用量保存失败', audit)
  }

  const safeInput = stripHardwarePrivacy(input.input, data?.children.map((child) => child.name) ?? [])
  const result = await deps.chat({
    messages: messagesFor(input.mode, safeInput),
    imagePaths: input.imagePath ? [input.imagePath] : undefined,
    temperature: 0.2,
    maxTokens: input.mode === 'story' ? 800 : input.mode === 'analysis' ? 600 : 256
  }, { timeoutMs: 8000, maxRetries: 1 })

  if (!result.ok || !result.text) return fallback()
  try {
    const parsed = parseHardwareAiOutput(input.mode, result.text)
    const audit = auditOf(input.mode, started, 'ok', false, result.model)
    await recordAudit(audit)
    return success(input.mode, parsed, false, audit)
  } catch (error) {
    const audit = auditOf(input.mode, started, 'rejected', false, result.model)
    await recordAudit(audit)
    return failure(
      input.mode,
      false,
      error instanceof Error ? error.message : '模型结果未通过安全校验',
      audit
    )
  }
}
