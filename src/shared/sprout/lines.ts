/**
 * 小芽的台词库。
 *
 * 原则（与介绍文档一致）：
 * - 句子短，一句话一个意思，不叠感叹号，不用 Markdown；
 * - 不承诺做不到的事（播放动画、放视频）；
 * - 不用「你应该」，用「要不要」「我陪你」。
 *
 * 台词本地挑选、不落库、不上报——和 DailyQuote 一个路子，不给同步添噪音。
 */

export type LineScene =
  | 'greeting.morning'
  | 'greeting.back'
  | 'tap'
  | 'tapMany'
  | 'wake'
  | 'drag'
  | 'celebrate.checkin'
  | 'celebrate.goal'
  | 'celebrate.badge'
  | 'celebrate.petStage'
  | 'celebrate.epic'
  | 'deny.medals'
  | 'deny.window'
  | 'deny.soldOut'
  | 'listen'
  | 'thinking'
  | 'quiet'
  | 'pet'
  | 'works'
  | 'badges'
  | 'rewards'
  | 'remaining'
  | 'study'
  | 'sleep'

export interface LineContext {
  childName?: string
  remaining?: number
  hour?: number
}

const LINES: Record<LineScene, string[]> = {
  'greeting.morning': ['早上好，今天慢慢来。', '早呀，先看看今天要做什么。', '早上好，我在这儿等你。'],
  'greeting.back': ['你回来啦。', '我在呢。', '回来啦，先歇一下也行。'],
  tap: ['我在呢。', '怎么啦？', '我听着呢。', '嗯，我在。'],
  tapMany: ['别挠啦，叶子要掉了。', '好啦好啦，我站不稳了。', '再点我就害羞了。'],
  wake: ['我醒啦。', '嗯？你叫我？', '我没睡着，只是闭了会儿眼。'],
  drag: ['放这儿也挺好。', '这儿看得清楚。', '我挪过去了。'],
  'celebrate.checkin': ['这一下，长高了一点点。', '记上了，做得不错。', '又完成一件，稳。'],
  'celebrate.goal': ['又往前走了一格。', '离终点近了一点。', '这一步算数。'],
  'celebrate.badge': ['去墙上看看新朋友。', '新勋章到手了。', '又多一枚，收好。'],
  'celebrate.petStage': ['它长大啦，是你喂出来的。', '你看，它换样子了。', '它记得你每天来。'],
  'celebrate.epic': ['这一关过了。', '真做出来了，厉害。', '闯关成功，歇会儿吧。'],
  'deny.medals': ['还差一点，我知道哪几项最快。', '勋章还不够，先做两件小的？', '差几枚，要不要看看能补的？'],
  'deny.window': ['现在不是兑换的时段，晚点我提醒你。', '这个时间换不了，等开放了我叫你。'],
  'deny.soldOut': ['这个被换完了，换一个？', '今天没有库存了，明天再来。'],
  listen: ['我在听。', '说吧，我听着。', '嗯，你说。'],
  thinking: ['我想想。', '让我想想啊。', '嗯……我想一下。'],
  quiet: ['我先安静会儿。', '你忙，我不打扰。', '我在这儿，不说话。'],
  pet: ['它今天心情不错。', '要不要给它浇点水？', '它一直在等你来。'],
  works: ['这幅画有意思，要我仔细瞧瞧吗？', '你做的？我想看看。', '这个我可以点评吗？'],
  badges: ['最近能拿到的是这一枚。', '墙上还空着几个位置。', '要不要挑一个近的？'],
  rewards: ['有想换的东西吗？', '先看看还差多少。', '换之前我帮你算算。'],
  remaining: ['还有 {n} 项，先做哪个？', '今天还剩 {n} 项，我陪你。', '剩 {n} 项了，挑一件开始？'],
  study: ['作业写完啦？辛苦了。', '学完了就站起来走两步。', '这一页过了，歇一下眼睛。'],
  sleep: ['我先睡会儿，你叫我。', '晚安，明天见。', '眯一会儿。']
}

/** 只读快照：语音包烘焙、覆盖度检查与运行时配置都从这里取句子 */
export const SPROUT_LINES: Record<LineScene, string[]> = LINES

/** 简单的字符串散列，保证同一个种子挑到同一句 */
function hash(value: string): number {
  let result = 0
  for (let index = 0; index < value.length; index += 1) {
    result = (result * 31 + value.charCodeAt(index)) >>> 0
  }
  return result
}

/**
 * 挑一句台词。
 * seed 一般传「场景 + 当前分钟 + 已说条数」，既能轮换，又不会每次都跳。
 */
export function pickLine(scene: LineScene, ctx: LineContext = {}, seed = 0): string {
  const pool = LINES[scene] ?? LINES.tap
  const index = Math.abs(hash(`${scene}:${seed}`)) % pool.length
  let line = pool[index] ?? pool[0] ?? ''
  if (line.includes('{n}')) {
    const count = Math.max(1, ctx.remaining ?? 1)
    line = line.replace('{n}', String(count))
  }
  if (line.includes('{name}') && ctx.childName) {
    line = line.replace('{name}', ctx.childName)
  }
  return line
}

/** 这个场景今天还能不能说：句子里必须还有内容 */
export function hasLine(scene: LineScene): boolean {
  return (LINES[scene]?.length ?? 0) > 0
}

/** 早/晚决定第一句问候 */
export function greetingScene(now: number): 'greeting.morning' | 'greeting.back' {
  const hour = new Date(now).getHours()
  return hour >= 6 && hour < 10 ? 'greeting.morning' : 'greeting.back'
}

/** 「还有 N 项」这句话有没有必要说：0 项就不说 */
export function remainingLine(remaining: number | undefined): string | null {
  if (typeof remaining !== 'number' || remaining <= 0) return null
  return pickLine('remaining', { remaining }, remaining)
}
