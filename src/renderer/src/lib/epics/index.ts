import type { EpicPack } from '@shared/epic'
import { poetryPack } from './packs/poetry'
import { pythonPack } from './packs/python'
import { starPack } from './packs/star'
import { hardwarePack } from './packs/hardware'
import { moonPack } from './packs/moon'
import { typingPack } from './packs/typing'

/** 内置史诗内容包：新增史诗只需在这里登记 */
export const EPIC_PACKS: EpicPack[] = [
  poetryPack,
  starPack,
  pythonPack,
  hardwarePack,
  moonPack,
  typingPack
]

export function getEpicPack(id: string): EpicPack | undefined {
  return EPIC_PACKS.find((pack) => pack.id === id)
}
