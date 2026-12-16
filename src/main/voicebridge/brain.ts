import type { AiChatRequest, AiChatResult, AppData } from '../../shared/types'
import type { ReplyResult } from './pipeline.js'
import { applyVoiceAction, correctTranscript, describeSituation, type ActionResult, type VoiceAction } from '../../shared/ai/business.js'
import { INTENT_RULES, parseVoiceIntent } from './intent.js'
import { childMode as defaultChildMode, type ChildMode } from './childMode.js'
import { MOBILE_POEMS } from '../../mobile/src/lib/poemCatalog'

/**
 * 「小芽」的大脑（M5）：一句话进来，先看是不是要办事，再决定回什么。
 *
 * 分支顺序：
 * 1. 儿童模式硬拦（高危、用量闸门）——不进模型；
 * 2. 模型判意图（严格 JSON，见 intent.ts）；
 * 3. 有动作就按业务规则执行（business.ts），回执以执行结果为准，
 *    模型说的「已经打卡成功」不算数；
 * 4. 没有动作就用模型的话。
 *
 * 背诵要先应一声、再等下一轮录音，所以这里存了一份「待背清单」，
 * 由 main.ts 在下一轮音频到达时取走。
 */

export interface PendingRecite {
  title: string
  refText: string
  startedAt: number
}

export interface VoiceBrainOptions {
  getData: () => AppData | null
  chat: (input: AiChatRequest, overrides?: { timeoutMs?: number; maxRetries?: number }) => Promise<AiChatResult>
  /** 写入数据（打卡/兑换/计时）；不传则动作只算不存，用于测试 */
  mutate?: (mutator: (data: AppData) => void) => Promise<unknown>
  now?: () => Date
  childMode?: ChildMode
  log?: (event: string, data?: Record<string, unknown>) => void
}

export interface VoiceBrain {
  reply(deviceId: string, text: string): Promise<ReplyResult>
  /** 取走待背的诗（下一轮录音拿去评测） */
  takeRecite(deviceId: string): PendingRecite | null
  /** 清掉待背状态（放弃、超时、换话题） */
  clearRecite(deviceId: string): void
}

const PERSONA = [
  '你是「小芽」，住在孩子书桌上的伴学灯，说话像温柔的大人，句子短、口语化。',
  '只用中文，不用表情符号、不用 Markdown、不用列表；一次只问一件事；',
  '不知道的事就说不确定，别编；涉及受伤、被欺负，先让他找身边的大人。'
].join('\n')

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/** 设备绑定的孩子：终端设置里的默认孩子 → 当前孩子 → 第一个孩子 */
export function boundChildId(data: AppData): string | null {
  const terminal = data.settings.hardware?.terminal as { defaultChildId?: string } | undefined
  const children = data.children ?? []
  const wanted = terminal?.defaultChildId
  if (wanted && children.some((child) => child.id === wanted)) return wanted
  if (data.activeChildId && children.some((child) => child.id === data.activeChildId)) return data.activeChildId
  return children[0]?.id ?? null
}

