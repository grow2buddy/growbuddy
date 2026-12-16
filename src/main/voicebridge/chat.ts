import type { AiChatRequest, AiChatResult, AppData } from '../../shared/types'
import type { ReplyResult } from './pipeline.js'
import { childMode as defaultChildMode, type ChildMode } from './childMode.js'

/**
 * 把「孩子说的一句话」变成小芽要说的那句话。
 *
 * 与 homebridge 的 runHardwareAi 不同：那边要严格 JSON（灯效/故事/诊断），
 * 这边要的是一段能直接念出来的口语，所以走普通对话，靠提示词约束长度和语气。
 * 系统提示词里刻意要求「一次只问一件事」——TTS 念长句孩子听不住，
 * 而 120 字裁剪在 pipeline 里兜底。
 */

export interface VoiceReplierOptions {
  getData: () => AppData | null
  chat: (input: AiChatRequest, overrides?: { timeoutMs?: number; maxRetries?: number }) => Promise<AiChatResult>
  now?: () => Date
  /** 儿童模式：高危硬拦、用量闸门、出口过滤；不传用默认单例 */
  childMode?: ChildMode
}

const PERSONA = [
  '你是「小芽」，住在孩子书桌上的伴学灯，说话像温柔的大人，句子短、口语化。',
  '规则：',
  '1. 只用中文，不用表情符号、不用 Markdown、不用列表，只输出一段能直接念出来的话。',
  '2. 控制在 60 字以内；孩子问得简单就一句话回答，别追问超过一个问题。',
  '3. 孩子说的事你并不知道真假时，先肯定他的感受，再给一个具体可做的小建议。',
  '4. 不承诺任何你做不到的事（不能替家长做决定、不能买东西、不能改作业分数）。',
  '5. 涉及身体不舒服、受伤、被欺负，先让他去找身边的大人，再简短安慰。',
  '6. 不打听家庭住址、学校全名、电话等隐私；孩子主动说了也不要重复。'
].join('\n')

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** 今天这个孩子已经打了哪些卡，用来回答「我今天还有什么没做」 */
function todayCheckins(data: AppData | null, childId: string | undefined, date: string): string[] {
  if (!data || !childId) return []
  const names = new Map((data.activities ?? []).map((item) => [item.id, item.name]))
  const today = (data.checkins ?? []).filter((item) => item.childId === childId && item.date === date)
  return today
    .map((item) => names.get(item.activityId) ?? item.note ?? '')
    .filter(Boolean)
    .slice(0, 8)
}

export function buildVoicePrompt(data: AppData | null, date: string): string {
  const children = data?.children ?? []
  const child = children[0]
  const lines = [PERSONA, `今天是 ${date}。`]
  if (child?.name) lines.push(`你在和「${child.name}」说话。`)
  if (child?.grade) lines.push(`他上${child.grade}年级。`)
  const done = todayCheckins(data, child?.id, date)
  lines.push(done.length ? `今天他已经完成：${done.join('、')}。` : '今天他还没有打卡记录。')
  return lines.join('\n')
}

export function createVoiceReplier(options: VoiceReplierOptions) {
  return async function reply(_deviceId: string, text: string): Promise<ReplyResult> {
    const mode = options.childMode ?? defaultChildMode
    const verdict = mode.check(text)
    if (verdict.action !== 'ok') {
      /* 高危话题和用量到顶都不进模型：省一次调用，也避免模型把不该说的说出口 */
      return { text: verdict.reply, emotion: 'calm' }
    }

    const date = localDate(options.now?.() ?? new Date())
    const prompt = buildVoicePrompt(options.getData(), date)
    const result = await options.chat(
      {
        messages: [
          { role: 'system', content: prompt },
          { role: 'user', content: text.slice(0, 500) }
        ],
        temperature: 0.6,
        maxTokens: 220
      },
      { timeoutMs: 12_000, maxRetries: 1 }
    )
    if (!result.ok || !result.text?.trim()) {
      throw new Error(result.error || '模型没有给出回应')
    }
    const clean = result.text.replace(/[\u0000-\u001f]/g, ' ').trim()
    const filtered = mode.filterReply(clean)
    return { text: filtered ?? clean, emotion: 'calm' }
  }
}
