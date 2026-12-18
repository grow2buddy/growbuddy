import type { ThemePack } from '../types'

/**
 * 萌宠花园：治愈绘本 Q 版主题。
 *
 * 视觉口径（见 2d-design/04、05 设定稿）：
 * - 奶油纸底 + 暖陶土橙 + 植物绿，大圆角、柔和漫反射阴影，不做硬边像素。
 * - 术语只软化孩子端氛围词（打卡=照料、能量=阳光等），家长端始终显示直白原文。
 * - 一期不与养成解锁/成长数值联动，只作为「主题世界」里可收集、装备、试穿的独立世界。
 */
export const PET_GARDEN_THEME: ThemePack = {
  id: 'pet-garden',
  name: '萌宠花园',
  version: '1.0.0',
  author: '宝贝快长大',
  desc: '和小狐狸、小兔子一起照料盆栽，把每天的努力种成一座治愈花园。',
  minAppVersion: '1.15.9',
  builtin: true,
  vars: {
    bg: '#fbf2e6',
    ink: '#4b3f36',
    'ink-soft': '#716357',
    'ink-faint': '#ab9b8b',
    white: '#fffdf8',
    cream: '#fdf6ec',
    line: '#efdfcb',
    coral: '#e8835a',
    'coral-soft': '#fbe0d2',
    sun: '#e6b24c',
    'sun-soft': '#faecc6',
    mint: '#7fae5a',
    'mint-soft': '#e3f0d4',
    sky: '#7fb2d6',
    'sky-soft': '#dcecf6',
    pink: '#e897a8',
    'pink-soft': '#fbdfe6',
    lavender: '#a994cf',
    'lavender-soft': '#eae3f6',
    surface: '#fffdf8',
    'surface-soft': '#f6ebdc',
    'surface-glass': 'rgba(255,253,248,0.92)',
    'line-soft': '#f4e8d8',
    'line-strong': '#dcc6ac',
    'coral-ink': '#c56a44',
    focus: '#7fb2d6',
    radius: '18px',
    // 圆角与阴影必须沿用引擎在 00-foundation.css 里定义的变量名（r-* / shadow-e*），
    // 写成 radius-* / e* 只会生成一组没人读取的变量，主题看起来就会“只换了一半”。
    'r-sm': '10px',
    'r-md': '14px',
    'r-lg': '22px',
    'r-xl': '28px',
    'r-pill': '999px',
    'shadow-soft': '0 6px 18px rgba(176,138,92,0.12)',
    'shadow-pop': '0 12px 30px rgba(176,138,92,0.18)',
    'shadow-e1': 'inset 0 1px 0 rgba(255,255,255,0.9), 0 2px 8px rgba(176,138,92,0.10)',
    'shadow-e2': '0 4px 0 rgba(200,178,150,0.22), 0 16px 32px rgba(176,138,92,0.14)',
    'shadow-e3': '0 6px 0 rgba(200,178,150,0.24), 0 24px 48px rgba(176,138,92,0.20)',
    'shadow-press': '0 2px 0 rgba(200,178,150,0.32)',
    'font-display': '"YouYuan","Yuanti SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif',
    'font-body': '"YouYuan","Yuanti SC","PingFang SC","Microsoft YaHei",system-ui,sans-serif'
  },
  terms: {
    checkin: '照料',
    streak: '连续照料',
    energy: '阳光',
    fragment: '花园碎片',
    pet: '萌宠乐园',
    shop: '花园小铺',
    medal: '小红花',
    quest: '成长任务',
    profile: '成长手册',
    report: '花园日报',
    theme: '萌宠花园',
    homework: '本领练习'
  },
  assets: {
    cover: 'themes/pet-garden/cover.webp',
    tiles: [
      'themes/pet-garden/tiles/00.webp',
      'themes/pet-garden/tiles/01.webp',
      'themes/pet-garden/tiles/02.webp',
      'themes/pet-garden/tiles/03.webp',
      'themes/pet-garden/tiles/04.webp',
      'themes/pet-garden/tiles/05.webp',
      'themes/pet-garden/tiles/06.webp',
      'themes/pet-garden/tiles/07.webp',
      'themes/pet-garden/tiles/08.webp'
    ]
  },
  chapters: [
    {
      id: 'sprout',
      name: '播种时光',
      days: 3,
      intro: '每天的小努力，都是一颗种子。',
      rewardVersion: 'pet-garden-chapter-v1',
      reward: {
        medals: 0,
        memoryTitle: '第一颗种子',
        memoryText: '连续 3 天真实照料，花园里的第一颗种子已经发芽。'
      }
    },
    {
      id: 'grow',
      name: '慢慢发芽',
      days: 30,
      intro: '不用着急，植物和小朋友都有自己的节奏。',
      rewardVersion: 'pet-garden-chapter-v1',
      reward: {
        medals: 3,
        memoryTitle: '慢慢发芽的 30 天',
        memoryText: '30 天的小坚持，让嫩芽慢慢长成了自己的样子。'
      }
    },
    {
      id: 'bloom',
      name: '花园聚会',
      days: 90,
      intro: '集齐一整座花园，邀请所有萌宠来做客。',
      rewardVersion: 'pet-garden-chapter-v1',
      reward: {
        medals: 8,
        memoryTitle: '花园聚会邀请函',
        memoryText: '90 天的照料汇成一座盛开的花园，所有伙伴都来为你庆祝。'
      }
    }
  ],
  dropRate: { rare: 0.3, pity: 8 },
  ui: {
    badge: '新'
  }
}
