import type { EpicPack } from '@shared/epic'

const ALL = ['lower', 'middle', 'upper', 'junior'] as const
const MIDDLE_UP = ['middle', 'upper', 'junior'] as const
const UPPER_UP = ['upper', 'junior'] as const

/**
 * 史诗 02：星空探索 · 银河漫游
 * 从太阳系港出发，拨月相、连星座、组装探测器，最后成为星际领航员。
 * 所有关卡都是可操作场景或创作，没有填空与选项。
 * 章节：太阳系港 → 月港 → 星座岛 → 行星站 → 深空站 → 航天站 → 星际任务局 → 观测台
 */
export const starPack: EpicPack = {
  id: 'star',
  formatVersion: 2,
  version: '1.0.0',
  title: '星空探索 · 银河漫游',
  subtitle: '拨动月相、连起星座，把整片星空讲给家人听',
  emoji: '🌌',
  skin: 'star',
  license: '天文数据参考 NASA / IAU 公开资料，内置为儿童简化教学值；星空插画与星图由本应用绘制。',
  sources: [
    { name: 'NASA', license: 'Public Domain', url: 'https://science.nasa.gov/' },
    { name: 'IAU', license: '公开资料', url: 'https://www.iau.org/' }
  ],
  chapters: [
    {
      id: 'solar',
      title: '太阳系港',
      emoji: '☀️',
      summary: '先在太阳系港把行星排好队，再认识每颗行星的名片。',
      stageIds: ['star_solar_1', 'star_solar_2', 'star_opt_postcard']
    },
    {
      id: 'moon',
      title: '月港',
      emoji: '🌙',
      summary: '月亮每天换一个样子，把它的变化记下来。',
      stageIds: ['star_moon_1', 'star_moon_2', 'star_opt_base']
    },
    {
      id: 'const',
      title: '星座岛',
      emoji: '✳️',
      summary: '把散落的星星连成星座，读懂夜空里的图形。',
      stageIds: ['star_const_1', 'star_const_2', 'star_opt_story', 'star_opt_photo']
    },
    {
      id: 'planet',
      title: '行星站',
      emoji: '🪐',
      summary: '靠近木星和土星，看看大行星与它们的小跟班。',
      stageIds: ['star_planet_1', 'star_planet_2']
    },
    {
      id: 'deep',
      title: '深空站',
      emoji: '🌌',
      summary: '飞出太阳系，寻找星云、星团与黑洞的踪迹。',
      stageIds: ['star_deep_1', 'star_deep_2', 'star_opt_hidden']
    },
    {
      id: 'space',
      title: '航天站',
      emoji: '🚀',
      summary: '沿着中国航天的脚印，从东方红一号走到天宫。',
      stageIds: ['star_space_1']
    },
    {
      id: 'fusion',
      title: '星际任务局',
      emoji: '🛰️',
      summary: '把学到的天文知识用来设计一次真正的探测任务。',
      stageIds: ['star_fusion_1', 'star_fusion_2']
    },
    {
      id: 'boss',
      title: '观测台',
      emoji: '🔭',
      summary: '站在观测台上，把这一路的星空讲给别人听。',
      stageIds: ['star_boss_1', 'star_boss_2']
    }
  ],
  stages: [
    /* ---------- 太阳系港 ---------- */
    {
      id: 'star_solar_1',
      chapterId: 'solar',
      title: '太阳系排队',
      emoji: '☀️',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      subjects: ['math'],
      summary: '把四颗岩石行星按离太阳的远近排好队。',
      collectibleId: 'star_badge_earth',
      coPlay: '一起数一数：从太阳数到地球，要经过几颗行星？',
      game: {
        template: 'sortLine',
        skin: 'star',
        taskCard: '行星们跑出了轨道，把它们拖回离太阳由近到远的顺序。',
        hints: ['离太阳最近的那颗最热。', '地球住在第三条轨道上。'],
        data: {
          cards: [
            { id: 'mercury', label: '水星', emoji: '🪨' },
            { id: 'venus', label: '金星', emoji: '🟡' },
            { id: 'earth', label: '地球', emoji: '🌍' },
            { id: 'mars', label: '火星', emoji: '🔴' }
          ]
        },
        win: { type: 'allSorted' },
        fx: { progress: 'orbit-glow', success: 'planet-align' }
      }
    },
    {
      id: 'star_solar_2',
      chapterId: 'solar',
      title: '行星名片',
      emoji: '🪪',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '把行星和它们最特别的特征配成一对。',
      collectibleId: 'star_badge_jupiter',
      game: {
        template: 'matchScene',
        skin: 'star',
        taskCard: '每颗行星都有一张名片，把行星和它的特征连起来。',
        hints: ['有大红斑的是木星。', '带光环的行星是土星。'],
        data: {
          left: [
            { id: 'earth', label: '地球', emoji: '🌍' },
            { id: 'mars', label: '火星', emoji: '🔴' },
            { id: 'jupiter', label: '木星', emoji: '🟠' },
            { id: 'saturn', label: '土星', emoji: '🪐' }
          ],
          right: [
            { id: 'water', label: '有液态水，住着生命', emoji: '💧' },
            { id: 'red', label: '红色沙漠，有最高的山', emoji: '🏔️' },
            { id: 'bigred', label: '最大的行星，有大红斑', emoji: '🌀' },
            { id: 'ring', label: '有明亮的冰环', emoji: '💍' }
          ],
          pairs: [
            { left: 'earth', right: 'water' },
            { left: 'mars', right: 'red' },
            { left: 'jupiter', right: 'bigred' },
            { left: 'saturn', right: 'ring' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'planet-align' }
      }
    },

    /* ---------- 月港 ---------- */
    {
      id: 'star_moon_1',
      chapterId: 'moon',
      title: '月相观察',
      emoji: '🌙',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['art'],
      summary: '拖动农历日期，找到今晚的满月并记录一次。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_moon_stamp',
      coPlay: '今晚如果天气好，一起抬头看看月亮，再回来看这个月相盘。',
      game: {
        template: 'simulate',
        skin: 'star',
        taskCard: '拖动月相盘，让月亮变成圆圆的一轮满月，再把它记进观测日历。',
        hints: ['满月时整个圆都亮。', '亮面朝着太阳的方向。'],
        data: {
          sim: 'moonPhase',
          controls: [
            { id: 'day', label: '农历日期', min: 1, max: 30, step: 1, value: 1, unit: '日' }
          ],
          target: { day: [14, 16] }
        },
        win: { type: 'targetReached' },
        fx: { success: 'moon-glow' }
      }
    },
    {
      id: 'star_moon_2',
      chapterId: 'moon',
      title: '月相接力',
      emoji: '🗓️',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '把四种月相放进农历日历里对应的日子。',
      collectibleId: 'star_moon_stamp_full',
      game: {
        template: 'matchScene',
        skin: 'star',
        taskCard: '月亮每个月都会走一圈，把月相和对应的农历日子连起来。',
        hints: ['新月的时候，月亮藏起来了。', '十五的月亮最圆。'],
        data: {
          left: [
            { id: 'new', label: '新月', emoji: '🌑' },
            { id: 'first', label: '上弦月', emoji: '🌓' },
            { id: 'full', label: '满月', emoji: '🌕' },
            { id: 'last', label: '下弦月', emoji: '🌗' }
          ],
          right: [
            { id: 'd1', label: '农历初一', emoji: '1️⃣' },
            { id: 'd7', label: '农历初七、初八', emoji: '7️⃣' },
            { id: 'd15', label: '农历十五', emoji: '🌕' },
            { id: 'd22', label: '农历二十二、二十三', emoji: '2️⃣' }
          ],
          pairs: [
            { left: 'new', right: 'd1' },
            { left: 'first', right: 'd7' },
            { left: 'full', right: 'd15' },
            { left: 'last', right: 'd22' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'moon-glow' }
      }
    },

    /* ---------- 星座岛 ---------- */
    {
      id: 'star_const_1',
      chapterId: 'const',
      title: '北斗七星',
      emoji: '✳️',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      subjects: ['geography'],
      summary: '按勺口到勺柄的顺序，把北斗七星连起来。',
      collectibleId: 'star_star_map_bigdipper',
      game: {
        template: 'flowWire',
        skin: 'star',
        taskCard: '夜空里散着七颗亮星。从勺口的天枢开始，一颗一颗把它们连成北斗七星。',
        hints: ['先找到最左边勺口的天枢星。', '勺口连完，再顺着勺柄往下连。'],
        data: {
          starMap: {
            fact: '北斗七星的勺口一直指向北极星，古时候的人靠它辨认方向。',
            points: [
              { id: 'tianshu', label: '天枢', x: 16, y: 20 },
              { id: 'tianxuan', label: '天璇', x: 18, y: 38 },
              { id: 'tianji', label: '天玑', x: 33, y: 42 },
              { id: 'tianquan', label: '天权', x: 38, y: 27 },
              { id: 'yuheng', label: '玉衡', x: 53, y: 22 },
              { id: 'kaiyang', label: '开阳', x: 68, y: 18 },
              { id: 'yaoguang', label: '摇光', x: 82, y: 27 }
            ],
            order: [
              'tianshu',
              'tianxuan',
              'tianji',
              'tianquan',
              'yuheng',
              'kaiyang',
              'yaoguang'
            ]
          }
        },
        win: { type: 'flowComplete' },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_const_2',
      chapterId: 'const',
      title: '猎户座',
      emoji: '🏹',
      ageBands: [...MIDDLE_UP],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['art'],
      summary: '在夜空画布上画出猎户座和它的三颗腰带星。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_star_map_orion',
      coPlay: '问问孩子：猎户座腰带上排成一排的三颗星，像什么？',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '猎户座是冬天最亮的星座之一。在夜空里点亮星星，画出它的肩膀、腰带和脚。',
        hints: ['腰带是三颗挨得很近的星。', '腰带下面还挂着猎户的剑。'],
        data: {
          background: 'night',
          palette: ['#f5f1df', '#9fc4ff', '#ffd27a', '#c7a6ff', '#ffffff'],
          stickers: ['⭐', '✨', '🌌', '🔭', '🌙'],
          minStrokes: 10
        },
        win: { type: 'artSaved' },
        fx: { success: 'star-line' }
      }
    },

    /* ---------- 行星站 ---------- */
    {
      id: 'star_planet_1',
      chapterId: 'planet',
      title: '木星与伽利略卫星',
      emoji: '🔭',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['history'],
      summary: '调时间，让木卫三转到木星右边最远的位置，并记录观察。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_badge_galileo',
      coPlay: '伽利略在 1610 年用望远镜发现了这四颗卫星，一起找找它们的名字。',
      game: {
        template: 'simulate',
        skin: 'star',
        taskCard: '拖动时间，观察四颗伽利略卫星绕着木星转。让木卫三走到木星右边最远的位置。',
        hints: ['四颗卫星转一圈的时间不一样。', '木卫三是其中最大的一颗。'],
        data: {
          sim: 'planetMoons',
          controls: [
            { id: 'day', label: '观测时间', min: 0, max: 16, step: 1, value: 8, unit: '格' }
          ],
          target: { day: [14, 16] }
        },
        win: { type: 'targetReached' },
        fx: { success: 'orbit-glow' }
      }
    },
    {
      id: 'star_planet_2',
      chapterId: 'planet',
      title: '土星环',
      emoji: '🪐',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '把土星环从里到外一层层拼好，认识卡西尼缝。',
      collectibleId: 'star_badge_saturn',
      game: {
        template: 'assemble',
        skin: 'star',
        taskCard: '土星环由无数冰块和石块组成。把内环、中环、卡西尼缝和外环按从里到外的顺序拼好。',
        hints: ['最亮最宽的是中环。', '卡西尼缝是环中间的一道空隙。'],
        data: {
          slots: [
            { id: 's1', accept: 'p1', label: '最内层' },
            { id: 's2', accept: 'p2', label: '第二层' },
            { id: 's3', accept: 'p3', label: '第三层' },
            { id: 's4', accept: 'p4', label: '最外层' }
          ],
          pieces: [
            { id: 'p3', label: '卡西尼缝', emoji: '🕳️', slot: 's3' },
            { id: 'p1', label: '内环 C 环', emoji: '⚪', slot: 's1' },
            { id: 'p4', label: '外环 A 环', emoji: '🔵', slot: 's4' },
            { id: 'p2', label: '中环 B 环', emoji: '🌀', slot: 's2' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'orbit-glow' }
      }
    },

    /* ---------- 深空站 ---------- */
    {
      id: 'star_deep_1',
      chapterId: 'deep',
      title: '银河与星云',
      emoji: '🌌',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '在深空照片里找出星云、星团、星系和银河。',
      collectibleId: 'star_deep_nebula',
      game: {
        template: 'findHidden',
        skin: 'star',
        taskCard: '这张深空照片里藏着星云、星团、星系和银河，点一点把它们找出来。',
        hints: ['星云是彩色的气体和尘埃。', '银河是一条横跨夜空的亮带。'],
        data: {
          scene: 'space',
          targetCount: 4,
          hotspots: [
            { id: 'nebula', label: '星云', x: 28, y: 32, r: 12 },
            { id: 'cluster', label: '星团', x: 68, y: 26, r: 11 },
            { id: 'galaxy', label: '星系', x: 42, y: 68, r: 12 },
            { id: 'milky', label: '银河', x: 80, y: 62, r: 12 }
          ]
        },
        win: { type: 'allFound', value: 4 },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_deep_2',
      chapterId: 'deep',
      title: '黑洞不是洞',
      emoji: '🕳️',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '调节黑洞质量，观察光线被弯成什么样子。',
      collectibleId: 'star_deep_blackhole',
      coPlay: '一起想想：黑洞看不见，科学家是怎么发现它的？',
      game: {
        template: 'simulate',
        skin: 'star',
        taskCard: '黑洞的引力非常强，连光都会被拉弯。拖动质量滑杆，找到光线弯曲最明显的状态。',
        hints: ['质量越大，引力越强。', '被弯折的光会形成一圈亮边。'],
        data: {
          sim: 'blackHole',
          controls: [
            { id: 'mass', label: '黑洞质量', min: 1, max: 10, step: 1, value: 1, unit: '格' }
          ],
          target: { mass: [8, 10] }
        },
        win: { type: 'targetReached' },
        fx: { success: 'gravity-bend' }
      }
    },

    /* ---------- 航天站 ---------- */
    {
      id: 'star_space_1',
      chapterId: 'space',
      title: '中国航天时间轴',
      emoji: '🚀',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'history',
      subjects: ['science', 'social'],
      summary: '把中国航天的大事件按时间先后排成一条时间轴。',
      collectibleId: 'star_space_badge',
      coPlay: '问问孩子：东方红一号上天的时候，爸爸妈妈还没出生呢。',
      game: {
        template: 'sortLine',
        skin: 'star',
        taskCard: '中国航天一步一步走到了太空。把这些大事件按发生的先后排好。',
        hints: ['东方红一号是最早的。', '天宫空间站在最后面。'],
        data: {
          cards: [
            { id: 'dfh1', label: '东方红一号', emoji: '📡' },
            { id: 'sz5', label: '神舟五号', emoji: '🧑‍🚀' },
            { id: 'ce1', label: '嫦娥一号', emoji: '🌕' },
            { id: 'ce3', label: '嫦娥三号', emoji: '🐇' },
            { id: 'tw1', label: '天问一号', emoji: '🔴' },
            { id: 'tianhe', label: '天宫空间站', emoji: '🛰️' }
          ]
        },
        win: { type: 'allSorted' },
        fx: { success: 'rocket-up' }
      }
    },

    /* ---------- 星际任务局（融合章） ---------- */
    {
      id: 'star_fusion_1',
      chapterId: 'fusion',
      title: '我的探测器',
      emoji: '🛰️',
      ageBands: [...UPPER_UP],
      kind: 'fusion',
      verify: 'game',
      primarySubject: 'science',
      subjects: ['math', 'geography', 'history', 'art'],
      summary: '组装探测器，再选一个能飞到火星的发射窗口。',
      collectibleId: 'star_task_design',
      coPlay: '如果只能带一台仪器，你会带哪一台？为什么？',
      game: {
        template: 'assemble',
        skin: 'star',
        taskCard: '先给探测器装上太阳能板、天线、相机和推进器，再把发射窗口调到火星正好在前方。',
        hints: ['发射窗口要等地火位置合适。', '太阳能板负责供电，天线负责通信。'],
        data: {
          slots: [
            { id: 's1', accept: 'p1', label: '能源' },
            { id: 's2', accept: 'p2', label: '通信' },
            { id: 's3', accept: 'p3', label: '拍照' },
            { id: 's4', accept: 'p4', label: '推进' }
          ],
          pieces: [
            { id: 'p4', label: '推进器', emoji: '🔥', slot: 's4' },
            { id: 'p2', label: '通信天线', emoji: '📡', slot: 's2' },
            { id: 'p1', label: '太阳能板', emoji: '🟦', slot: 's1' },
            { id: 'p3', label: '科学相机', emoji: '📷', slot: 's3' }
          ],
          launchWindow: {
            label: '发射窗口',
            min: 0,
            max: 10,
            step: 1,
            value: 0,
            unit: '格',
            target: [7, 9],
            hint: '让火星转到地球前方的位置，转移轨道才最省燃料。'
          }
        },
        win: { type: 'allPlaced' },
        fx: { success: 'rocket-up' }
      }
    },
    {
      id: 'star_fusion_2',
      chapterId: 'fusion',
      title: '任务发布会',
      emoji: '📰',
      ageBands: [...UPPER_UP],
      kind: 'fusion',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['science', 'chinese', 'social'],
      summary: '为探测任务画一张海报，写上任务名、目标天体和一句科学目标。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_task_publish',
      coPlay: '请孩子当讲解员，把海报上的任务讲给家人听。',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '任务要发布了。在星空画布上画出这一次探测任务，别忘了写任务名和目标天体。',
        hints: ['海报上可以画探测器、火星和地球。', '一句科学目标让任务更有意思。'],
        data: {
          background: 'space',
          palette: ['#ffd27a', '#9fc4ff', '#ff8f6b', '#c7a6ff', '#ffffff'],
          stickers: ['🛰️', '🚀', '🔴', '🌍', '⭐', '📡', '🔭'],
          minStrokes: 12
        },
        win: { type: 'artSaved' },
        fx: { success: 'rocket-up' }
      }
    },

    /* ---------- 观测台 ---------- */
    {
      id: 'star_boss_1',
      chapterId: 'boss',
      title: '星空讲解员',
      emoji: '🎤',
      ageBands: [...ALL],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['science', 'social'],
      summary: '看一段星空分镜，再把学到的星空讲给家人听。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_guide_sticker',
      coPlay: '家人当听众，听完为孩子点亮这一关。',
      game: {
        template: 'story',
        skin: 'star',
        taskCard: '星仔和小伽在观测台等你。看完分镜，就把你最喜欢的星空知识讲给家人听。',
        hints: ['可以讲月相、星座，也可以讲中国航天。'],
        data: {
          scenes: [
            {
              scene: '月港的窗台',
              lines: [
                { speaker: '星仔', text: '今晚的月亮弯弯的，像一条小船。' },
                { speaker: '小伽', text: '那是娥眉月，亮的一边朝着太阳。' }
              ]
            },
            {
              scene: '星座岛',
              lines: [
                { speaker: '星仔', text: '北斗七星的勺口，一直指着北极星。' },
                { speaker: '小伽', text: '找到它，夜里就不会迷路。' }
              ]
            },
            {
              scene: '观测台',
              lines: [
                { speaker: '星仔', text: '现在轮到你了，把这片星空讲给家人听吧。' },
                { speaker: '小伽', text: '讲完记得请家人为你点亮这一关。' }
              ]
            }
          ]
        },
        win: { type: 'storySeen' },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_boss_2',
      chapterId: 'boss',
      title: '我的观测报告',
      emoji: '📋',
      ageBands: [...UPPER_UP],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['art', 'chinese'],
      summary: '做一页自己的观测报告，把这一次星空探索留下来。',
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_report_card',
      coPlay: '和孩子一起回顾：这一路最喜欢哪一关？',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '把这一路看到的月亮、星座或行星画成一页观测报告，写上日期和你的发现。',
        hints: ['可以先画一个大大的月亮。', '再贴几颗星星当观测记录。'],
        data: {
          background: 'night',
          palette: ['#f5f1df', '#ffd27a', '#9fc4ff', '#ffffff', '#c7a6ff'],
          stickers: ['🌙', '⭐', '🪐', '✳️', '🔭', '📋'],
          minStrokes: 12
        },
        win: { type: 'artSaved' },
        fx: { success: 'star-line' }
      }
    },

    /* ---------- 支线与隐藏关 ---------- */
    {
      id: 'star_opt_postcard',
      chapterId: 'solar',
      title: '外星明信片',
      emoji: '✉️',
      ageBands: [...ALL],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['science', 'chinese'],
      summary: '给外星人设计一张介绍地球的明信片。',
      optional: true,
      requires: ['star_solar_2'],
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_postcard',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '给外星人画一张明信片，告诉他们地球是什么样子的。',
        hints: ['可以画上蓝色的海洋和白云。', '别忘了写一句欢迎的话。'],
        data: {
          background: 'space',
          palette: ['#9fc4ff', '#ffd27a', '#7fd8a0', '#ffffff', '#ff8f6b'],
          stickers: ['🌍', '🌊', '☁️', '🚀', '👽', '⭐'],
          minStrokes: 8
        },
        win: { type: 'artSaved' },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_opt_base',
      chapterId: 'moon',
      title: '月面基地',
      emoji: '🏗️',
      ageBands: [...UPPER_UP],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['math', 'art'],
      summary: '在月面上搭一个能住人的小基地。',
      optional: true,
      requires: ['star_moon_2'],
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_base_map',
      game: {
        template: 'buildMap',
        skin: 'star',
        taskCard: '把居住舱、太阳能板、温室和水箱放到月面基地的格子里。',
        hints: ['太阳能板要放在能晒到太阳的地方。', '温室可以种食物。'],
        data: {
          cells: 9,
          buildNoun: '设备',
          slots: [
            { id: 'c1', accept: 'p1', label: '居住区' },
            { id: 'c2', accept: 'p2', label: '能源区' },
            { id: 'c3', accept: 'p3', label: '种植区' },
            { id: 'c4', accept: 'p4', label: '水循环' }
          ],
          pieces: [
            { id: 'p4', label: '水箱', emoji: '💧', slot: 'c4' },
            { id: 'p2', label: '太阳能板', emoji: '🟦', slot: 'c2' },
            { id: 'p1', label: '居住舱', emoji: '🏠', slot: 'c1' },
            { id: 'p3', label: '温室', emoji: '🌱', slot: 'c3' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'moon-glow' }
      }
    },
    {
      id: 'star_opt_story',
      chapterId: 'const',
      title: '星座故事',
      emoji: '📖',
      ageBands: [...ALL],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['science', 'art'],
      summary: '为喜欢的星座画一张故事卡。',
      optional: true,
      requires: ['star_const_1'],
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_story_card',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '挑一个喜欢的星座，画出它的样子，再给它编一个小故事。',
        hints: ['可以画北斗七星，也可以画猎户座。'],
        data: {
          background: 'night',
          palette: ['#ffd27a', '#c7a6ff', '#9fc4ff', '#ffffff', '#ff8f6b'],
          stickers: ['⭐', '✳️', '🏹', '🌙', '✨'],
          minStrokes: 8
        },
        win: { type: 'artSaved' },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_opt_photo',
      chapterId: 'const',
      title: '星空摄影',
      emoji: '📷',
      ageBands: [...UPPER_UP],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['science'],
      summary: '拍一张夜空照片，或画出星轨。',
      optional: true,
      requires: ['star_const_2'],
      work: { required: true, minImages: 1, minNote: 0 },
      collectibleId: 'star_photo_card',
      coPlay: '夜里出门拍照一定要家长陪同，注意保暖。',
      game: {
        template: 'puzzleArt',
        skin: 'star',
        taskCard: '把夜空留在画布上：可以画星星，也可以画一圈圈星轨。',
        hints: ['星轨是星星绕北极星转出来的弧线。'],
        data: {
          background: 'night',
          palette: ['#ffffff', '#9fc4ff', '#ffd27a', '#c7a6ff', '#7fd8a0'],
          stickers: ['⭐', '🌌', '✨', '🔭'],
          minStrokes: 8
        },
        win: { type: 'artSaved' },
        fx: { success: 'star-line' }
      }
    },
    {
      id: 'star_opt_hidden',
      chapterId: 'deep',
      title: '流星雨彩蛋',
      emoji: '☄️',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'science',
      summary: '在夜空里找出三颗划过的流星。',
      optional: true,
      hidden: true,
      unlockAfter: 8,
      collectibleId: 'star_meteor_bookmark',
      game: {
        template: 'findHidden',
        skin: 'star',
        taskCard: '今晚有一场流星雨。仔细看夜空，把划过的流星找出来。',
        hints: ['流星会拖着一条亮亮的尾巴。'],
        data: {
          scene: 'space',
          targetCount: 3,
          hotspots: [
            { id: 'meteor1', label: '流星', x: 24, y: 34, r: 12 },
            { id: 'meteor2', label: '流星', x: 58, y: 22, r: 12 },
            { id: 'meteor3', label: '流星', x: 76, y: 70, r: 12 }
          ]
        },
        win: { type: 'allFound', value: 3 },
        fx: { success: 'star-line' }
      }
    }
  ],
  collectibles: [
    { id: 'star_badge_earth', name: '行星徽章·地球', emoji: '🌍', hint: '完成太阳系排队' },
    { id: 'star_badge_jupiter', name: '行星徽章·木星', emoji: '🟠', hint: '完成行星名片' },
    { id: 'star_badge_galileo', name: '伽利略卫星卡', emoji: '🔭', hint: '观察木星的卫星' },
    { id: 'star_badge_saturn', name: '行星徽章·土星', emoji: '🪐', hint: '拼好土星环' },
    { id: 'star_moon_stamp', name: '月相印章', emoji: '🌒', hint: '完成月相观察' },
    { id: 'star_moon_stamp_full', name: '满月印章', emoji: '🌕', hint: '完成月相接力' },
    { id: 'star_star_map_bigdipper', name: '星图碎片·北斗', emoji: '✳️', hint: '连出北斗七星' },
    { id: 'star_star_map_orion', name: '星图碎片·猎户', emoji: '🏹', hint: '画出猎户座' },
    { id: 'star_deep_nebula', name: '星云贴纸', emoji: '🌌', hint: '找到深空天体' },
    { id: 'star_deep_blackhole', name: '黑洞贴纸', emoji: '🕳️', hint: '观察黑洞引力' },
    { id: 'star_space_badge', name: '中国航天徽章', emoji: '🚀', hint: '排好中国航天时间轴' },
    { id: 'star_task_design', name: '任务章·设计', emoji: '🛰️', hint: '完成探测器设计' },
    { id: 'star_task_publish', name: '任务章·发布', emoji: '📰', hint: '完成任务发布会' },
    { id: 'star_guide_sticker', name: '讲解员贴纸', emoji: '🎤', hint: '当一次星空讲解员' },
    { id: 'star_report_card', name: '观测报告卡', emoji: '📋', hint: '完成观测报告' },
    { id: 'star_story_card', name: '星座故事卡', emoji: '📖', hint: '支线：星座故事' },
    { id: 'star_postcard', name: '外星明信片', emoji: '✉️', hint: '支线：外星明信片' },
    { id: 'star_base_map', name: '月面基地图', emoji: '🏗️', hint: '支线：月面基地' },
    { id: 'star_photo_card', name: '星空摄影卡', emoji: '📷', hint: '支线：星空摄影' },
    { id: 'star_meteor_bookmark', name: '流星书签', emoji: '☄️', hint: '隐藏：流星雨彩蛋' },
    { id: 'star_complete', name: '星际领航员徽章', emoji: '🧑‍🚀', hint: '完成整首星空探索' }
  ],
  titles: [
    {
      id: 'star_title_1',
      name: '观星新手',
      emoji: '🌟',
      description: '完成 2 关，开始抬头看天',
      condition: { type: 'stageCount', value: 2 }
    },
    {
      id: 'star_title_2',
      name: '月相记录员',
      emoji: '🌙',
      description: '走完月港',
      condition: { type: 'chapterDone', chapterId: 'moon' }
    },
    {
      id: 'star_title_3',
      name: '星座向导',
      emoji: '✳️',
      description: '走完星座岛',
      condition: { type: 'chapterDone', chapterId: 'const' }
    },
    {
      id: 'star_title_4',
      name: '任务设计师',
      emoji: '🛰️',
      description: '完成星际任务局融合章',
      condition: { type: 'fusionDone' }
    },
    {
      id: 'star_title_5',
      name: '星际领航员',
      emoji: '🧑‍🚀',
      description: '完成整首星空探索史诗',
      condition: { type: 'epicDone' }
    }
  ],
  badge: { id: 'star_badge_navigator', name: '星际领航员', emoji: '🧑‍🚀' }
}

export default starPack
