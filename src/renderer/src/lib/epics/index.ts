import type { EpicPack } from '@shared/epic'
import { poetryPack } from './packs/poetry'
import { pythonPack } from './packs/python'

/** 内置史诗内容包：新增史诗只需在这里登记 */
export const EPIC_PACKS: EpicPack[] = [poetryPack, pythonPack]

export function getEpicPack(id: string): EpicPack | undefined {
  return EPIC_PACKS.find((pack) => pack.id === id)
}
