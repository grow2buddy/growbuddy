import { BLOCK_WORLD_THEME } from './packs/block-world'
import { PET_GARDEN_THEME } from './packs/pet-garden'
import { BASE_THEME, resolveTheme } from './resolve'
import type { ResolvedTheme, ThemeAvailability, ThemePack } from './types'

/** 随包发布的内置主题；后续第三方主题从 userData/themes 载入后合并进这里 */
export const BUILTIN_PACKS: ThemePack[] = [BASE_THEME, BLOCK_WORLD_THEME, PET_GARDEN_THEME]

/**
 * 默认装备主题：基准主题（id `default`），不覆盖任何变量，直接沿用 :root 的暖色设定。
 *
 * 小芽伙伴主题（buddy-sprout）已移除：AI 伙伴页与手机端的视觉写死在各自的样式表里，
 * 不再依赖主题包；主题只用于「方块大陆 / 萌宠花园」两套可收集世界。
 */
export const DEFAULT_THEME_ID = 'default'

/** 按主题 id 查可用性；查不到的按收集主题保守处理 */
export function themeAvailabilityOf(themeId: string): ThemeAvailability {
  const pack = BUILTIN_PACKS.find((item) => item.id === themeId)
  return pack?.availability === 'free' ? 'free' : 'collectible'
}

export function listThemes(appVersion: string): ResolvedTheme[] {
  return BUILTIN_PACKS.map((pack) => resolveTheme(pack, appVersion)).filter(
    (item): item is ResolvedTheme => Boolean(item)
  )
}

export function getTheme(appVersion: string, id: string | undefined): ResolvedTheme {
  const themes = listThemes(appVersion)
  return (
    themes.find((item) => item.id === id) ??
    themes.find((item) => item.id === DEFAULT_THEME_ID) ??
    themes[0]
  )
}