/**
 * 键盘与手指的对照表：孩子端所有「该用哪根手指」的提示都从这里取。
 *
 * 为什么要单独一个文件：键位图要按手指上色、指法手要写「左手 · 食指」、
 * 收星页要告诉孩子「今天最容易错的是 s，左手无名指」——三处说的是同一套事实，
 * 各写一份迟早会错开。
 *
 * 手指代号：l/r = 左手 / 右手，1 食指 2 中指 3 无名指 4 小指，0 = 大拇指。
 */

/** 每个字符归哪根手指 */
export const FINGER_MAP: Record<string, string> = {
  '1': 'l4', '2': 'l3', '3': 'l2', '4': 'l1', '5': 'l1',
  '6': 'r1', '7': 'r1', '8': 'r2', '9': 'r3', '0': 'r4',
  q: 'l4', w: 'l3', e: 'l2', r: 'l1', t: 'l1',
  y: 'r1', u: 'r1', i: 'r2', o: 'r3', p: 'r4',
  a: 'l4', s: 'l3', d: 'l2', f: 'l1', g: 'l1',
  h: 'r1', j: 'r1', k: 'r2', l: 'r3', ';': 'r4',
  z: 'l4', x: 'l3', c: 'l2', v: 'l1', b: 'l1',
  n: 'r1', m: 'r1', ',': 'r2', '.': 'r3', '/': 'r4',
  '?': 'r4', '!': 'l4', '-': 'r4', "'": 'r4',
  ' ': 'thumb'
}

/** 手指的中文名 */
export const FINGER_NAME: Record<string, string> = {
  l4: '小指',
  l3: '无名指',
  l2: '中指',
  l1: '食指',
  r1: '食指',
  r2: '中指',
  r3: '无名指',
  r4: '小指',
  thumb: '大拇指'
}

/** 这根手指平时停的基准键 */
export const FINGER_HOME: Record<string, string> = {
  l4: 'a',
  l3: 's',
  l2: 'd',
  l1: 'f',
  r1: 'j',
  r2: 'k',
  r3: 'l',
  r4: ';'
}

/**
 * 颜色分组：左右同名指用同一个颜色，孩子记四种就够。
 * index 食指 / middle 中指 / ring 无名指 / pinky 小指 / thumb 大拇指
 */
export type FingerTone = 'index' | 'middle' | 'ring' | 'pinky' | 'thumb'

export const FINGER_TONE: Record<string, FingerTone> = {
  l1: 'index',
  l2: 'middle',
  l3: 'ring',
  l4: 'pinky',
  r1: 'index',
  r2: 'middle',
  r3: 'ring',
  r4: 'pinky',
  thumb: 'thumb'
}

/** 字符 → 手指代号，查不到返回空串 */
export function fingerOfChar(char: string): string {
  if (!char) return ''
  return FINGER_MAP[char.toLowerCase()] ?? FINGER_MAP[char] ?? ''
}

/** 手指代号 → 「左手 · 食指」这种给孩子看的说法 */
export function fingerLabel(finger: string): string {
  if (!finger) return ''
  if (finger === 'thumb') return '两只手的大拇指'
  const side = finger.startsWith('l') ? '左手' : '右手'
  return `${side} · ${FINGER_NAME[finger] ?? ''}`
}

/**
 * 键位图的三排字符。
 * 中排中间的 g h 容易被漏掉——它们由两只食指伸手去够，同样属于基准排家庭，
 * 漏掉的话孩子看到的是缺两个洞的键盘，也看不到自己食指要够到哪。
 */
export const KEY_ROWS = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./']

/** 手指代号 → 颜色分组，用于键位图着色 */
export function toneOfFinger(finger: string): FingerTone | '' {
  return FINGER_TONE[finger] ?? ''
}
