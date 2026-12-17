import type { AppData } from '../../shared/types'
import { MOBILE_POEMS, type MobilePoem } from '../../mobile/src/lib/poemCatalog'

/**
 * 语音入口的「本地直答」。
 *
 * 时间 / 退出 / 数据查询 / 能力介绍这几类纯规则已经提升到
 * shared/ai/voice/local，硬件终端与孩子端小芽共用一份；
 * 这里只保留依赖诗库的「念一首诗」，因为诗库在 mobile 侧，不适合放进 shared。
 */

export {
  CAPABILITY_REPLY,
  answerTime,
  isCapabilityAsk,
  isExitCommand,
  matchQuickQuery,
  matchTimeAsk,
  namedChildId
} from '../../shared/ai/voice/local'
export type { QuickQueryKind, TimeAsk } from '../../shared/ai/voice/local'

/* ---------------------------------------------------------------- 念诗 */

/** 去掉标点与空白后再比对：「退出。」「几点？」都能命中 */
function compact(text: string): string {
  return (text ?? '').replace(/[\s，。！？、,.!?~～…·"'“”‘’]/gu, '')
}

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
