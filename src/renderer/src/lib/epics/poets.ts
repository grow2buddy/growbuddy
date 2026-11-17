import type { ChildStage, EpicPack } from '@shared/epic'
import { stagesForBand } from './progress'

export interface Poet {
  id: string
  name: string
  dynasty: string
  emoji: string
  blurb: string
  /** 重点套牌：集齐后单独标记 */
  featured?: boolean
}

/** 内容包里出现过的诗人；「古诗集句」「你」这类不算诗人 */
export const POETS: Poet[] = [
  { id: 'libai', name: '李白', dynasty: '唐', emoji: '🌙', blurb: '诗仙，爱月亮也爱远方', featured: true },
  { id: 'dufu', name: '杜甫', dynasty: '唐', emoji: '⛰️', blurb: '诗圣，写山河也写人间', featured: true },
  { id: 'sushi', name: '苏轼', dynasty: '宋', emoji: '🪷', blurb: '把月亮写成思念的词人', featured: true },
  { id: 'luobinwang', name: '骆宾王', dynasty: '唐', emoji: '🦢', blurb: '七岁写下《咏鹅》' },
  { id: 'dumu', name: '杜牧', dynasty: '唐', emoji: '🍁', blurb: '秋山枫叶里停车' },
  { id: 'wangwei', name: '王维', dynasty: '唐', emoji: '🌿', blurb: '诗中有画，画中有诗' },
  { id: 'wangchangling', name: '王昌龄', dynasty: '唐', emoji: '🏯', blurb: '边关冷月照长安' },
  { id: 'liqingzhao', name: '李清照', dynasty: '宋', emoji: '🌸', blurb: '藕花深处争渡' },
  { id: 'menghaoran', name: '孟浩然', dynasty: '唐', emoji: '🌅', blurb: '春眠不觉晓的田园诗人' },
  { id: 'wangzhihuan', name: '王之涣', dynasty: '唐', emoji: '🏯', blurb: '登楼远望，黄河入海' },
  { id: 'liuzongyuan', name: '柳宗元', dynasty: '唐', emoji: '❄️', blurb: '独钓寒江雪' },
  { id: 'gaoding', name: '高鼎', dynasty: '清', emoji: '🪁', blurb: '把春天写进村居' },
  { id: 'zhangji', name: '张继', dynasty: '唐', emoji: '🛶', blurb: '夜半钟声到客船' },
  { id: 'baijuyi', name: '白居易', dynasty: '唐', emoji: '🌿', blurb: '江南春色与人间烟火' },
  { id: 'mengjiao', name: '孟郊', dynasty: '唐', emoji: '🧵', blurb: '写尽游子与母亲的牵挂' },
  { id: 'zhengxie', name: '郑燮', dynasty: '清', emoji: '🎋', blurb: '咬定青山不放松' }
]

export interface PoetCardState {
  poet: Poet
  /** 当前学段内属于这位诗人的关卡 */
  stageIds: string[]
  total: number
  done: number
  unlocked: boolean
  /** 当前学段内的诗全部通关，套牌集齐 */
  complete: boolean
}

/** 诗人卡：每通关一首诗点亮一张卡，同一诗人的卡全部点亮即集齐套牌 */
export function poetCards(
  pack: EpicPack,
  band: ChildStage,
  completed: Set<string>
): PoetCardState[] {
  return POETS.map((poet) => {
    const stageIds = stagesForBand(pack, band)
      .filter((stage) => stage.game.data.poem?.author === poet.name)
      .map((stage) => stage.id)
    if (stageIds.length === 0) return null
    const done = stageIds.filter((id) => completed.has(id)).length
    return {
      poet,
      stageIds,
      total: stageIds.length,
      done,
      unlocked: done > 0,
      complete: done === stageIds.length
    }
  }).filter((card): card is PoetCardState => card !== null)
}
