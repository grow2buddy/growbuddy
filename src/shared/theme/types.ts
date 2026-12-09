/**
 * 主题系统类型定义
 *
 * 约定：
 * 1. 主题 = 一组 CSS 变量覆盖 + 一张术语词表 + 一批资源路径。
 * 2. 引擎侧组件只读变量与术语，不读主题 id，不做主题特判。
 * 3. 变量名沿用 app 既有的 :root 变量（--bg / --ink / --coral ...），
 *    不另建 --gb-* 平行层，避免重写 39 个样式文件。
 */

/** 术语 key：引擎唯一口径，发布后只增不改 */
export const TERM_KEYS = [
  'checkin',
  'coin',
  'streak',
  'reward',
  'redeem',
  'medal',
  'quest',
  'level',
  'shop',
  'fragment',
  'energy',
  'pet',
  'profile',
  'report',
  'homework',
  'pocketMoney',
  'rank',
  'theme'
] as const

export type TermKey = (typeof TERM_KEYS)[number]

export type TermTable = Record<TermKey, string>

export interface ThemeChapter {
  id: string
  name: string
  days: number
  intro: string
}

export interface ThemeAssets {
  /** 集齐后的完整封面 */
  cover?: string
  /** 9 张碎片图，顺序即 index 0-8 */
  tiles?: string[]
}

export interface ThemeDropRate {
  /** 稀有期单次命中率 */
  rare: number
  /** 连续未命中多少次后必出 */
  pity: number
}

export interface ThemePack {
  id: string
  name: string
  version: string
  author?: string
  desc?: string
  /** 低于该版本不展示该主题 */
  minAppVersion?: string
  /** 内置主题随包发布，不走下载 */
  builtin?: boolean
  /** CSS 变量覆盖：键不带 -- 前缀 */
  vars: Record<string, string>
  terms?: Partial<TermTable>
  assets?: ThemeAssets
  chapters?: ThemeChapter[]
  dropRate?: ThemeDropRate
  ui?: Record<string, string>
}

export interface ResolvedTheme {
  id: string
  name: string
  version: string
  builtin: boolean
  vars: Record<string, string>
  terms: Partial<TermTable>
  assets: ThemeAssets
  chapters: ThemeChapter[]
  dropRate: ThemeDropRate
  ui: Record<string, string>
}

export interface ThemeValidationResult {
  ok: boolean
  errors: string[]
  pack?: ThemePack
}