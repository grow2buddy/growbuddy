import type { ThemePack } from '../types'

/**
 * 方块大陆：原创像素方块风，浅色纸感底 + 草绿主色 + 硬边纸片阴影。
 *
 * 视觉要点（与《方块大陆主题实现方案 v1》第 8 节一致）：
 * - 圆角归零（2px 已是极限），靠 2px 描边分层，不用柔和投影
 * - 阴影是硬阴影，无模糊
 * - 不使用像素字体，硬朗感来自字重与字距
 * - 命名与形象均为原创，不复刻 Minecraft 的商标、角色与贴图
 */
export const BLOCK_WORLD_THEME: ThemePack = {
  id: 'block-world',
  name: '方块大陆',
  version: '1.2.1',
  author: 'GrowBuddy',
  desc: '用一块块方块，把每天的努力垒成一座自己的世界。',
  builtin: true,
  minAppVersion: '1.15.9',
  dropRate: { rare: 0.3, pity: 8 },
  vars: {
    bg: '#e7eede',
    ink: '#26301f',
    'ink-soft': '#465239',
    'ink-faint': '#6b7857',
    white: '#fdfdf6',
    cream: '#f4f7e9',
    line: '#cbd6b6',
    coral: '#4c8c3a',
    'coral-soft': '#dcecd0',
    // 副色统一往“材质”上靠：麦金 / 苔石 / 水 / 陶土 / 紫水晶
    // 只降饱和、压暗一档，保证 6 个色块并排还能区分
    sun: '#c8992e',
    'sun-soft': '#f6ecc9',
    mint: '#4f8f6f',
    'mint-soft': '#dcebe0',
    sky: '#4e7fa3',
    'sky-soft': '#dde8ef',
    pink: '#b96a52',
    'pink-soft': '#f3ddd4',
    lavender: '#7a6a9c',
    'lavender-soft': '#e7e1ef',
    // 面板底统一压到砂岩色：太亮的近白底会让贴图颗粒完全看不见
    surface: '#f7f2e2',
    'surface-soft': '#efe9d6',
    'surface-glass': 'rgba(247, 242, 226, 0.92)',
    'line-soft': '#e0e7cf',
    'line-strong': '#4a5040',
    'coral-ink': '#2f5f22',
    focus: '#2f6fb5',
    radius: '2px',
    'r-sm': '2px',
    'r-md': '2px',
    'r-lg': '3px',
    'r-xl': '3px',
    'r-pill': '3px',
    'shadow-soft': '0 3px 0 rgb(205, 196, 170)',
    'shadow-pop': '0 4px 0 rgb(194, 184, 156)',
    'shadow-e1': 'inset 0 0 0 2px rgba(43, 43, 37, 0.06)',
    'shadow-e2': '0 2px 0 rgba(43, 43, 37, 0.10), 0 0 0 2px rgba(43, 43, 37, 0.05)',
    'shadow-e3': '0 3px 0 rgba(43, 43, 37, 0.12), 0 0 0 2px rgba(43, 43, 37, 0.06)',
    'shadow-press': '0 1px 0 rgba(43, 43, 37, 0.16)'
  },
  terms: {
    checkin: '采集',
    coin: '方块',
    streak: '体力',
    reward: '合成',
    redeem: '合成',
    medal: '成就',
    quest: '任务书',
    level: '层数',
    shop: '工作台',
    fragment: '碎片',
    energy: '矿能',
    pet: '生物农场',
    profile: '冒险日志',
    report: '探索报告',
    homework: '任务',
    pocketMoney: '金库',
    rank: '探险榜',
    theme: '世界'
  },
  assets: {
    cover: 'themes/block-world/cover.webp',
    tiles: Array.from({ length: 9 }, (_, i) => `themes/block-world/tiles/0${i}.webp`)
  },
  chapters: [
    {
      id: 'ch1',
      name: '木器时代',
      days: 14,
      intro: '你在一片草坡上醒来，手里什么都没有。先砍第一棵树吧。'
    },
    {
      id: 'ch2',
      name: '石器时代',
      days: 14,
      intro: '木头的工具太软了。往地下挖，那里有更硬的东西。'
    },
    {
      id: 'ch3',
      name: '钻石时代',
      days: 14,
      intro: '深处很黑，也很安静。能坚持挖下去的人，才看得见蓝色。'
    },
    {
      id: 'ch4',
      name: '下界',
      days: 14,
      intro: '你打开了一道门。这里的空气是热的，规则也不一样了。'
    },
    {
      id: 'ch5',
      name: '末地',
      days: 14,
      intro: '最后一片天空。走完这里，世界就是你的了。'
    }
  ],
  ui: {
    lockedLabel: '未知图块',
    trialHint: '再集 3 张，永久拥有这片世界。',
    openButton: '挖掘一次',
    probEntry: '查看掉落概率'
  }
}