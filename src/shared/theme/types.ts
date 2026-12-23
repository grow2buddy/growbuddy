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

export interface ThemeChapterReward {
  /** 领取时发放的勋章数；花园主题会显示为小红花 */
  medals?: number
  /** 纪念册标题；缺省由领取逻辑生成 */
  memoryTitle?: string
  /** 纪念册正文；缺省使用章节 intro */
  memoryText?: string
}

export interface ThemeChapter {
  id: string
  name: string
  days: number
  intro: string
  /** 奖励配置版本；修改已上线奖励内容时递增，仅影响之后的新领取 */
  rewardVersion?: string
  reward?: ThemeChapterReward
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

/**
 * 主题获取方式：
 * - `free`：免费默认可装备，不依赖碎片 / 抽卡 / owned 占位；
 * - `collectible`：需收集解锁，沿用碎片集齐判定。
 * 未声明的旧包按 `collectible` 处理（安全默认）。
 */
export type ThemeAvailability = 'free' | 'collectible'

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
  /** 获取方式；缺省按 collectible 解析 */
  availability?: ThemeAvailability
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
  availability: ThemeAvailability
  /** 主题简介，用于主题商店/碎片页说明 */
  desc?: string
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