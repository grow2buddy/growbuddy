import { BLOCK_WORLD_THEME } from './packs/block-world'
import { PET_GARDEN_THEME } from './packs/pet-garden'
import { BASE_THEME, resolveTheme } from './resolve'
import type { ResolvedTheme, ThemePack } from './types'

/** 随包发布的内置主题；后续第三方主题从 userData/themes 载入后合并进这里 */
export const BUILTIN_PACKS: ThemePack[] = [BASE_THEME, BLOCK_WORLD_THEME, PET_GARDEN_THEME]

export const DEFAULT_THEME_ID = 'default'

export function listThemes(appVersion: string): ResolvedTheme[] {
  return BUILTIN_PACKS.map((pack) => resolveTheme(pack, appVersion)).filter(
    (item): item is ResolvedTheme => Boolean(item)
  )
}

export function getTheme(appVersion: string, id: string | undefined): ResolvedTheme {
  const found = listThemes(appVersion).find((item) => item.id === id)
  return found ?? listThemes(appVersion)[0]
}