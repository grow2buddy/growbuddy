/**
 * 出练习题这类问题的统一判定与修补。
 *
 * 踩过的坑：模型听到「出一道练习题」会回「好嘞，来一道五年级的应用题，慢慢想～」——
 * 话说得挺暖，但题目一个字都没有，孩子等半天什么都没有。
 * 所以这里给出两个判定：是不是在要题、这条回复是不是真的给了题，
 * 没给就补问一次（桌面端对话与孩子端小芽共用同一套）。
 */

const PRACTICE_ASK = /(练习题|出一(道|个)题|出个题|出题|来道题|给我出|练习一下)/

/** 补答时追加给模型的要求 */
export const PRACTICE_REPAIR =
  '上一次只说了要出题，但回复里没有题目，等于没回答。这次必须把完整题干、问题写进回复（一行题干、一行提问），并另起一行写「答案：…」。'

/** 孩子/家长是不是在要一道练习题 */
export function wantsPractice(question: string): boolean {
  return PRACTICE_ASK.test((question ?? '').replace(/\s+/g, ''))
}

/** 回复里既有问句又有答案，才算真的给了一道题 */
export function hasQuestionBody(raw: string): boolean {
  return /答案[:：]/.test(raw ?? '') && /[？?]/.test(raw ?? '')
}
