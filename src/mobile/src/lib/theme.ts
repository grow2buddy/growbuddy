/**
 * 手机端主题：只影响本机外观，不写入同步数据。
 *
 * 主题通过 <html data-theme="..."> 交给 themes.css 接管，
 * 这里只负责可选列表、持久化和少量运行时的浏览器外观同步。
 */

export type MobileThemeId = 'default' | 'block-world' | 'ink' | 'space'

export interface MobileThemeOption {
  id: MobileThemeId
  name: string
  tagline: string
  /** 相对 index.html 的封面，放在 public/themes 下 */
  cover: string
  scheme: 'light' | 'dark' | 'auto'
}

export const MOBILE_THEME_STORAGE_KEY = 'growbuddy-mobile:theme'

/** 新安装或没选过主题时使用「国风绘本」 */
export const DEFAULT_MOBILE_THEME: MobileThemeId = 'ink'

export const MOBILE_THEMES: MobileThemeOption[] = [
  {
    id: 'default',
    name: '小花园',
    tagline: '原版暖阳',
    cover: './themes/default.webp',
    scheme: 'auto'
  },
  {
    id: 'block-world',
    name: '方块大陆',
    tagline: '像素沙盒',
    cover: './themes/block-world.webp',
    scheme: 'light'
  },
  {
    id: 'ink',
    name: '国风绘本',
    tagline: '水墨宣纸',
    cover: './themes/ink.webp',
    scheme: 'light'
  },
  {
    id: 'space',
    name: '太空探险',
    tagline: '星舰 HUD',
    cover: './themes/space.webp',
    scheme: 'dark'
  }
]

const THEME_IDS = new Set<string>(MOBILE_THEMES.map((item) => item.id))

export interface ThemeStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

function defaultStorage(): ThemeStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

export function isMobileThemeId(value: unknown): value is MobileThemeId {
  return typeof value === 'string' && THEME_IDS.has(value)
}

export function normalizeMobileTheme(value: unknown): MobileThemeId {
  return isMobileThemeId(value) ? value : DEFAULT_MOBILE_THEME
}

export function mobileThemeOption(id: MobileThemeId): MobileThemeOption {
  return (
    MOBILE_THEMES.find((item) => item.id === id) ??
    MOBILE_THEMES.find((item) => item.id === DEFAULT_MOBILE_THEME) ??
    MOBILE_THEMES[0]
  )
}

export function loadMobileTheme(storage: ThemeStorage | null = defaultStorage()): MobileThemeId {
  try {
    return normalizeMobileTheme(storage?.getItem(MOBILE_THEME_STORAGE_KEY))
  } catch {
    return DEFAULT_MOBILE_THEME
  }
}

export function saveMobileTheme(
  id: MobileThemeId,
  storage: ThemeStorage | null = defaultStorage()
): void {
  try {
    storage?.setItem(MOBILE_THEME_STORAGE_KEY, normalizeMobileTheme(id))
  } catch {
    // 隐私模式或存储已满时，主题只在本次会话生效，不影响使用
  }
}

/** 把主题写到根节点，同时同步 Android 状态栏的 theme-color。 */
export function applyMobileTheme(id: MobileThemeId): void {
  if (typeof document === 'undefined') return
  const next = normalizeMobileTheme(id)
  const option = mobileThemeOption(next)
  const root = document.documentElement
  root.dataset.theme = next

  // 小花园主题要跟随系统深浅色，不能把 color-scheme 钉死成 light
  if (option.scheme === 'auto') root.style.removeProperty('color-scheme')
  else root.style.colorScheme = option.scheme

  const color =
    option.scheme === 'dark'
      ? '#06111f'
      : next === 'block-world'
        ? '#dfeacf'
        : next === 'ink'
          ? '#f1eadb'
          : '#fdf8f1'

  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
    if (next === 'default') {
      // index.html 里分别声明了浅色与深色的 theme-color，回到小花园时按 media 还原
      const media = meta.getAttribute('media') ?? ''
      meta.setAttribute('content', media.includes('dark') ? '#191512' : '#fdf8f1')
    } else {
      meta.setAttribute('content', color)
    }
  }
}
