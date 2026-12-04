import { POETRY_ASSETS, type PoetryAssetEntry } from './poetryAssets.generated'

export type { PoetryAssetEntry }

const EMPTY: PoetryAssetEntry = {}

/** 诗词关卡资产：图标 + 逐句场景图 + 全文/逐句朗读音频；未收录的关卡返回空对象（UI 回退 emoji / TTS） */
export function poemAsset(stageId: string): PoetryAssetEntry {
  return POETRY_ASSETS[stageId] ?? EMPTY
}

/** 某一句诗的场景图；句下标越界或未收录时返回 undefined */
export function poemSceneImage(stageId: string, lineIndex: number): string | undefined {
  return POETRY_ASSETS[stageId]?.scenes?.[lineIndex] ?? undefined
}

/** 吉祥物与音效路径（复制自「故事猫」，缺文件时由调用方回退） */
export const POETRY_MASCOT = {
  peek: '/poetry/cat-peek.png',
  study: '/poetry/cat-study.webp'
} as const

export const POETRY_SOUNDS = {
  place: '/poetry/sounds/correct.wav',
  retry: '/poetry/sounds/wrong.wav',
  win: '/poetry/sounds/win.wav'
} as const
