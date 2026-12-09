import type { FragmentDef } from './types'

/**
 * 方块大陆的 9 张碎片。
 * 顺序即 3×3 拼图位置：index 0 左上，8 右下，中间 4 是工作台。
 * 前 6 张属于保障期池，后 3 张属于稀有期池。
 */
export const BLOCK_WORLD_FRAGMENTS: FragmentDef[] = [
  {
    id: 'block-world.00',
    themeId: 'block-world',
    index: 0,
    name: '草方块',
    desc: '一切开始的地方。每天清晨，它都在等你第一脚踩上去。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '每日打卡'
  },
  {
    id: 'block-world.01',
    themeId: 'block-world',
    index: 1,
    name: '原木',
    desc: '砍倒第一棵树。把散落的东西收拢起来，是最基础的生存技能。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '整理收纳'
  },
  {
    id: 'block-world.02',
    themeId: 'block-world',
    index: 2,
    name: '石镐',
    desc: '有了它，你挖得更快。效率不是天赋，是工具。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '作业效率'
  },
  {
    id: 'block-world.03',
    themeId: 'block-world',
    index: 3,
    name: '火把',
    desc: '黑暗里唯一的光。专注的时候，世界会安静下来。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '专注时长'
  },
  {
    id: 'block-world.04',
    themeId: 'block-world',
    index: 4,
    name: '工作台',
    desc: '所有东西都在这里被组合出来。会安排的人，才有选择。',
    rarity: 'uncommon',
    stage: 'guarantee',
    bind: '计划安排'
  },
  {
    id: 'block-world.05',
    themeId: 'block-world',
    index: 5,
    name: '铁锭',
    desc: '烧了很久才成型。坚持这件事，看起来慢，其实最稳。',
    rarity: 'uncommon',
    stage: 'guarantee',
    bind: '连续坚持'
  },
  {
    id: 'block-world.06',
    themeId: 'block-world',
    index: 6,
    name: '钻石',
    desc: '在最深的地方闪光。难的事，往往回报也最大。',
    rarity: 'rare',
    stage: 'rare',
    bind: '突破挑战'
  },
  {
    id: 'block-world.07',
    themeId: 'block-world',
    index: 7,
    name: '石英',
    desc: '从另一个世界带回来的白色石头。敢去陌生的地方，就能带回新鲜的东西。',
    rarity: 'rare',
    stage: 'rare',
    bind: '勇气尝试'
  },
  {
    id: 'block-world.08',
    themeId: 'block-world',
    index: 8,
    name: '末影之眼',
    desc: '它指向最后的门。一个人走不到那么远，得有人一起。',
    rarity: 'epic',
    stage: 'rare',
    bind: '兄弟合作'
  }
]

export const FRAGMENT_CATALOG: Record<string, FragmentDef[]> = {
  'block-world': BLOCK_WORLD_FRAGMENTS
}

export function fragmentsOf(themeId: string): FragmentDef[] {
  return FRAGMENT_CATALOG[themeId] ?? []
}

export function fragmentById(themeId: string, id: string): FragmentDef | undefined {
  return fragmentsOf(themeId).find((item) => item.id === id)
}