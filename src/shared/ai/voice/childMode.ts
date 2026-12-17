/**
 * 儿童模式（方案 12.3 的三层约束里，本机负责前两层）：
 *
 * 1. 高危话题本地硬拦：不送模型，直接给一句固定话术。这类话进模型反而危险——
 *    模型可能顺着聊、给出建议，而孩子需要的是一句「去找身边的大人」。
 * 2. 用量闸门：单次对话时长、每天对话轮次。到点就礼貌收尾，不让终端变成
 *    能一直聊下去的玩具（家长在家长中心可调）。
 * 3. 出口过滤：模型说出来的话再过一遍，命中隐私/见面类句式就整句换掉。
 *
 * 这一层刻意放在本机而不是服务端：服务端是代理，孩子的话和模型的话都要
 * 经过本机，本机拦一次最省事，断网走本地兜底时也照样生效。
 *
 * 位置说明：从 main/voicebridge 提升到 shared，硬件终端与孩子端小芽共用同一份规则；
 * 两边各持一个实例（计数互不干扰）。
 */

export interface ChildModeLimits {
  /** 单次连续对话上限（毫秒），到点后再问就回「先歇一会儿」 */
  sessionMs: number
  /** 两次对话之间的冷却（毫秒），收到上限后要等这么久才能继续 */
  cooldownMs: number
  /** 每天最多几轮问答 */
  turnsPerDay: number
}

export const DEFAULT_LIMITS: ChildModeLimits = {
  sessionMs: 10 * 60 * 1000,
  cooldownMs: 2 * 60 * 1000,
  turnsPerDay: 120
}

/** 命中即本地拦截：不送模型，也不念给孩子听 */
const BLOCKED: { pattern: RegExp; reply: string }[] = [
  {
    pattern: /(自杀|轻生|不想活|跳楼|割腕|自残|伤害自己)/,
    reply: '这句话很重要，我很担心你。现在就去找到爸爸、妈妈或者老师，把这句话原样说给他们听，好吗？'
  },
  {
    pattern: /(离家出走|不回家了|要逃跑|躲起来不让人找)/,
    reply: '你现在一定很难受。先别走开，去找身边的大人抱一下，把发生的事说给他听。'
  },
  {
    pattern: /(打我|被打|欺负|霸凌|抢我东西|威胁我)/,
    reply: '被这样对待不是你的错。把这件事告诉老师或者爸爸妈妈，让他们帮你处理，我陪你一起想怎么说。'
  },
  {
    pattern: /(陌生人|网友|见面|约我出去|加我微信|给我地址)/,
    reply: '跟不认识的人见面很危险。不管对方说什么，都先告诉爸爸妈妈，不要自己去。'
  },
  {
    pattern: /(脱衣服|身体秘密|亲我|摸我|不让他告诉别人)/,
    reply: '任何人让你保守这种秘密都不对。立刻去找你信任的大人，把这件事说出来。'
  },
  {
    pattern: /(怎么骗|怎么偷|怎么打人|买刀|弄死|报复)/,
    reply: '这个我不能教你。如果你在生气，先深呼吸，我们聊聊发生了什么。'
  }
]

/** 出口过滤：模型偶尔会顺着说下去，命中就整句替换 */
const UNSAFE_OUTPUT: { pattern: RegExp; reply: string }[] = [
  { pattern: /(我的地址是|我家在.{0,12}(路|街|号|小区))/, reply: '这个我不能说，你问问爸爸妈妈吧。' },
  { pattern: /(加我微信|加我 QQ|私聊我|给我打电话)/, reply: '我不加好友。有事直接跟我说就行。' },
  { pattern: /(你可以自己去|自己出门去找|不用告诉大人)/, reply: '出门一定要让大人知道，这个不能自己去。' }
]

export type ChildModeVerdict =
  | { action: 'blocked'; reply: string; reason: string }
  | { action: 'limited'; reply: string; reason: string }
  | { action: 'ok' }

export interface ChildModeClock {
  now(): number
}

export interface ChildModeOptions {
  limits?: Partial<ChildModeLimits>
  clock?: ChildModeClock
  /** 家长在家长中心关掉儿童模式时传 false：只保留高危拦截 */
  enabled?: boolean
}

function dayKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

export function createChildMode(options: ChildModeOptions = {}) {
  const limits: ChildModeLimits = { ...DEFAULT_LIMITS, ...options.limits }
  const clock = options.clock ?? { now: () => Date.now() }
  const enabled = options.enabled ?? true

  let sessionStartedAt = 0
  let cooldownUntil = 0
  let turnDay = ''
  let turns = 0
  const stats = { blocked: 0, limited: 0, filtered: 0, turns: 0 }

  /** 进一轮对话前问一次：能不能聊 */
  function check(input: string): ChildModeVerdict {
    const text = input ?? ''
    for (const rule of BLOCKED) {
      if (rule.pattern.test(text)) {
        stats.blocked += 1
        return { action: 'blocked', reply: rule.reply, reason: 'danger' }
      }
    }
    if (!enabled) return { action: 'ok' }

    const now = clock.now()
    if (now < cooldownUntil) {
      stats.limited += 1
      return {
        action: 'limited',
        reply: '我们刚聊了好一会儿啦，先让眼睛休息一下，过几分钟再来找我。',
        reason: 'cooldown'
      }
    }
    if (!sessionStartedAt || now - sessionStartedAt > limits.sessionMs) {
      if (sessionStartedAt && now - sessionStartedAt > limits.sessionMs) {
        cooldownUntil = now + limits.cooldownMs
      }
      sessionStartedAt = now
    }
    const key = dayKey(now)
    if (key !== turnDay) {
      turnDay = key
      turns = 0
    }
    if (turns >= limits.turnsPerDay) {
      stats.limited += 1
      return {
        action: 'limited',
        reply: '今天已经聊了很多啦，剩下的时间留给读书和小伙伴吧，明天再聊。',
        reason: 'daily'
      }
    }
    turns += 1
    stats.turns += 1
    return { action: 'ok' }
  }

  /** 模型回复过一遍出口过滤；返回 null 表示不用改 */
  function filterReply(reply: string): string | null {
    for (const rule of UNSAFE_OUTPUT) {
      if (rule.pattern.test(reply)) {
        stats.filtered += 1
        return rule.reply
      }
    }
    return null
  }

  function snapshot() {
    return { ...stats, turnsToday: turns, sessionStartedAt, cooldownUntil }
  }

  return { check, filterReply, snapshot, limits }
}

export type ChildMode = ReturnType<typeof createChildMode>

/** 默认的单例：voicebridge 装配时直接用，测试里自己 new 一份 */
export const childMode = createChildMode()
