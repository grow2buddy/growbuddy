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

/**
 * 萌宠花园的 9 张碎片（治愈绘本 Q 版）。
 * 与方块大陆同构：index 即 3×3 位置，前 6 张保障池、后 3 张稀有池。
 * 资源在 renderer/public/themes/pet-garden/tiles/00..08.webp。
 */
export const PET_GARDEN_FRAGMENTS: FragmentDef[] = [
  {
    id: 'pet-garden.00',
    themeId: 'pet-garden',
    index: 0,
    name: '麦穗小狐',
    desc: '小狐狸抱着今天的第一束麦穗，眯起眼睛笑了。按时打卡，收获会自己找上门。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '每日打卡'
  },
  {
    id: 'pet-garden.01',
    themeId: 'pet-garden',
    index: 1,
    name: '花园木屋',
    desc: '木屋的烟囱冒着软软的烟。把一天安排妥当，就有地方安心休息。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '计划安排'
  },
  {
    id: 'pet-garden.02',
    themeId: 'pet-garden',
    index: 2,
    name: '雏菊小兔',
    desc: '小兔把雏菊别在耳边，第一次举手发言也没有那么可怕。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '勇气尝试'
  },
  {
    id: 'pet-garden.03',
    themeId: 'pet-garden',
    index: 3,
    name: '浇水壶与绣球',
    desc: '一壶水慢慢浇下去，蓝色绣球就开了。专注的时候，时间会开出花来。',
    rarity: 'common',
    stage: 'guarantee',
    bind: '专注时长'
  },
  {
    id: 'pet-garden.04',
    themeId: 'pet-garden',
    index: 4,
    name: '向日葵花径',
    desc: '向日葵一排接一排，朝着有光的方向。连续坚持的人，会走出一条花路。',
    rarity: 'uncommon',
    stage: 'guarantee',
    bind: '连续坚持'
  },
  {
    id: 'pet-garden.05',
    themeId: 'pet-garden',
    index: 5,
    name: '花篮小狗',
    desc: '小狗叼来藤编花篮，把散落的玩具一朵朵收好。整理也是一种温柔。',
    rarity: 'uncommon',
    stage: 'guarantee',
    bind: '整理收纳'
  },
  {
    id: 'pet-garden.06',
    themeId: 'pet-garden',
    index: 6,
    name: '卷心菜盆栽',
    desc: '卷心菜把自己卷成圆圆的小绿球。难题一层一层剥开，总有做成的时候。',
    rarity: 'rare',
    stage: 'rare',
    bind: '作业效率'
  },
  {
    id: 'pet-garden.07',
    themeId: 'pet-garden',
    index: 7,
    name: '小麦盆栽',
    desc: '麦穗在陶土盆里低下了头。敢挑战难一点的事，才会听见拔节的声音。',
    rarity: 'rare',
    stage: 'rare',
    bind: '突破挑战'
  },
  {
    id: 'pet-garden.08',
    themeId: 'pet-garden',
    index: 8,
    name: '胡萝卜盆栽',
    desc: '一盆胡萝卜挤着长大，旁边还有共用的浇水壶。一个人走得快，两个人走得远。',
    rarity: 'epic',
    stage: 'rare',
    bind: '兄弟合作'
  }
]

export const FRAGMENT_CATALOG: Record<string, FragmentDef[]> = {
  'block-world': BLOCK_WORLD_FRAGMENTS,
  'pet-garden': PET_GARDEN_FRAGMENTS
}

export function fragmentsOf(themeId: string): FragmentDef[] {
  return FRAGMENT_CATALOG[themeId] ?? []
}

export function fragmentById(themeId: string, id: string): FragmentDef | undefined {
  return fragmentsOf(themeId).find((item) => item.id === id)
}

/** 按碎片全局唯一 id 跨主题查找（通用碎片兑换时，id 前缀不一定等于当前选中主题） */
export function findFragmentDef(id: string): FragmentDef | undefined {
  for (const defs of Object.values(FRAGMENT_CATALOG)) {
    const found = defs.find((item) => item.id === id)
    if (found) return found
  }
  return undefined
}