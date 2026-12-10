import { POETRY_ASSETS, type PoetryAssetEntry } from './poetryAssets.generated'

export type { PoetryAssetEntry }

const EMPTY: PoetryAssetEntry = {}

/**
 * 桌面端通过 app-poetry 协议读取按需下载到用户目录的诗词素材；
 * Web / Android 端仍走静态资源。去掉开头的 /poetry/ 前缀后按相对路径取文件。
 */
function poetryUrl(assetPath: string): string {
  const relative = assetPath.replace(/^\/+/, '').replace(/^poetry\//, '')
  const api = typeof window !== 'undefined' ? window.babyAPI : undefined
  if (api) return `app-poetry://assets/${relative}`
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  return `${base}/poetry/${relative}`
}

/** 主题封面 / 碎片贴图：桌面端走 app-themes 协议，避免 file:// 相对路径失效。 */
export function themeAssetUrl(assetPath: string): string {
  const relative = assetPath.replace(/^\/+/, '')
  const api = typeof window !== 'undefined' ? window.babyAPI : undefined
  if (api) return `app-themes://assets/${relative}`
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  return `${base}/${relative}`
}

/** 把映射表里的静态路径统一改写成当前端可用的资源地址。 */
function resolveEntry(entry: PoetryAssetEntry): PoetryAssetEntry {
  return {
    icon: entry.icon ? poetryUrl(entry.icon) : undefined,
    scenes: entry.scenes?.map((item) => (item ? poetryUrl(item) : undefined)),
    audio: entry.audio ? poetryUrl(entry.audio) : undefined,
    lineAudio: entry.lineAudio?.map((item) => (item ? poetryUrl(item) : undefined))
  }
}

/** 诗词关卡资产：图标 + 逐句场景图 + 全文/逐句朗读音频；未收录的关卡返回空对象（UI 回退 emoji / TTS） */
export function poemAsset(stageId: string): PoetryAssetEntry {
  return resolveEntry(POETRY_ASSETS[stageId] ?? EMPTY)
}

/** 某一句诗的场景图；句下标越界或未收录时返回 undefined */
export function poemSceneImage(stageId: string, lineIndex: number): string | undefined {
  const raw = POETRY_ASSETS[stageId]?.scenes?.[lineIndex]
  return raw ? poetryUrl(raw) : undefined
}

/** 吉祥物与音效路径（复制自「故事猫」，缺文件时由调用方回退） */
export const POETRY_MASCOT = {
  peek: poetryUrl('/poetry/cat-peek.png'),
  study: poetryUrl('/poetry/cat-study.webp')
} as const

export const POETRY_SOUNDS = {
  place: poetryUrl('/poetry/sounds/correct.wav'),
  retry: poetryUrl('/poetry/sounds/wrong.wav'),
  win: poetryUrl('/poetry/sounds/win.wav')
} as const
