import { parseJsonLoose } from '../json'
import type { VoiceAction } from '../business'

/**
 * 语音指令的意图层（M5）。
 *
 * 和界面侧 `shared/ai/chat.ts` 的思路一致：让模型输出严格 JSON，
 * 非法时间、越界分钟数、未知动作一律丢弃——宁可当没听懂，也不许写库写脏。
 * 模型只负责「听出要干什么」，真正做不做、能不能做由 business.ts 按规则判定，
 * 所以模型编出来的「打卡成功」不会被当真。
 *
 * 位置说明：这份规则从 main/voicebridge 提升到 shared，终端语音与孩子端小芽共用。
 */

export interface VoiceIntent {
  /** 要念给孩子听的话（动作失败时用动作自己的回执覆盖） */
  say: string
  action: VoiceAction | null
}

const QUERY_KINDS = new Set(['today', 'medals', 'rewards', 'timers'])

function clean(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value
    .replace(/[\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

function parseAction(value: unknown): VoiceAction | null {
  if (!value || typeof value !== 'object') return null
  const raw = value as Record<string, unknown>
  switch (raw.type) {
    case 'checkin': {
      const activity = clean(raw.activity, 20)
      return activity ? { type: 'checkin', activity } : null
    }
    case 'query': {
      const kind = clean(raw.kind, 10)
      return QUERY_KINDS.has(kind)
        ? { type: 'query', kind: kind as 'today' | 'medals' | 'rewards' | 'timers' }
        : null
    }
    case 'redeem': {
      const reward = clean(raw.reward, 20)
      return reward ? { type: 'redeem', reward } : null
    }
    case 'timer': {
      const minutes = Number(raw.minutes)
      if (!Number.isFinite(minutes)) return null
      const rounded = Math.round(minutes)
      if (rounded < 1 || rounded > 120) return null
      const title = clean(raw.title, 12)
      return { type: 'timer', minutes: rounded, title: title || undefined }
    }
    case 'recite': {
      const title = clean(raw.title, 30)
      return title ? { type: 'recite', title } : null
    }
    default:
      return null
  }
}

/**
 * 解析模型输出。
 * 不是 JSON（模型直接说了句人话）时按纯文本用，保证对话不中断；
 * JSON 里动作不合法则只保留 say。
 */
export function parseVoiceIntent(text: string): VoiceIntent | null {
  const trimmed = (text ?? '').trim()
  if (!trimmed) return null
  const parsed = parseJsonLoose<Record<string, unknown>>(trimmed)
  if (!parsed) {
    const plain = clean(trimmed, 200)
    return plain ? { say: plain, action: null } : null
  }
  const say = clean(parsed.say ?? parsed.reply, 200)
  const action = parseAction(parsed.action)
  if (!say && !action) return null
  return { say: say || '好呀。', action }
}

export const INTENT_RULES = [
  '除了一般聊天，你还能替孩子办这几件事，需要办的时候必须输出 JSON，不许只说话：',
  '{"say":"要念给孩子听的一句话","action":{"type":"checkin","activity":"项目名"}}',
  '{"say":"…","action":{"type":"query","kind":"today|medals|rewards|timers"}}',
  '{"say":"…","action":{"type":"redeem","reward":"奖励名"}}',
  '{"say":"…","action":{"type":"timer","minutes":10,"title":"写作业"}}',
  '{"say":"…","action":{"type":"recite","title":"静夜思"}}',
  '规则：',
  '1. activity / reward 只能照抄「现状」里给出的名字，不许自己编；找不到就 action 留空，用说话的方式告诉孩子有哪些。',
  '2. 办不办得成由系统判定，你不要提前说「已经打卡成功」「已经换好了」，say 里只写「好，我看看」。',
  '3. 只是聊天、问知识、说心情，就输出 {"say":"…"}，不要带 action。',
  '4. 一次只发一个动作。minutes 是 1 到 120 的整数。',
  '5. say 不超过 60 字，口语化，不用表情符号、不用 Markdown。',
  '6. 凡是问「还剩几项 / 多少勋章 / 能换什么 / 还剩几分钟」，一律发 query 或对应动作；',
  '   你的 say 里不许出现数字，也不许替系统算账——数字只能由系统查出来再说。',
  '7. 出练习题：严格按「现状」里的年级出题，一次只出一道，题干完整可读，答案另起一句「答案：…」；档案没写年级就先问「你现在几年级」。',
  '8. 孩子说「帮我安排今天」：say 里按顺序列今天还没做的项目（最多 4 项），不要一次发多个 checkin。'
].join('\n')
