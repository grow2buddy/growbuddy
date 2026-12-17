import type { AppData } from '../../shared/types'

/**
 * 识别热词：打卡项目名、奖励名、孩子名，加几个终端上最常用的词。
 *
 * 真机记录里「勋章」被听成「肾脏」「胜脏」，「打卡」被听成「算账」，
 * 项目名也常听岔——这些词提前交给腾讯云，能少错几次。
 * 只做去重与截断，格式清洗（空格、逗号、权重）在服务端 buildHotwordList 里。
 */

const FIXED_WORDS = ['小芽', '打卡', '勋章', '兑换', '倒计时', '古诗', '背诗']
/** 腾讯云热词上限 128，这里留一半余量：说太多反而拉低字准率 */
const MAX_WORDS = 60

export function asrHotwords(data: AppData | null): string[] {
  const words = new Set<string>(FIXED_WORDS)
  if (data) {
    for (const child of data.children ?? []) if (child.name?.trim()) words.add(child.name.trim())
    for (const activity of data.activities ?? []) if (activity.name?.trim()) words.add(activity.name.trim())
    for (const reward of data.rewards ?? []) if (reward.name?.trim()) words.add(reward.name.trim())
  }
  return [...words].slice(0, MAX_WORDS)
}
