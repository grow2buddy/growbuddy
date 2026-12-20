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

/** 一格封面：格号形如「卷一·A」→ moon/moments/1a.webp；无对应封面时回退 1a */
export function moonMomentArt(code?: string): string {
  return `${BASE}/moon/moments/${momentCoverId(code)}.webp`
}

/** 开始页那张长卷：四座城连成一片，小年坐在右下角看地图 */
export function moonHeroArt(): string {
  return `${BASE}/moon/hero.webp`
}

/** 格号 → 封面文件名（1a…12b） */
export function momentCoverId(code?: string): string {
  const matched = /^卷[一二三四五六七八九十]+·([AB])$/.exec(code ?? '')
  if (!matched) return '1a'
  const volume = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'].indexOf(
    (code ?? '').replace(/^卷/, '').split('·')[0]
  )
  if (volume < 0) return '1a'
  return `${volume + 1}${matched[1].toLowerCase()}`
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