export function findPoem(title: string): { title: string; refText: string } | null {
  const target = title.replace(/[\s《》〈〉"'“”]/g, '')
  const poem =
    MOBILE_POEMS.find((item) => item.title === target) ??
    MOBILE_POEMS.find((item) => item.title.includes(target) || target.includes(item.title))
  if (!poem) return null
  return { title: poem.title, refText: poem.lines.join('') }
}

/**
 * 兜底识别：模型该发动作却没发、还自己报了数字时，按关键词走本地查询。
 *
 * 真机上就出过这一条——孩子问「我还有多少没打卡」，模型直接说「还有 6 个」，
 * 实际 17 个。数字这种事不能交给模型，宁可重复查一次。
 */
export function inferQueryKind(text: string): 'today' | 'medals' | 'rewards' | 'timers' | null {
  const value = text ?? ''
  if (/(勋章|徽章|奖章|星星币)/.test(value)) return 'medals'
  if (/(兑换|能换|换什么|奖励|变现)/.test(value)) return 'rewards'
  if (/(计时|倒计时|还剩几分钟|还剩多少分钟|剩几分钟)/.test(value)) return 'timers'
  if (/(还剩|还有|没做|没打|打卡|没背|没读)/.test(value)) return 'today'
  return null
}

const HAS_NUMBER = /[0-9零一二三四五六七八九十百千万两]/

export function createVoiceBrain(options: VoiceBrainOptions): VoiceBrain {
  const pending = new Map<string, PendingRecite>()
  const mode = options.childMode ?? defaultChildMode
  const now = options.now ?? (() => new Date())

  async function runAction(deviceId: string, action: VoiceAction): Promise<ActionResult | null> {
    const data = options.getData()
    const childId = data ? boundChildId(data) : null

    if (action.type === 'recite') {
      const poem = findPoem(action.title)
      if (!poem) {
        const sample = MOBILE_POEMS.slice(0, 3).map((item) => item.title).join('、')
        return {
          ok: false,
          reply: `我这边的诗里没有《${action.title}》，先试试${sample}这几首吧。`,
          emotion: 'calm',
          summary: 'recite.unknown-poem'
        }
      }
      pending.set(deviceId, { ...poem, startedAt: now().getTime() })
      return {
        ok: true,
        reply: `好呀，那你背《${poem.title}》，背完松开按钮，我来听听。`,
        emotion: 'calm',
        summary: `recite.start:${poem.title}`
      }
    }

    if (!data || !childId) {
      return { ok: false, reply: '电脑端还没准备好孩子的资料，等一会儿再试。', emotion: 'calm', summary: 'action.no-child' }
    }

    const context = { childId, now: now() }
    let result = applyVoiceAction(data, action, context)
    if (result.data && options.mutate) {
      const patch = result.data
      try {
        await options.mutate((draft) => {
          // 只把本次真正改动的四个集合按最新快照覆盖，避免整份数据回滚掉别人的改动
          draft.checkins = patch.checkins
          draft.goals = patch.goals
          draft.awards = patch.awards
          draft.pets = patch.pets
          draft.rewards = patch.rewards
          draft.redemptions = patch.redemptions
          draft.timers = patch.timers
        })
      } catch (error) {
        options.log?.('action.persist-failed', {
          device: deviceId,
          type: action.type,
          error: error instanceof Error ? error.message : String(error)
        })
        result = {
          ok: false,
          reply: '刚才没存下来，再说一次好不好？',
          emotion: 'calm',
          summary: `${action.type}.persist-failed`
        }
      }
    }
    options.log?.('action.done', {
      device: deviceId,
      childId,
      summary: result.summary,
      ok: result.ok,
      reply: result.reply.slice(0, 30)
    })
    return result
  }

  return {
    async reply(deviceId: string, text: string): Promise<ReplyResult> {
      const verdict = mode.check(text)
      if (verdict.action !== 'ok') return { text: verdict.reply, emotion: 'calm' }

      /* 高频词先纠一遍：「多少肾脏」这种听错的，别让它进模型 */
      const heard = correctTranscript(text)
      if (heard !== text) options.log?.('turn.corrected', { from: text.slice(0, 30), to: heard.slice(0, 30) })

      const current = now()
      const data = options.getData()
      const childId = data ? boundChildId(data) : null
      const situation = data && childId ? describeSituation(data, childId, current) : `今天：${localDate(current)}`
      const system = [PERSONA, INTENT_RULES, '现状：', situation].join('\n')

      const result = await options.chat(
        {
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: heard.slice(0, 500) }
          ],
          temperature: 0.4,
          maxTokens: 220
        },
        { timeoutMs: 12_000, maxRetries: 1 }
      )
      if (!result.ok || !result.text?.trim()) throw new Error(result.error || '模型没有给出回应')

      const intent = parseVoiceIntent(result.text)
      if (!intent) throw new Error('模型回复无法解析')

      if (intent.action) {
        const action = await runAction(deviceId, intent.action)
        if (action) {
          return {
            text: mode.filterReply(action.reply) ?? action.reply,
            emotion: action.emotion === 'happy' ? 'happy' : 'calm'
          }
        }
      }

      const clean = intent.say || '嗯，我在听。'
      /* 模型没发动作却报了数字，而且问的正是「还剩多少 / 多少勋章」这类可查的事：
       * 不用它的数字，改用本地查询的结果。 */
      const fallbackKind = inferQueryKind(heard)
      if (!intent.action && fallbackKind && HAS_NUMBER.test(clean)) {
        const fallback = await runAction(deviceId, { type: 'query', kind: fallbackKind })
        if (fallback) {
          options.log?.('action.inferred', { device: deviceId, kind: fallbackKind, say: clean.slice(0, 20) })
          return {
            text: mode.filterReply(fallback.reply) ?? fallback.reply,
            emotion: 'calm'
          }
        }
      }
      return { text: mode.filterReply(clean) ?? clean, emotion: 'calm' }
    },

    takeRecite(deviceId: string): PendingRecite | null {
      const item = pending.get(deviceId) ?? null
      if (!item) return null
      pending.delete(deviceId)
      // 两分钟内没背就当放弃了，免得孩子过十分钟随便说句话被拿去打分
      if (now().getTime() - item.startedAt > 120_000) return null
      return item
    },

    clearRecite(deviceId: string): void {
      pending.delete(deviceId)
    }
  }
}
