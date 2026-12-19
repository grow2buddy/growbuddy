/** 《同一轮月亮下》静态插画取址：人物半身立绘与小年二十四形态。 */

const BASE = (import.meta.env.BASE_URL || './').replace(/\/+$/, '')

/** 人物立绘：id 形如 P-001；孙中山用一张不画面孔的书房场景卡（同穆罕默德口径） */
export function moonPersonArt(id: string): string {
  return `${BASE}/moon/people/${id}.webp`
}

/** 小年形态：id 形如 X-01 */
export function moonXiaonianArt(id: string): string {
  return `${BASE}/moon/xiaonian/${id}.webp`
}

/** 一格对应的小年形态：moon_1a → X-01，moon_12b → X-24 */
export function xiaonianOfStage(stageId?: string): string {
  const matched = /^moon_(\d+)([ab])$/.exec(stageId ?? '')
  if (!matched) return 'X-01'
  const index = (Number(matched[1]) - 1) * 2 + (matched[2] === 'a' ? 1 : 2)
  return xiaonianOfIndex(index)
}

/** 第 n 个形态（1–24，越界自动夹住） */
export function xiaonianOfIndex(n: number): string {
  const safe = Math.min(24, Math.max(1, Math.round(n) || 1))
  return `X-${String(safe).padStart(2, '0')}`
}
