import type { AiChatRequest, AiChatResult, AppData } from '../../shared/types'
import type { ReplyResult } from './pipeline.js'
import { applyVoiceAction, correctTranscript, describeSituation, type ActionResult, type VoiceAction } from '../../shared/ai/business.js'
import { INTENT_RULES, parseVoiceIntent } from './intent.js'
import { childMode as defaultChildMode, type ChildMode } from './childMode.js'
import { MOBILE_POEMS } from '../../mobile/src/lib/poemCatalog'
import type { VoiceprintGuess } from '../../shared/voiceprint.js'
import {
  answerTime,
  CAPABILITY_REPLY,
  isCapabilityAsk,
  isExitCommand,
  isReadPoemAsk,
  matchQuickQuery,
  matchTimeAsk,
  namedChildId,
  pickPoemForReading,
  poemReadingReply
} from './local.js'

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
  /** 第一句：评分几乎没听清时拿它带着孩子念 */
  firstLine: string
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
  /**
   * speaker 是这一轮声纹的判断结果：
   * - match：直接按这个孩子算（数据、称呼、音色都换人）；
   * - unsure：和这个孩子像但没把握。先按内容判断——闲聊/常识直接答，
   *   只有查自己数据或要动孩子数据的，才问一句「你是东东吗」；
   * - none / null：走默认孩子。
   */
  reply(deviceId: string, text: string, speaker?: VoiceprintGuess | null): Promise<ReplyResult>
  /** 取走待背的诗（下一轮录音拿去评测） */
  takeRecite(deviceId: string): PendingRecite | null
  /** 清掉待背状态（放弃、超时、换话题） */
  clearRecite(deviceId: string): void
  /**
   * 刚问过「你是东东吗」、还没等到回答：这一句允许更短的录音（孩子多半只回一个「是」）。
   * 终端连续对话不一定开着，所以这个状态也要告诉会话层。
   */
  hasPendingConfirm(deviceId: string): boolean
}

