import { DEFAULT_TERMS } from './terms'
import type { ResolvedTheme, ThemeAvailability, ThemePack } from './types'
import { isVersionAtLeast, validateThemePack } from './validate'

const DEFAULT_DROP_RATE = { rare: 0.3, pity: 8 }

/** 一次主题包被丢弃的原因，用于告警与落盘 */
export interface ThemeIssue {
  /** 主题包 id；连 id 都读不出来时给 unknown */
  packId: string
  /** 具体哪几条校验没过 / 哪个版本要求没满足 */
  errors: string[]
  appVersion: string
}

type ThemeIssueReporter = (issue: ThemeIssue) => void

let reporter: ThemeIssueReporter | null = null
/** 同一条问题只报一次：getTheme 会被反复调用，不去重会把日志刷爆 */
const reported = new Set<string>()

/**
 * 注册"主题包被丢弃"的接收方（渲染层用它把告警写进应用日志）。
 * 不注册时只走 console.warn，行为与纯函数调用一致。
 */
export function setThemeIssueReporter(next: ThemeIssueReporter | null): void {
  reporter = next
}

/** 仅测试用：重置去重表 */
export function resetThemeIssueReports(): void {
  reported.clear()
}

/** 校验失败时 id 本身可能也是坏的，尽量读一个能认的出来 */
function readPackId(pack: unknown): string {
  if (pack && typeof pack === 'object' && 'id' in pack) {
    const id = (pack as { id?: unknown }).id
    if (typeof id === 'string' && id.trim()) return id.trim().slice(0, 32)
  }
  return 'unknown'
}

/**
 * 主题包校验失败时必须留下痕迹。
 *
 * 之前的实现是直接 return null，调用方安静地回落到默认主题——
 * 界面上只是"换了个皮肤"，看不出主题包写错了，排查成本极高。
 */
function reportThemeIssue(issue: ThemeIssue): void {
  const key = `${issue.packId}|${issue.errors.join('|')}`
  if (reported.has(key)) return
  reported.add(key)

  const text = `[theme] 主题包 ${issue.packId} 被丢弃，已回落默认主题：${issue.errors.join('；')}（应用版本 ${issue.appVersion}）`
  try {
    console.warn(text)
  } catch {
    // 极少数环境没有 console，忽略
  }
  try {
    reporter?.(issue)
  } catch {
    // 上报方自己出错不能影响主题解析
  }
}

/** 基准主题：不覆盖任何变量，完全沿用 :root 的暖色设定 */
export const BASE_THEME: ThemePack = {
  id: 'default',
  name: '默认',
  version: '1.0.0',
  builtin: true,
  availability: 'free',
  assets: {
    cover: 'themes/default/cover.svg'
  },
  vars: {}
}

/**
 * 把主题包解析成可直接消费的结构。
 * 任何异常（结构不合法、版本过低、资源缺失）都返回 null，由调用方回落到基准主题。
 */
export function resolveTheme(pack: unknown, appVersion = '0.0.0'): ResolvedTheme | null {
  const result = validateThemePack(pack)
  if (!result.ok || !result.pack) {
    reportThemeIssue({
      packId: readPackId(pack),
      errors: result.errors,
      appVersion
    })
    return null
  }
  const valid = result.pack
  if (valid.minAppVersion && !isVersionAtLeast(appVersion, valid.minAppVersion)) {
    reportThemeIssue({
      packId: valid.id,
      errors: [`要求应用版本 ≥ ${valid.minAppVersion}，当前 ${appVersion}`],
      appVersion
    })
    return null
  }

  const availability: ThemeAvailability = valid.availability === 'free' ? 'free' : 'collectible'

  return {
    id: valid.id,
    name: valid.name,
    version: valid.version,
    builtin: Boolean(valid.builtin),
    availability,
    desc: valid.desc,
    vars: { ...valid.vars },
    terms: { ...(valid.terms ?? {}) },
    assets: {
      cover: valid.assets?.cover,
      tiles: valid.assets?.tiles ? [...valid.assets.tiles] : undefined
    },
    chapters: valid.chapters ? valid.chapters.map((c) => ({ ...c })) : [],
    dropRate: valid.dropRate
      ? { rare: valid.dropRate.rare, pity: valid.dropRate.pity }
      : { ...DEFAULT_DROP_RATE },
    ui: { ...(valid.ui ?? {}) }
  }
}

/** 解析失败时的兜底 */
export function resolveThemeOrDefault(pack: unknown, appVersion = '0.0.0'): ResolvedTheme {
  return resolveTheme(pack, appVersion) ?? resolveTheme(BASE_THEME, appVersion)!
}

/** 生成要写进 documentElement 的 CSS 变量键值对（键带 -- 前缀） */
export function cssVarEntries(resolved: ResolvedTheme): [string, string][] {
  return Object.entries(resolved.vars).map(([key, value]) => [`--${key}`, value])
}

/** 供测试与调试：某个 key 最终取到的词 */
export function termOf(resolved: ResolvedTheme, key: keyof typeof DEFAULT_TERMS): string {
  const value = resolved.terms[key]
  return value && value.trim() ? value.trim() : DEFAULT_TERMS[key]
}