import { createContext, useContext, useLayoutEffect, useMemo, type ReactNode } from 'react'
import {
  cssVarEntries,
  getTheme,
  setThemeIssueReporter,
  termLabel,
  type ResolvedTheme,
  type TermKey
} from '@shared/theme'
import { APP_VERSION } from '@shared/version'
import { themeAssetUrl } from '../lib/epics/poetryAssets'

/**
 * 主题包被丢弃时，除了 resolve 层的 console.warn，还要落进应用日志文件。
 * 没有这一步，出问题的表现只是"皮肤变回默认"，日志里一片干净，根本查不到。
 */
if (typeof window !== 'undefined') {
  setThemeIssueReporter((issue) => {
    window.babyAPI?.logEvent?.(
      'warn',
      `主题包 ${issue.packId} 校验未通过，已回落默认主题：${issue.errors.join('；')}`
    )
  })
}

interface ThemeContextValue {
  theme: ResolvedTheme
  /** 是否处于主题生效状态（家长端会强制关掉） */
  active: boolean
  /** 术语取词：孩子端读主题词，家长端应传 plain 或直接不用 */
  t: (key: TermKey) => string
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const BASE_ID = 'default'

interface Props {
  /** 当前生效主题 id（试穿优先由调用方算好） */
  themeId: string
  /** 关掉主题时一律回落到默认主题，家长端用 */
  enabled?: boolean
  /** 术语模式：直白模式下即使换了主题也显示默认词 */
  termMode?: 'theme' | 'plain'
  children: ReactNode
}

/**
 * 主题运行时：把主题包的 CSS 变量写到 documentElement。
 *
 * 注意：
 * - 用 useLayoutEffect，避免首帧闪旧主题。
 * - 切回默认主题时必须把之前写过的变量逐个移除，否则会残留。
 * - 变量沿用 app 原有命名（--bg / --ink / --coral ...），不建平行层。
 */
export function ThemeProvider({ themeId, enabled = true, termMode = 'theme', children }: Props) {
  const resolved = useMemo(
    () => getTheme(APP_VERSION, enabled ? themeId : BASE_ID),
    [themeId, enabled]
  )

  useLayoutEffect(() => {
    const root = document.documentElement
    const entries = cssVarEntries(resolved)
    const applied = entries.map(([key]) => key)
    for (const [key, value] of entries) root.style.setProperty(key, value)
    // 主题贴图走自定义协议，CSS 里无法写协议地址，这里在运行时注入纹理变量。
    // 注意：纹理是方块大陆专属的像素沙地素材，不能对所有非默认主题注入，
    // 否则绘本等其他主题会带上无关的沙底变量。新主题若需要贴图，应在此按 id 注入
    // （后续可下沉为 ThemePack 声明的 tex 资源表）。
    const texVars: Record<string, string> =
      resolved.id === 'block-world'
        ? {
            '--theme-tex-sand': themeAssetUrl('themes/block-world/tex/sand.png'),
            '--theme-tex-soft': themeAssetUrl('themes/block-world/tex/sand_soft.png'),
            '--theme-tex-slot': themeAssetUrl('themes/block-world/tex/slot.png')
          }
        : {}
    root.dataset.theme = resolved.id
    return () => {
      for (const key of applied) root.style.removeProperty(key)
      for (const key of Object.keys(texVars)) root.style.removeProperty(key)
      root.dataset.theme = BASE_ID
    }
  }, [resolved])

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme: resolved,
      active: resolved.id !== BASE_ID,
      t: (key: TermKey) => termLabel(key, resolved.terms, termMode)
    }),
    [resolved, termMode]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) {
    // 允许组件在没有 Provider 的场景（单测、独立预览）下工作
    const fallback = getTheme(APP_VERSION, BASE_ID)
    return {
      theme: fallback,
      active: false,
      t: (key: TermKey) => termLabel(key, fallback.terms, 'plain')
    }
  }
  return value
}