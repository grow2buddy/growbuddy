import type { AppData } from '../../shared/types'
import { MOBILE_POEMS, type MobilePoem } from '../../mobile/src/lib/poemCatalog'

/**
 * 语音入口的「本地直答」（M7）。
 *
 * 真机对话记录里能看出两类浪费：
 * 1. 孩子问「现在几点」「今天有哪些打卡」，模型要花 8–20 秒，还可能把项目名编错；
 * 2. 「退出」这类系统指令被当成普通对话，卡在声纹确认里一路问「你是测试吗」。
 *
 * 所以把这几类「本地一定答得比模型准、而且更快」的话提到模型前面：
 * 时间、今天要做什么、勋章余额、能换什么、还剩几分钟、让小芽念首诗、问小芽会什么。
 * 判断一律用窄规则（短句 + 固定说法），拿不准就交给模型，宁可慢一点也不要答错。
 */

/** 去掉标点与空白后再比对：「退出。」「几点？」都能命中 */
function compact(text: string): string {
  return (text ?? '').replace(/[\s，。！？、,.!?~～…·"'“”‘’]/gu, '')
}

/* ---------------------------------------------------------------- 系统指令 */

const EXIT_PATTERN =
  /^(退出|退出对话|结束|结束对话|关闭|关掉|不聊了|先这样|拜拜|再见|我走了|睡觉了)(吧|啦|了|啊|呀)?$/u

/** 「退出」「不聊了」「拜拜」：结束这一轮，不进模型、也不等声纹确认 */
export function isExitCommand(text: string): boolean {
  const clean = compact(text)
  return clean.length > 0 && clean.length <= 10 && EXIT_PATTERN.test(clean)
}

/* ------------------------------------------------------------------ 时间 */

export type TimeAsk = 'clock' | 'date' | 'weekday'

/**
 * 孩子说话前爱加的那一两个字：「那现在几点了」「嗯，几点了」「小芽，今天几号」。
 * 追问完一句身份之后，下一句几乎都会带「那」，真机上就是这么掉进模型兜底的。
 */
const LEADING_FILLER = /^(?:那么|那|嗯|呃|啊|哎|诶|欸|请问|小芽|喂|好的|好)+/u

function stripFiller(text: string): string {
  return text.replace(LEADING_FILLER, '')
}

/**
 * 时间类提问。只认短句和完整问法：
 * 「现在几点」「几点了」「今天几号」「今天星期几」；
 * 「什么时间不能兑换」这种长句不拦，交给模型。
 */
export function matchTimeAsk(text: string): TimeAsk | null {
  const clean = stripFiller(compact(text))
  if (!clean || clean.length > 14) return null
  if (/^(请问|小芽)?(今天|今日|现在)?(是)?(几号|多少号|什么日子|几月几日|几月几号)(呢|啊|呀|了)?$/u.test(clean)) return 'date'
  if (/^(请问|小芽)?(今天|今日|现在)?(是)?(星期几|周几|礼拜几)(呢|啊|呀|了)?$/u.test(clean)) return 'weekday'
  if (/^(请问|小芽)?(现在|这会儿|目前)?(是)?(几点|几点钟|几点了?)(呢|啊|呀|了)?$/u.test(clean)) return 'clock'
  if (/^(请问|小芽)?(现在|这会儿|目前)?(是)?什么(时间|时辰)(呢|啊|呀|了)?$/u.test(clean)) return 'clock'
  return null
}

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

function partOfDay(hour: number): string {
  if (hour < 5) return '凌晨'
  if (hour < 9) return '早上'
  if (hour < 12) return '上午'
  if (hour === 12) return '中午'
  if (hour < 18) return '下午'
  if (hour < 23) return '晚上'
  return '深夜'
}

/** 时间类提问的本地回答：不调模型，也不编 */
export function answerTime(ask: TimeAsk, now: Date): string {
  const weekday = WEEKDAYS[now.getDay()] ?? ''
  if (ask === 'weekday') return `今天是星期${weekday}。`
  if (ask === 'date') return `今天是 ${now.getMonth() + 1} 月 ${now.getDate()} 日，星期${weekday}。`
  const hour = now.getHours()
  const minute = now.getMinutes()
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `现在是${partOfDay(hour)} ${hour12} 点${minute ? ` ${minute} 分` : '整'}。`
}

/* ------------------------------------------------------------ 数据类查询 */

export type QuickQueryKind = 'today' | 'medals' | 'rewards' | 'timers'

/**
 * 能在本地一次查清的提问。
 *
 * 只收真机上出现过的说法，且都带「多少 / 几 / 还剩 / 今天」这类标记：
 * 「勋章有什么用」不算，「我还有多少勋章」才算——否则会把聊知识的话也抢成查询。
 */
export function matchQuickQuery(text: string): QuickQueryKind | null {
  const clean = compact(text)
  if (!clean || clean.length > 24) return null

  if (/(勋章|徽章|奖章)/u.test(clean) && /(多少|几个|几枚|几颗|还有|还剩)/u.test(clean)) return 'medals'
  if (/(能|可以|用勋章|拿勋章)(换|兑换)(什么|啥|哪些|点什么)/u.test(clean)) return 'rewards'
  if (/有什么(能|可以)(换|兑换)/u.test(clean)) return 'rewards'
  if (/(还剩|还有|剩)(多少|几)(分钟|时间)/u.test(clean)) return 'timers'
  if (/计时(还|剩).*(多少|几)/u.test(clean)) return 'timers'
  // 作业、考试、上学有各自的功能，别被「今天有哪些…」抢成打卡查询
  if (/(作业|考试|成绩|上学|书包)/u.test(clean)) return null
  if (/(今天|今日).*(打卡|还有|剩|没做|没打|做什么|哪些)/u.test(clean)) return 'today'
  if (/(还有|还剩).*(多少|几).*(项|个)?(没|没做|没打)/u.test(clean)) return 'today'
  if (/(还有|还剩)(什么|哪些)(没|要)(做|打)/u.test(clean)) return 'today'
  // 真机上「没打卡」被识别成「没算账」：语音侧只有打卡这一本账，按今天查
  if (/还有多少(没)?(算账|打卡)/u.test(clean)) return 'today'
  return null
}

/** 话里点名了另一个孩子（「东东有多少勋章」）：查询按被点名的孩子算，改归属的事不做 */
export function namedChildId(data: AppData, text: string, currentChildId: string | null): string | null {
  const hits = (data.children ?? []).filter(
    (child) => child.id !== currentChildId && child.name.length >= 2 && text.includes(child.name)
  )
  return hits.length === 1 ? hits[0]!.id : null
}

/* -------------------------------------------------------------- 能力介绍 */

const CAPABILITY_PATTERN =
  /^(请问|小芽)?(你|小芽)(能|会|可以)(做|干)(什么|些什么|啥)|^(你|小芽)(有|会)(什么|哪些)(本领|功能|本事)|^(你|小芽)(会|能)(什么|些什么|啥)$/u

export const CAPABILITY_REPLY =
  '我能陪你打卡、看看今天还剩哪些事、查勋章和能换的奖励，还能帮你计时、陪你背古诗，也能念诗、讲小故事。你想先做哪一样？'

/** 「你能做什么」：固定话术，别让模型每次说得不一样 */
export function isCapabilityAsk(text: string): boolean {
  const clean = stripFiller(compact(text))
  return clean.length > 0 && clean.length <= 12 && CAPABILITY_PATTERN.test(clean)
}

/* ---------------------------------------------------------------- 念诗 */

function looksLikeReadAloud(clean: string): boolean {
  // 「我背静夜思」「我给你背一首」「老师让我读首诗」都是孩子要背；但「给我念一首」是让小芽念
  if (/(?<![给帮让叫])我(要|来|想|先|自己)?(背|读|念)/u.test(clean)) return false
  if (/我给你(背|念|读)/u.test(clean)) return false
  if (/(让|叫)我(来)?(背|读|念)/u.test(clean)) return false
  if (/(你|小芽).*(念|读|背)/u.test(clean)) return true
  if (/(念|读)(一首|首|个|几首)/u.test(clean)) return true
  if (/(给|帮)我(念|读|背)/u.test(clean)) return true
  if (/(念|读|背)(给我听|来听|听听)/u.test(clean)) return true
  return false
}

/** 「你念一首古诗 / 念给我听」：小芽读给孩子听，不是让孩子背 */
export function isReadPoemAsk(text: string): boolean {
  const clean = compact(text)
  if (!clean || clean.length > 24) return false
  if (!/(诗|古诗|唐诗|宋词)/u.test(clean) && !/(念给我听|读给我听|念首|念一首)/u.test(clean)) return false
  return looksLikeReadAloud(clean)
}

/** 点了诗名就念那首；没点名就每天换一首，别每次都念《静夜思》 */
export function pickPoemForReading(text: string, now: Date): MobilePoem {
  const clean = compact(text).replace(/[《》〈〉]/gu, '')
  const named = MOBILE_POEMS.find((poem) => clean.includes(poem.title))
  if (named) return named
  const index = (now.getMonth() * 31 + now.getDate()) % MOBILE_POEMS.length
  return MOBILE_POEMS[index] ?? MOBILE_POEMS[0]!
}

/** 播报用：标题 + 诗句；太长就念到上限为止，别让终端念上一分钟 */
export function poemReadingReply(poem: MobilePoem, maxChars = 90): string {
  const all = poem.lines.join('')
  let body = ''
  for (const line of poem.lines) {
    if (body.length + line.length > maxChars) break
    body += line
  }
  const clipped = body.length < all.length ? `${body}……` : body
  return `好，我给你念《${poem.title}》：${clipped || all}`
}