const PERSONA = [
  '你是「小芽」，住在孩子书桌上的伴学灯，说话像温柔的大人，句子短、口语化。',
  '只用中文，不用表情符号、不用 Markdown、不用列表；一次只问一件事；',
  '不知道的事就说不确定，别编；涉及受伤、被欺负，先让他找身边的大人。',
  '孩子想听书、听歌、看视频时，先老实说播放做不到，再给一个能做到的替代（讲个短故事、念一首诗），别只回一句不会。'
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

export function findPoem(title: string): { title: string; refText: string; firstLine: string } | null {
  const target = title.replace(/[\s《》〈〉"'“”]/g, '')
  const poem =
    MOBILE_POEMS.find((item) => item.title === target) ??
    MOBILE_POEMS.find((item) => item.title.includes(target) || target.includes(item.title))
  if (!poem) return null
  return { title: poem.title, refText: poem.lines.join(''), firstLine: poem.lines[0] ?? poem.hint }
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

/**
 * 「你是东东吗」的回答：孩子不会说标准话，常见的几种都认。
 * 真机上踩过坑：孩子答「我是」「我是这样」，旧规则只认开头是「是/对/嗯」，
 * 于是一路问下去，问成死循环。现在先剥掉语气词，再看整句里有没有肯定/否定词。
 */
const AFFIRM = /^(对|嗯|恩|是|没错|就是|啊|呀|哦|唉|诶|哎|我|就|也)+$/u
const AFFIRM_IN = /(是我|我是|就是我|对啊|对呀|对的|嗯对|没错|是的|是呀|是滴|是我呀)/u
const DENY = /^(不是|不对|错了|才不|弄错|我不是|我不是他)/u
const DENY_IN = /(不是我|才不是|不是他|不是我呀|认错|弄错)/u
const FILLER = /[\s，。！？、,.!?~～…·"'“”‘’]/gu

function isAffirm(text: string): boolean {
  const clean = text.replace(FILLER, '')
  if (!clean) return false
  if (DENY_IN.test(clean) || DENY.test(clean)) return false
  if (AFFIRM.test(clean) || AFFIRM_IN.test(clean)) return true
  // 「我是测试」「我是东东呀」这种带名字的说法也算认了
  return /^我?是.{1,4}$/u.test(clean) && !clean.includes('不')
}

function isDeny(text: string): boolean {
  const clean = text.replace(FILLER, '')
  if (!clean) return false
  return DENY.test(clean) || DENY_IN.test(clean)
}

/**
 * 这句话是不是在问「我」自己的事：表现、勋章、打卡、奖励、计时……
 * 这类必须算到具体孩子头上，声纹拿不准时要先确认一句；
 * 其余（闲聊、常识、讲个故事、问时间）谁问都是同一个答案，不该拿确认挡回去。
 */
const PERSONAL_DATA =
  /(我|俺|咱)(们)?(今天|现在|这会儿|这周|本周|这个月|最近|刚才|昨天)?(的)?(表现|勋章|徽章|奖章|打卡|奖励|兑换|计时|倒计时|积分|星星|小红花|任务|目标|成绩|分数|排名|几项)/u

export function createVoiceBrain(options: VoiceBrainOptions): VoiceBrain {
  const pending = new Map<string, PendingRecite>()
  const mode = options.childMode ?? defaultChildMode
  const now = options.now ?? (() => new Date())
  /** 声纹拿不准、这句话又确实要动孩子的数据时，先把这句话（和已解析的动作）存这里等回答 */
  const pendingConfirm = new Map<
    string,
    { childId: string; text: string; at: number; action?: VoiceAction }
  >()
  /** 同一台终端连着问了几次；问够两次就按默认孩子办，不再追问 */
  const confirmAsked = new Map<string, number>()
  const CONFIRM_TTL = 120_000

  function nameOf(data: AppData | null, childId: string | null): string {
    if (!childId) return '你'
    return data?.children.find((child) => child.id === childId)?.name ?? '你'
  }

  /**
   * 值得问一句吗？问的目的只有一个：把话算到对的孩子头上。
   * 只有「这台终端上确实有两个以上孩子，而且拿不准的那个人不是这台终端的默认孩子，
   * 并且声纹库里确实有两个以上的人可分辨」时才值得问。其余（只有一个孩子、
   * 候选就是默认孩子、只给一个人录了声纹）问了也是白问，真机上还出过
   * 「问了之后孩子答是，但终端没继续听」的死胡同。
   */
  /**
   * 这台终端上录过声纹的孩子有几个。
   * 只有一个时，「你是小明吗」问不出第二种答案：答是、答不是，最后都还是他，
   * 真机上就是这么问出「你是测试吗」、孩子答完没人接的。
   */
  function profileCount(data: AppData | null): number {
    const terminal = data?.settings.hardware?.terminal as
      | { voiceprint?: { profiles?: Record<string, unknown> } }
      | undefined
    const profiles = terminal?.voiceprint?.profiles
    return profiles && typeof profiles === 'object' ? Object.keys(profiles).length : 0
  }

  function worthAsking(doubt: { childId: string; score: number }, data: AppData | null): boolean {
    if (!data) return false
    if (data.children.length <= 1) {
      options.log?.('voiceprint.skip', { childId: doubt.childId, reason: 'single-child' })
      return false
    }
    const bound = boundChildId(data)
    if (bound && doubt.childId === bound) {
      options.log?.('voiceprint.skip', { childId: doubt.childId, reason: 'same-as-default' })
      return false
    }
    if (profileCount(data) <= 1) {
      options.log?.('voiceprint.skip', { childId: doubt.childId, reason: 'single-profile' })
      return false
    }
    return true
  }

  /**
   * 只有「要动孩子数据」的话才问「你是东东吗」：把这句话和已经解析出的动作一起存起来，
   * 等孩子答完直接办，不再重走一遍模型。问够两次就不再问，按默认孩子办。
   * 返回 null 表示不问了，调用方直接执行。
   */
  function askConfirm(
    deviceId: string,
    heard: string,
    doubt: { childId: string; score: number },
    data: AppData | null,
    action: VoiceAction | null
  ): ReplyResult | null {
    const asked = confirmAsked.get(deviceId) ?? 0
    if (asked < 2) {
      confirmAsked.set(deviceId, asked + 1)
      pendingConfirm.set(deviceId, {
        childId: doubt.childId,
        text: heard,
        at: now().getTime(),
        action: action ?? undefined
      })
      options.log?.('voiceprint.ask', {
        device: deviceId,
        childId: doubt.childId,
        score: Math.round(doubt.score * 1000) / 1000,
        asked: asked + 1,
        kind: action ? action.type : 'data'
      })
      /* 带一句「按按钮」：这台终端的连续对话不一定开着，孩子只知道等就答不上 */
      return {
        text: `你是${nameOf(data, doubt.childId)}吗？按一下按钮，说是就行。`,
        emotion: 'calm'
      }
    }
    options.log?.('voiceprint.give-up', {
      device: deviceId,
      childId: doubt.childId,
      score: Math.round(doubt.score * 1000) / 1000
    })
    return null
  }

  /** 需要就问一句；不需要（问也改变不了算谁头上）就返回 undefined，调用方直接办 */
  function maybeAsk(
    deviceId: string,
    heard: string,
    doubt: { childId: string; score: number },
    data: AppData | null,
    action: VoiceAction | null
  ): ReplyResult | null | undefined {
    if (!worthAsking(doubt, data)) return undefined
    return askConfirm(deviceId, heard, doubt, data, action)
  }

  async function runAction(
    deviceId: string,
    action: VoiceAction,
    overrideChildId?: string | null
  ): Promise<ActionResult | null> {
    const data = options.getData()
    // 声纹认出来是谁就按谁算；没认出来才回落到固定默认孩子
    const childId = overrideChildId ?? (data ? boundChildId(data) : null)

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

  /**
   * 真正回答一句话：childId 有值就按这个孩子算，没有就按默认孩子。
   *
   * doubt 是「声纹像但拿不准」：不再一进门就追问，而是按内容分流——
   * 闲聊、常识这些谁问都一样的话直接答；只有要动孩子数据（查打卡/勋章、执行动作）
   * 才在动手前问一句「你是东东吗」，并把已解析的动作存起来，答完直接办。
   */
  async function answer(
    deviceId: string,
    heard: string,
    childIdOverride: string | null,
    doubt?: { childId: string; score: number }
  ): Promise<ReplyResult> {
    const current = now()
    const data = options.getData()
    const childId = childIdOverride ?? (data ? boundChildId(data) : null)

    /* 能在本地一次查清的先查：真机上「今天有哪些打卡」「还有几个勋章」走模型要 8–15 秒，
     * 还出现过把项目名和数量编错。这类问题答案本来就在库里，直接查。 */
    const quickKind = matchQuickQuery(heard)
    if (quickKind && data && childId) {
      const named = namedChildId(data, heard, childId)
      /* 点名了别的孩子（「东东有多少勋章」）就没有身份歧义，直接按他查，不用问 */
      if (doubt && !named) {
        const outcome = maybeAsk(deviceId, heard, doubt, data, null)
        if (outcome) return outcome
        doubt = undefined
      }
      const subject = named ?? childId
      const quick = applyVoiceAction(data, { type: 'query', kind: quickKind }, { childId: subject, now: current })
      options.log?.('answer.local', { device: deviceId, kind: quickKind, childId: subject })
      return {
        text: mode.filterReply(quick.reply) ?? quick.reply,
        emotion: quick.emotion === 'happy' ? 'happy' : 'calm'
      }
    }

    /* 「我今天表现怎么样」这类没被本地规则接住、但明显在问自己的事：也要先确认是谁 */
    if (doubt && data && childId && PERSONAL_DATA.test(heard)) {
      const outcome = maybeAsk(deviceId, heard, doubt, data, null)
      if (outcome) return outcome
      doubt = undefined
    }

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
      if (doubt && data && childId) {
        // 动作会改到具体孩子的数据：先确认，确认完直接执行，不再重问模型
        const outcome = maybeAsk(deviceId, heard, doubt, data, intent.action)
        if (outcome) return outcome
        doubt = undefined
      }
      const action = await runAction(deviceId, intent.action, childIdOverride)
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
      if (doubt && data && childId) {
        const outcome = maybeAsk(deviceId, heard, doubt, data, { type: 'query', kind: fallbackKind })
        if (outcome) return outcome
        doubt = undefined
      }
      const fallback = await runAction(deviceId, { type: 'query', kind: fallbackKind }, childIdOverride)
      if (fallback) {
        options.log?.('action.inferred', { device: deviceId, kind: fallbackKind, say: clean.slice(0, 20) })
        return {
          text: mode.filterReply(fallback.reply) ?? fallback.reply,
          emotion: 'calm'
        }
      }
    }
    // 到这里说明是句谁问都一样的闲话：声纹拿不准也照答，顺手把追问计数清掉
    if (doubt) confirmAsked.delete(deviceId)
    return { text: mode.filterReply(clean) ?? clean, emotion: 'calm' }
  }

  return {
    async reply(
      deviceId: string,
      text: string,
      speaker?: VoiceprintGuess | null
    ): Promise<ReplyResult> {
      /* 高频词先纠一遍：「多少肾脏」这种听错的，别让它进模型 */
      const heard = correctTranscript(text)
      if (heard !== text) options.log?.('turn.corrected', { from: text.slice(0, 30), to: heard.slice(0, 30) })

      /* 「退出」「不聊了」是系统指令：优先处理，不能被声纹确认挡成「你是测试吗」，也不该进模型 */
      if (isExitCommand(heard)) {
        pendingConfirm.delete(deviceId)
        confirmAsked.delete(deviceId)
        pending.delete(deviceId)
        options.log?.('turn.exit', { device: deviceId, text: heard.slice(0, 20) })
        return { text: '好，我先安静一会儿。想聊天了再喊我。', emotion: 'calm' }
      }

      const verdict = mode.check(text)
      if (verdict.action !== 'ok') return { text: verdict.reply, emotion: 'calm' }

      const data = options.getData()
      const defaultChildId = data ? boundChildId(data) : null

      /* 另外三类本地直答不依赖孩子身份，放在声纹确认之前：
       * 问时间、问小芽会什么、让小芽念首诗——不该为了确认「你是东东吗」先耗一轮。 */
      if (matchTimeAsk(heard) || isCapabilityAsk(heard) || isReadPoemAsk(heard)) {
        // 换了话题就不再追着上一句问「你是东东吗」
        pendingConfirm.delete(deviceId)
        confirmAsked.delete(deviceId)
      }
      const timeAsk = matchTimeAsk(heard)
      if (timeAsk) {
        options.log?.('answer.local', { device: deviceId, kind: `time.${timeAsk}` })
        const reply = answerTime(timeAsk, now())
        return { text: mode.filterReply(reply) ?? reply, emotion: 'calm' }
      }
      if (isCapabilityAsk(heard)) {
        options.log?.('answer.local', { device: deviceId, kind: 'capability' })
        return { text: CAPABILITY_REPLY, emotion: 'calm' }
      }
      if (isReadPoemAsk(heard)) {
        pending.delete(deviceId)
        const poem = pickPoemForReading(heard, now())
        options.log?.('answer.read-poem', { device: deviceId, title: poem.title })
        return { text: poemReadingReply(poem), emotion: 'calm' }
      }

      /* 上一轮问过「你是东东吗」：这一轮先看回答，别把「是」当成新指令再走一遍模型 */
      const waiting = pendingConfirm.get(deviceId)
      if (waiting) {
        pendingConfirm.delete(deviceId)
        if (now().getTime() - waiting.at <= CONFIRM_TTL) {
          if (isAffirm(heard)) {
            options.log?.('voiceprint.confirmed', { device: deviceId, childId: waiting.childId })
            confirmAsked.delete(deviceId)
            /* 刚才已经解析出动作的，确认完直接办，不再花一次模型调用 */
            if (waiting.action) {
              const done = await runAction(deviceId, waiting.action, waiting.childId)
              if (done) {
                return {
                  text: mode.filterReply(done.reply) ?? done.reply,
                  emotion: done.emotion === 'happy' ? 'happy' : 'calm'
                }
              }
            }
            return answer(deviceId, waiting.text, waiting.childId)
          }
          if (isDeny(heard)) {
            options.log?.('voiceprint.denied', { device: deviceId, childId: waiting.childId })
            confirmAsked.delete(deviceId)
            return { text: `好，那我先按${nameOf(data, defaultChildId)}算。`, emotion: 'calm' }
          }
          /* 说的不是「是/不是」：这句当新的话按默认孩子办，别一个一个问下去 */
          options.log?.('voiceprint.confirm-dropped', { device: deviceId, heard: heard.slice(0, 20) })
          confirmAsked.delete(deviceId)
          return answer(deviceId, heard, null)
        }
        // 过了两分钟才开口：上一次的问题作废，接着按这一句重新判断
      }

      /* 认出来是谁：清掉追问计数，下次拿不准还能问一次 */
      if (speaker?.status === 'match') confirmAsked.delete(deviceId)

      /* 像但拿不准：先别急着问「你是东东吗」。
       * 交给 answer 按内容分流——闲聊、常识、问时间这些谁问都一样，直接答；
       * 只有查自己数据、或要打卡/兑换/计时这种动孩子数据的，才问一句。 */
      if (speaker?.status === 'unsure' && speaker.childId) {
        return answer(deviceId, heard, null, { childId: speaker.childId, score: speaker.score })
      }

      confirmAsked.delete(deviceId)
      return answer(deviceId, heard, speaker?.status === 'match' ? speaker.childId : null)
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
    },

    hasPendingConfirm(deviceId: string): boolean {
      const waiting = pendingConfirm.get(deviceId)
      if (!waiting) return false
      if (now().getTime() - waiting.at > CONFIRM_TTL) {
        pendingConfirm.delete(deviceId)
        return false
      }
      return true
    }
  }
}
