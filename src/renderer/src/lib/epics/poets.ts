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
  { id: 'zhengxie', name: '郑燮', dynasty: '清', emoji: '🎋', blurb: '咬定青山不放松' },
  { id: 'wanganshi', name: '王安石', dynasty: '宋', emoji: '🌸', blurb: '春风又绿江南岸' },
  { id: 'yangwanli', name: '杨万里', dynasty: '宋', emoji: '🪷', blurb: '小荷才露尖尖角' },
  { id: 'liuyuxi', name: '刘禹锡', dynasty: '唐', emoji: '🌊', blurb: '九曲黄河万里沙' },
  { id: 'hezhizhang', name: '贺知章', dynasty: '唐', emoji: '🌿', blurb: '二月春风似剪刀' },
  { id: 'luyou', name: '陆游', dynasty: '宋', emoji: '🏔️', blurb: '铁马冰河入梦来' },
  { id: 'xinqiji', name: '辛弃疾', dynasty: '宋', emoji: '🌾', blurb: '稻花香里说丰年' },
  { id: 'fanchengda', name: '范成大', dynasty: '宋', emoji: '🏡', blurb: '田园四季皆入诗' },
  { id: 'yeshaoweng', name: '叶绍翁', dynasty: '宋', emoji: '🌺', blurb: '一枝红杏出墙来' },
  { id: 'zhuxi', name: '朱熹', dynasty: '宋', emoji: '💧', blurb: '为有源头活水来' },
  { id: 'lishen', name: '李绅', dynasty: '唐', emoji: '🌾', blurb: '粒粒皆辛苦' },
  { id: 'gaoshi', name: '高适', dynasty: '唐', emoji: '❄️', blurb: '天下谁人不识君' },
  { id: 'wanghan', name: '王翰', dynasty: '唐', emoji: '🍷', blurb: '葡萄美酒夜光杯' },
  { id: 'lishangyin', name: '李商隐', dynasty: '唐', emoji: '🌙', blurb: '云母屏风烛影深' },
  { id: 'lihe', name: '李贺', dynasty: '唐', emoji: '🐎', blurb: '大漠沙如雪，燕山月似钩' },
  { id: 'yuqian', name: '于谦', dynasty: '明', emoji: '🪨', blurb: '要留清白在人间' },
  { id: 'hanyu', name: '韩愈', dynasty: '唐', emoji: '🌧️', blurb: '天街小雨润如酥' },
  { id: 'fanzhongyan', name: '范仲淹', dynasty: '宋', emoji: '🛶', blurb: '君看一叶舟，出没风波里' },
  { id: 'gongzizhen', name: '龚自珍', dynasty: '清', emoji: '⚡', blurb: '我劝天公重抖擞' },
  { id: 'nalanxingde', name: '纳兰性德', dynasty: '清', emoji: '❄️', blurb: '风一更，雪一更' },
  { id: 'yuanmei', name: '袁枚', dynasty: '清', emoji: '🐂', blurb: '牧童骑黄牛，歌声振林樾' },
  { id: 'jiadao', name: '贾岛', dynasty: '唐', emoji: '🌲', blurb: '只在此山中，云深不知处' },
  { id: 'weiyingwu', name: '韦应物', dynasty: '唐', emoji: '🚤', blurb: '野渡无人舟自横' },
  { id: 'wangmian', name: '王冕', dynasty: '元', emoji: '🌸', blurb: '只留清气满乾坤' }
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
