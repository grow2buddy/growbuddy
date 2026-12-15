import type { EpicPack } from '@shared/epic'
import { PRIMARY_LIBRARY_STAGE_IDS, PRIMARY_LIBRARY_STAGES } from './poetryPrimary.generated'

const ALL = ['lower', 'middle', 'upper', 'junior'] as const
const MIDDLE_UP = ['middle', 'upper', 'junior'] as const
const UPPER_UP = ['upper', 'junior'] as const

/**
 * 史诗 01：古诗词 · 诗境之旅
 * 范围覆盖诗经、楚辞、乐府、唐诗、宋词、元曲等历代古诗词。
 * 所有诗句都带点读与拼音；关卡只有游戏与创作，没有填空与选项。
 * 章节：诗门 → 山水卷 → 思乡渡 → 家国关 → 词园 → 诗画山河 → 飞花台
 */
export const poetryPack: EpicPack = {
  id: 'poetry',
  formatVersion: 2,
  version: '1.2.0',
  title: '古诗词 · 诗境之旅',
  subtitle: '在会生长的诗境卷轴里拼诗、配画、听鼓点',
  emoji: '📜',
  skin: 'ink',
  chapters: [
    {
      id: 'open',
      title: '诗门',
      emoji: '🚪',
      summary: '推开诗门，先和诗句做朋友。',
      stageIds: ['poem_open_1', 'poem_open_2', 'poem_open_3', ...PRIMARY_LIBRARY_STAGE_IDS]
    },
    {
      id: 'land',
      title: '山水卷',
      emoji: '⛰️',
      summary: '跟着诗人的脚步看山看水。',
      stageIds: ['poem_land_1', 'poem_land_2', 'poem_opt_draw', 'poem_opt_bird', 'poem_land_3', 'poem_land_4']
    },
    {
      id: 'home',
      title: '思乡渡',
      emoji: '🌙',
      summary: '月亮、渡口与远方的家。',
      stageIds: ['poem_home_1', 'poem_home_2', 'poem_home_3', 'poem_opt_letter', 'poem_home_4', 'poem_home_5']
    },
    {
      id: 'frontier',
      title: '家国关',
      emoji: '🏯',
      summary: '边关的月亮照着很久很久的历史。',
      stageIds: ['poem_frontier_1', 'poem_frontier_2']
    },
    {
      id: 'song',
      title: '词园',
      emoji: '🪷',
      summary: '藕花深处，月下婵娟。',
      stageIds: ['poem_song_1', 'poem_song_2', 'poem_opt_friend', 'poem_song_3']
    },
    {
      id: 'fusion',
      title: '诗画山河',
      emoji: '🗺️',
      summary: '把诗、地理、音乐和颜色放进同一幅画。',
      stageIds: ['poem_fusion_1', 'poem_fusion_2', 'poem_opt_map', 'poem_fusion_3']
    },
    {
      id: 'boss',
      title: '飞花台',
      emoji: '🎋',
      summary: '在飞花令里把学过的诗接起来。',
      stageIds: ['poem_boss_1', 'poem_boss_3', 'poem_boss_2', 'poem_boss_4', 'poem_opt_family', 'poem_opt_season']
    }
  ],
  stages: [
    /* ---------- 诗门 ---------- */
    {
      id: 'poem_open_1',
      chapterId: 'open',
      title: '咏鹅',
      emoji: '🦢',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '把咏鹅的四句放回卷轴，让白鹅唱起来。',
      collectibleId: 'poem_yong_e',
      game: {
        template: 'assemble',
        skin: 'ink',
        taskCard: '四块诗碑散在池塘边，把它们按顺序排回卷轴。',
        hints: ['先看每块碑上的字。', '第一句在说鹅的样子。'],
        data: {
          poem: {
            title: '咏鹅',
            author: '骆宾王',
            lines: ['鹅，鹅，鹅', '曲项向天歌', '白毛浮绿水', '红掌拨清波']
          },
          slots: [
            { id: 's1', accept: 'p1' },
            { id: 's2', accept: 'p2' },
            { id: 's3', accept: 'p3' },
            { id: 's4', accept: 'p4' }
          ],
          pieces: [
            { id: 'p3', label: '白毛浮绿水', slot: 's3' },
            { id: 'p1', label: '鹅，鹅，鹅', slot: 's1' },
            { id: 'p4', label: '红掌拨清波', slot: 's4' },
            { id: 'p2', label: '曲项向天歌', slot: 's2' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'ink-glow' }
      }
    },
    {
      id: 'poem_open_2',
      chapterId: 'open',
      title: '静夜思',
      emoji: '🌕',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['art'],
      summary: '把四句诗里藏着的意象贴到月夜画面上。',
      work: { minImages: 1, requireHandEdit: true },
      collectibleId: 'poem_yueguang',
      game: {
        template: 'matchScene',
        skin: 'ink',
        taskCard: '月亮、霜光、小窗和故乡都藏在画面里，把诗句和它们牵起来。',
        hints: ['「床前明月光」写的是月光落在地上。', '最后一句在想家。'],
        data: {
          poem: {
            title: '静夜思',
            author: '李白',
            lines: ['床前明月光', '疑是地上霜', '举头望明月', '低头思故乡']
          },
          left: [
            { id: 'l1', label: '床前明月光' },
            { id: 'l2', label: '疑是地上霜' },
            { id: 'l3', label: '举头望明月' },
            { id: 'l4', label: '低头思故乡' }
          ],
          right: [
            { id: 'r1', label: '月光落在床前', emoji: '🌕' },
            { id: 'r2', label: '白霜铺在地上', emoji: '❄️' },
            { id: 'r3', label: '抬头看月亮', emoji: '🙂' },
            { id: 'r4', label: '远方的家', emoji: '🏡' }
          ],
          pairs: [
            { left: 'l1', right: 'r1' },
            { left: 'l2', right: 'r2' },
            { left: 'l3', right: 'r3' },
            { left: 'l4', right: 'r4' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'moon-glow' }
      }
    },
    {
      id: 'poem_open_3',
      chapterId: 'open',
      title: '春晓',
      emoji: '🌸',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      optional: true,
      summary: '把春天早晨的四句诗拼回诗碑。',
      collectibleId: 'poem_chunxiao',
      game: {
        template: 'assemble',
        skin: 'ink',
        taskCard: '春天早晨的诗碑被风吹散了，把四句诗按顺序拼回去。',
        hints: ['第一句说春天睡得正香。', '最后一句在数落下来的花。'],
        data: {
          poem: {
            title: '春晓',
            author: '孟浩然',
            lines: ['春眠不觉晓', '处处闻啼鸟', '夜来风雨声', '花落知多少']
          },
          slots: [
            { id: 's1', accept: 'p1' },
            { id: 's2', accept: 'p2' },
            { id: 's3', accept: 'p3' },
            { id: 's4', accept: 'p4' }
          ],
          pieces: [
            { id: 'p3', label: '夜来风雨声', slot: 's3' },
            { id: 'p1', label: '春眠不觉晓', slot: 's1' },
            { id: 'p4', label: '花落知多少', slot: 's4' },
            { id: 'p2', label: '处处闻啼鸟', slot: 's2' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'petal-storm' }
      }
    },

    /* ---------- 山水卷 ---------- */
    {
      id: 'poem_land_1',
      chapterId: 'land',
      title: '望庐山瀑布',
      emoji: '💦',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '把四块写着瀑布的碎片拼回原来的样子。',
      collectibleId: 'poem_pubu',
      game: {
        template: 'assemble',
        skin: 'ink',
        taskCard: '瀑布前的诗碑碎了，把四块诗按顺序拼回。',
        hints: ['第一句从远处的炊烟说起。', '最后一句说瀑布像银河。'],
        data: {
          poem: {
            title: '望庐山瀑布',
            author: '李白',
            lines: ['日照香炉生紫烟', '遥看瀑布挂前川', '飞流直下三千尺', '疑是银河落九天'],
            pinyin: { 看: 'kān' }
          },
          slots: [
            { id: 's1', accept: 'p1' },
            { id: 's2', accept: 'p2' },
            { id: 's3', accept: 'p3' },
            { id: 's4', accept: 'p4' }
          ],
          pieces: [
            { id: 'p2', label: '遥看瀑布挂前川', slot: 's2' },
            { id: 'p4', label: '疑是银河落九天', slot: 's4' },
            { id: 'p1', label: '日照香炉生紫烟', slot: 's1' },
            { id: 'p3', label: '飞流直下三千尺', slot: 's3' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'water-flow' }
      }
    },
    {
      id: 'poem_land_2',
      chapterId: 'land',
      title: '山行',
      emoji: '🍁',
      ageBands: [...ALL],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['chinese', 'geography'],
      summary: '给寒山、石径和霜叶画一幅秋山图。',
      work: { minImages: 1, requireHandEdit: true },
      collectibleId: 'poem_shuangye',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '这座山还空着，把石径、白云和枫叶放进去。',
        hints: ['石径从山脚往山上走。', '枫叶越往山顶越红。'],
        data: {
          poem: {
            title: '山行',
            author: '杜牧',
            lines: ['远上寒山石径斜', '白云生处有人家', '停车坐爱枫林晚', '霜叶红于二月花'],
            pinyin: { 斜: 'xiá' }
          },
          background: 'mountain',
          palette: ['#8c3b2e', '#c4633c', '#e8c07d', '#5b6b53', '#f3ead9'],
          stickers: ['🍁', '🏠', '☁️', '🛤️', '⛰️', '🦌'],
          minStrokes: 14
        },
        win: { type: 'artSaved' },
        fx: { success: 'ink-ripple' }
      }
    },
    {
      id: 'poem_opt_bird',
      chapterId: 'land',
      title: '鸟鸣涧',
      emoji: '🌙',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      optional: true,
      summary: '夜深人静，把山涧里的四句诗拼回月光下。',
      collectibleId: 'poem_niaoming',
      game: {
        template: 'assemble',
        skin: 'ink',
        taskCard: '春山的夜晚太安静了，把四句诗按顺序拼好，听听鸟鸣。',
        hints: ['第一句写人闲下来，桂花落下。', '月亮出来，惊动了山鸟。'],
        data: {
          poem: {
            title: '鸟鸣涧',
            author: '王维',
            lines: ['人闲桂花落', '夜静春山空', '月出惊山鸟', '时鸣春涧中']
          },
          slots: [
            { id: 's1', accept: 'p1' },
            { id: 's2', accept: 'p2' },
            { id: 's3', accept: 'p3' },
            { id: 's4', accept: 'p4' }
          ],
          pieces: [
            { id: 'p2', label: '夜静春山空', slot: 's2' },
            { id: 'p4', label: '时鸣春涧中', slot: 's4' },
            { id: 'p1', label: '人闲桂花落', slot: 's1' },
            { id: 'p3', label: '月出惊山鸟', slot: 's3' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'bird-song' }
      }
    },
    {
      id: 'poem_land_3',
      chapterId: 'land',
      title: '登鹳雀楼',
      emoji: '🏯',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography'],
      summary: '把登楼看到的和想到的排成一首诗。',
      collectibleId: 'poem_guanque',
      game: {
        template: 'sortLine',
        skin: 'ink',
        taskCard: '登楼看到的景色被打乱了，按诗句顺序排好。',
        hints: ['先写太阳落山、黄河入海。', '最后一句说想看得更远，就要再上一层楼。'],
        data: {
          poem: {
            title: '登鹳雀楼',
            author: '王之涣',
            lines: ['白日依山尽', '黄河入海流', '欲穷千里目', '更上一层楼']
          },
          cards: [
            { id: 'l1', label: '白日依山尽', emoji: '🌄' },
            { id: 'l2', label: '黄河入海流', emoji: '🌊' },
            { id: 'l3', label: '欲穷千里目', emoji: '👀' },
            { id: 'l4', label: '更上一层楼', emoji: '🪜' }
          ]
        },
        win: { type: 'allSorted' },
        fx: { success: 'sunset-glow' }
      }
    },
    {
      id: 'poem_land_4',
      chapterId: 'land',
      title: '江雪',
      emoji: '❄️',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '在雪江的画面里，把四句诗和它的意思连起来。',
      collectibleId: 'poem_jiangxue',
      game: {
        template: 'matchScene',
        skin: 'ink',
        taskCard: '江上一个人也没有，只有一条小船。把诗句和画面连起来。',
        hints: ['千山和万径都说没有人和鸟。', '最后一句在写老翁独自钓鱼。'],
        data: {
          poem: {
            title: '江雪',
            author: '柳宗元',
            lines: ['千山鸟飞绝', '万径人踪灭', '孤舟蓑笠翁', '独钓寒江雪']
          },
          left: [
            { id: 'j1', label: '千山鸟飞绝' },
            { id: 'j2', label: '万径人踪灭' },
            { id: 'j3', label: '孤舟蓑笠翁' },
            { id: 'j4', label: '独钓寒江雪' }
          ],
          right: [
            { id: 'jr1', label: '山里一只鸟也看不见', emoji: '🏔️' },
            { id: 'jr2', label: '所有小路都没有脚印', emoji: '🛤️' },
            { id: 'jr3', label: '一条小船，一个披蓑衣的老翁', emoji: '🛶' },
            { id: 'jr4', label: '独自在寒冷的江雪里钓鱼', emoji: '🎣' }
          ],
          pairs: [
            { left: 'j1', right: 'jr1' },
            { left: 'j2', right: 'jr2' },
            { left: 'j3', right: 'jr3' },
            { left: 'j4', right: 'jr4' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'snow-fall' }
      }
    },

    /* ---------- 思乡渡 ---------- */
    {
      id: 'poem_home_1',
      chapterId: 'home',
      title: '重阳登高',
      emoji: '🌾',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['social'],
      summary: '把重阳节要做的事按顺序排好。',
      collectibleId: 'poem_chongyang',
      game: {
        template: 'sortLine',
        skin: 'ink',
        taskCard: '重阳节到了，把要做的事从早到晚排成一串。',
        hints: ['先出门，才能登高。', '茱萸要插在身上。'],
        data: {
          poem: {
            title: '九月九日忆山东兄弟',
            author: '王维',
            lines: ['独在异乡为异客', '每逢佳节倍思亲', '遥知兄弟登高处', '遍插茱萸少一人'],
            pinyin: { 茱萸: 'zhū yú' }
          },
          cards: [
            { id: 'a', label: '出门赏秋', emoji: '🍂' },
            { id: 'b', label: '登上高处', emoji: '⛰️' },
            { id: 'c', label: '插上茱萸', emoji: '🌿' },
            { id: 'd', label: '想念家人', emoji: '💭' }
          ]
        },
        win: { type: 'allSorted' },
        fx: { success: 'ink-glow' }
      }
    },
    {
      id: 'poem_home_2',
      chapterId: 'home',
      title: '赠汪伦',
      emoji: '🛶',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '把送别场景里的对白牵起来。',
      collectibleId: 'poem_friend',
      game: {
        template: 'matchScene',
        skin: 'ink',
        taskCard: '李白上了船，汪伦在岸上来送他，把四句诗和它们写的画面连在一起。',
        hints: ['第一句从李白上船说起。', '最后一句说汪伦送我的情义比桃花潭还深。'],
        data: {
          poem: {
            title: '赠汪伦',
            author: '李白',
            lines: ['李白乘舟将欲行', '忽闻岸上踏歌声', '桃花潭水深千尺', '不及汪伦送我情']
          },
          left: [
            { id: 'l1', label: '李白乘舟将欲行' },
            { id: 'l2', label: '忽闻岸上踏歌声' },
            { id: 'l3', label: '桃花潭水深千尺' },
            { id: 'l4', label: '不及汪伦送我情' }
          ],
          right: [
            { id: 'r1', label: '小船刚刚要开', emoji: '⛵' },
            { id: 'r2', label: '岸边有人踏歌相送', emoji: '🎵' },
            { id: 'r3', label: '潭水深得看不见底', emoji: '🌊' },
            { id: 'r4', label: '朋友的情义', emoji: '🤝' }
          ],
          pairs: [
            { left: 'l1', right: 'r1' },
            { left: 'l2', right: 'r2' },
            { left: 'l3', right: 'r3' },
            { left: 'l4', right: 'r4' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'wave-gentle' }
      }
    },
    {
      id: 'poem_home_3',
      chapterId: 'home',
      title: '黄鹤楼送孟浩然',
      emoji: '🗼',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'geography',
      subjects: ['chinese'],
      summary: '在江面上铺一条帆影航线。',
      collectibleId: 'poem_sail',
      game: {
        template: 'pathPlan',
        skin: 'ink',
        taskCard: '孟浩然的船从黄鹤楼出发，帮李白在江面上铺一条能目送友人远去的路。',
        hints: ['起点在黄鹤楼。', '浪花太深的地方过不去。'],
        data: {
          poem: {
            title: '黄鹤楼送孟浩然之广陵',
            author: '李白',
            lines: ['故人西辞黄鹤楼', '烟花三月下扬州', '孤帆远影碧空尽', '唯见长江天际流']
          },
          grid: {
            cols: 6,
            rows: 5,
            start: 5,
            end: 29,
            blocked: [7, 8, 12, 13, 19, 24],
            danger: [14, 20]
          }
        },
        win: { type: 'pathConnected' },
        fx: { success: 'water-flow' }
      }
    },
    {
      id: 'poem_home_4',
      chapterId: 'home',
      title: '枫桥夜泊',
      emoji: '🔔',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '在姑苏城外的夜色里，找出诗里的五样东西。',
      collectibleId: 'poem_fengqiao',
      game: {
        template: 'findHidden',
        skin: 'ink',
        taskCard: '夜泊枫桥，诗里的景物藏在画面里，把它们都找出来。',
        hints: ['天上、树上、水上、岸上各有一处。', '最后一样是半夜响起的钟声。'],
        data: {
          poem: {
            title: '枫桥夜泊',
            author: '张继',
            lines: ['月落乌啼霜满天', '江枫渔火对愁眠', '姑苏城外寒山寺', '夜半钟声到客船']
          },
          hotspots: [
            { id: 'h1', label: '月落', x: 18, y: 20, r: 7 },
            { id: 'h2', label: '乌啼', x: 38, y: 34, r: 7 },
            { id: 'h3', label: '渔火', x: 63, y: 62, r: 7 },
            { id: 'h4', label: '寒山寺', x: 82, y: 38, r: 8 },
            { id: 'h5', label: '客船', x: 30, y: 76, r: 8 }
          ],
          targetCount: 5
        },
        win: { type: 'allFound' },
        fx: { success: 'bell-ripple' }
      }
    },
    {
      id: 'poem_home_5',
      chapterId: 'home',
      title: '游子吟',
      emoji: '🧵',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '把母亲的动作和游子的心事分开，读懂临行前的牵挂。',
      collectibleId: 'poem_youzi',
      game: {
        template: 'groupBoard',
        skin: 'ink',
        taskCard: '读一读《游子吟》，把六句诗分成「母亲的动作」和「游子的感恩」。',
        hints: ['缝衣服、担心晚归，都是母亲。', '小草和春光，是游子的比喻。'],
        data: {
          poem: {
            title: '游子吟',
            author: '孟郊',
            lines: ['慈母手中线', '游子身上衣', '临行密密缝', '意恐迟迟归', '谁言寸草心', '报得三春晖']
          },
          groups: [
            { id: 'mother', label: '母亲的动作', emoji: '🧵' },
            { id: 'heart', label: '游子的感恩', emoji: '💗' }
          ],
          cards: [
            { id: 'y1', label: '慈母手中线', emoji: '🧵', group: 'mother' },
            { id: 'y2', label: '游子身上衣', emoji: '👕', group: 'heart' },
            { id: 'y3', label: '临行密密缝', emoji: '🪡', group: 'mother' },
            { id: 'y4', label: '意恐迟迟归', emoji: '😔', group: 'mother' },
            { id: 'y5', label: '谁言寸草心', emoji: '🌱', group: 'heart' },
            { id: 'y6', label: '报得三春晖', emoji: '☀️', group: 'heart' }
          ]
        },
        win: { type: 'allGrouped' },
        fx: { success: 'thread-glow' }
      }
    },

    /* ---------- 家国关 ---------- */
    {
      id: 'poem_frontier_1',
      chapterId: 'frontier',
      title: '出塞',
      emoji: '🪘',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['music', 'history'],
      summary: '在鼓声里接过边关的四句诗。',
      collectibleId: 'poem_bian_guan',
      game: {
        template: 'rhythmTap',
        skin: 'ink',
        taskCard: '边关的鼓响了，把四句诗按顺序接起来。',
        hints: ['第一句从月亮和边关说起。', '最后一句在盼将军。'],
        data: {
          poem: {
            title: '出塞',
            author: '王昌龄',
            lines: ['秦时明月汉时关', '万里长征人未还', '但使龙城飞将在', '不教胡马度阴山'],
            pinyin: { 还: 'huán', 教: 'jiào' }
          },
          bpm: 96,
          sequence: ['秦时明月汉时关', '万里长征人未还', '但使龙城飞将在', '不教胡马度阴山']
        },
        win: { type: 'comboReached', value: 4 },
        fx: { success: 'drum-glow' }
      }
    },
    {
      id: 'poem_frontier_2',
      chapterId: 'frontier',
      title: '凉州词',
      emoji: '🐎',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography', 'music'],
      summary: '跟着羌笛的节拍，把边关的四句诗一句句点亮。',
      collectibleId: 'poem_liangzhou',
      game: {
        template: 'rhythmTap',
        skin: 'ink',
        taskCard: '边关的羌笛响起来了，按诗句顺序一句句点下去。',
        hints: ['先写黄河和孤城。', '最后一句说春风吹不到玉门关。'],
        data: {
          poem: {
            title: '凉州词',
            author: '王之涣',
            lines: ['黄河远上白云间', '一片孤城万仞山', '羌笛何须怨杨柳', '春风不度玉门关']
          },
          bpm: 92,
          sequence: ['黄河远上白云间', '一片孤城万仞山', '羌笛何须怨杨柳', '春风不度玉门关']
        },
        win: { type: 'comboReached', value: 4 },
        fx: { success: 'flute-glow' }
      }
    },

    /* ---------- 词园 ---------- */
    {
      id: 'poem_song_1',
      chapterId: 'song',
      title: '如梦令',
      emoji: '🪷',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography'],
      summary: '在藕花深处找出李清照写过的景物。',
      collectibleId: 'poem_lotus',
      game: {
        template: 'findHidden',
        skin: 'ink',
        taskCard: '词人划着小船进了藕花深处，找找她身边有哪些景物。',
        hints: ['看看画面里有花、有鸟、有船。', '「争渡」就是划船划得快。'],
        data: {
          poem: {
            title: '如梦令',
            author: '李清照',
            lines: ['常记溪亭日暮', '沉醉不知归路', '兴尽晚回舟', '误入藕花深处', '争渡', '争渡', '惊起一滩鸥鹭']
          },
          targetCount: 5,
          hotspots: [
            { id: 'boat', label: '回舟', x: 42, y: 58, r: 10 },
            { id: 'lotus', label: '藕花', x: 72, y: 30, r: 9 },
            { id: 'river', label: '溪亭', x: 22, y: 38, r: 10 },
            { id: 'bird', label: '鸥鹭', x: 64, y: 16, r: 9 },
            { id: 'sunset', label: '日暮', x: 80, y: 72, r: 10 }
          ]
        },
        win: { type: 'allFound', value: 5 },
        fx: { success: 'lotus-bloom' }
      }
    },
    {
      id: 'poem_song_2',
      chapterId: 'song',
      title: '水调歌头',
      emoji: '🌗',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'gameWork',
      primarySubject: 'science',
      subjects: ['chinese', 'math'],
      summary: '调出最圆的月亮，给家人录一段朗读卡。',
      work: { minImages: 1, requireHandEdit: false },
      collectibleId: 'poem_moon_full',
      game: {
        template: 'simulate',
        skin: 'ink',
        taskCard: '转动月相盘，让月亮变成最圆的样子。',
        hints: ['一个月大约三十天。', '月亮在中间那几天最圆。'],
        data: {
          sim: 'moonPhase',
          poem: {
            title: '水调歌头',
            author: '苏轼',
            lines: ['明月几时有', '把酒问青天', '不知天上宫阙', '今夕是何年', '但愿人长久', '千里共婵娟'],
            hint: '「婵娟」就是月亮，这里是诗人对弟弟的祝福。'
          },
          controls: [{ id: 'day', label: '日子', min: 0, max: 29, step: 1, value: 0, unit: '日' }],
          target: { day: [14, 16] }
        },
        win: { type: 'targetReached' },
        fx: { success: 'moon-full' }
      }
    },
    {
      id: 'poem_song_3',
      chapterId: 'song',
      title: '忆江南',
      emoji: '🌿',
      ageBands: [...MIDDLE_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography'],
      summary: '把江南的春色按词句顺序拼回画卷。',
      collectibleId: 'poem_yijiangnan',
      game: {
        template: 'assemble',
        skin: 'ink',
        taskCard: '江南的春色被剪成了五块，按《忆江南》的顺序拼回来。',
        hints: ['开头先说江南好。', '最后一句是反问：能不忆江南？'],
        data: {
          poem: {
            title: '忆江南',
            author: '白居易',
            lines: ['江南好', '风景旧曾谙', '日出江花红胜火', '春来江水绿如蓝', '能不忆江南'],
            pinyin: { 谙: 'ān' }
          },
          slots: [
            { id: 's1', accept: 'p1' },
            { id: 's2', accept: 'p2' },
            { id: 's3', accept: 'p3' },
            { id: 's4', accept: 'p4' },
            { id: 's5', accept: 'p5' }
          ],
          pieces: [
            { id: 'p4', label: '春来江水绿如蓝', slot: 's4' },
            { id: 'p2', label: '风景旧曾谙', slot: 's2' },
            { id: 'p5', label: '能不忆江南', slot: 's5' },
            { id: 'p1', label: '江南好', slot: 's1' },
            { id: 'p3', label: '日出江花红胜火', slot: 's3' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'river-glow' }
      }
    },

    /* ---------- 诗画山河 ---------- */
    {
      id: 'poem_fusion_1',
      chapterId: 'fusion',
      title: '诗词地图',
      emoji: '🗺️',
      ageBands: [...UPPER_UP],
      kind: 'fusion',
      verify: 'game',
      primarySubject: 'geography',
      subjects: ['chinese', 'history'],
      summary: '把诗人与他们的山水放回地图上。',
      collectibleId: 'poem_he_shan_1',
      coPlay: '和孩子一起找找：我们住的地方，古代诗人写过吗？',
      game: {
        template: 'buildMap',
        skin: 'ink',
        taskCard: '把五位诗人和他们写的地方放到地图上对的位置。',
        hints: ['李白写过庐山瀑布。', '苏轼写过西湖。'],
        data: {
          cells: 9,
          pieces: [
            { id: 'libai', label: '李白 · 庐山瀑布', emoji: '💦', slot: 'c5' },
            { id: 'wangwei', label: '王维 · 重阳', emoji: '🌾', slot: 'c2' },
            { id: 'zhangji', label: '张继 · 枫桥', emoji: '🛶', slot: 'c7' },
            { id: 'wangchangling', label: '王昌龄 · 边关', emoji: '🏯', slot: 'c1' },
            { id: 'sushi', label: '苏轼 · 西湖', emoji: '🪷', slot: 'c8' }
          ],
          slots: [
            { id: 'c1', accept: 'wangchangling', label: '北方边关' },
            { id: 'c2', accept: 'wangwei', label: '长安' },
            { id: 'c5', accept: 'libai', label: '庐山' },
            { id: 'c7', accept: 'zhangji', label: '姑苏' },
            { id: 'c8', accept: 'sushi', label: '西湖' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'map-glow' }
      }
    },
    {
      id: 'poem_fusion_2',
      chapterId: 'fusion',
      title: '诗画山河图',
      emoji: '🖌️',
      ageBands: [...UPPER_UP],
      kind: 'fusion',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['chinese', 'geography', 'music'],
      summary: '把诗句、山河与颜色合成一张海报。',
      work: { minImages: 1, requireHandEdit: true },
      coPlay: '请孩子讲讲：为什么这座山用这个颜色？',
      collectibleId: 'poem_he_shan_2',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '卷轴已经铺开，把山水、诗句和印章放进去。',
        hints: ['先放远山，再放近水。', '诗句可以用贴纸盖上去。'],
        data: {
          poem: {
            title: '望岳',
            author: '杜甫',
            lines: ['会当凌绝顶', '一览众山小'],
            hint: '站得越高，看到的山越小。'
          },
          background: 'scroll',
          palette: ['#2f4858', '#5c7a6b', '#c8b48a', '#8c3b2e', '#f4efe4'],
          stickers: ['⛰️', '🌊', '🌕', '🖌️', '🪶', '🎐'],
          minStrokes: 16
        },
        win: { type: 'artSaved' },
        fx: { success: 'scroll-open' }
      }
    },
    {
      id: 'poem_fusion_3',
      chapterId: 'fusion',
      title: '题西林壁',
      emoji: '🏔️',
      ageBands: [...UPPER_UP],
      kind: 'fusion',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography'],
      summary: '从不同角度看庐山，把诗句放到对应的观察点。',
      collectibleId: 'poem_xilin',
      game: {
        template: 'buildMap',
        skin: 'ink',
        taskCard: '把四个观察点和诗句放到庐山地图上，看看为什么「不识真面目」。',
        hints: ['正面看是岭，侧面看是峰。', '站在山里，反而看不清整座山。'],
        data: {
          poem: {
            title: '题西林壁',
            author: '苏轼',
            lines: ['横看成岭侧成峰', '远近高低各不同', '不识庐山真面目', '只缘身在此山中']
          },
          cells: 9,
          slots: [
            { id: 'c2', accept: 'x1', label: '正面看' },
            { id: 'c4', accept: 'x2', label: '侧面看' },
            { id: 'c6', accept: 'x3', label: '远处看' },
            { id: 'c8', accept: 'x4', label: '山外想' },
            { id: 'c5', accept: 'x5', label: '山中看' }
          ],
          pieces: [
            { id: 'x1', label: '横看成岭', emoji: '🌄', slot: 'c2' },
            { id: 'x2', label: '侧成峰', emoji: '⛰️', slot: 'c4' },
            { id: 'x3', label: '远近高低各不同', emoji: '🌫️', slot: 'c6' },
            { id: 'x4', label: '不识庐山真面目', emoji: '🧐', slot: 'c8' },
            { id: 'x5', label: '只缘身在此山中', emoji: '🥾', slot: 'c5' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'mountain-view' }
      }
    },

    /* ---------- 飞花台 ---------- */
    {
      id: 'poem_boss_1',
      chapterId: 'boss',
      title: '飞花令 · 月',
      emoji: '🌸',
      ageBands: [...ALL],
      kind: 'boss',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['music'],
      summary: '带「月」字的诗句，一句接一句。',
      collectibleId: 'poem_fei_hua',
      game: {
        template: 'rhythmTap',
        skin: 'ink',
        taskCard: '花瓣落下时，按顺序接住带「月」字的诗句。',
        hints: ['四句都写过月亮。', '点错一片花瓣，花瓣会重新飘一次。'],
        data: {
          bpm: 100,
          sequence: ['床前明月光', '月落乌啼霜满天', '秦时明月汉时关', '举头望明月'],
          poem: {
            title: '飞花令 · 月',
            author: '古诗集句',
            lines: ['床前明月光', '月落乌啼霜满天', '秦时明月汉时关', '举头望明月']
          }
        },
        win: { type: 'comboReached', value: 4 },
        fx: { success: 'petal-storm' }
      }
    },
    {
      id: 'poem_boss_3',
      chapterId: 'boss',
      title: '村居',
      emoji: '🪁',
      ageBands: [...ALL],
      kind: 'boss',
      verify: 'game',
      primarySubject: 'chinese',
      summary: '把春天村居的四句诗和画面连起来。',
      collectibleId: 'poem_cunju',
      game: {
        template: 'matchScene',
        skin: 'ink',
        taskCard: '春天的村口很热闹，把诗句和对应的画面连起来。',
        hints: ['第一句写草长、莺飞。', '最后一句在放风筝。'],
        data: {
          poem: {
            title: '村居',
            author: '高鼎',
            lines: ['草长莺飞二月天', '拂堤杨柳醉春烟', '儿童散学归来早', '忙趁东风放纸鸢'],
            pinyin: { 长: 'zhǎng' }
          },
          left: [
            { id: 'c1', label: '草长莺飞二月天' },
            { id: 'c2', label: '拂堤杨柳醉春烟' },
            { id: 'c3', label: '儿童散学归来早' },
            { id: 'c4', label: '忙趁东风放纸鸢' }
          ],
          right: [
            { id: 'cr1', label: '二月里青草生长，黄莺飞来飞去', emoji: '🌱' },
            { id: 'cr2', label: '杨柳拂着堤岸，像醉在春雾里', emoji: '🌿' },
            { id: 'cr3', label: '孩子们放学早早回家', emoji: '🎒' },
            { id: 'cr4', label: '趁着东风把风筝放上天', emoji: '🪁' }
          ],
          pairs: [
            { left: 'c1', right: 'cr1' },
            { left: 'c2', right: 'cr2' },
            { left: 'c3', right: 'cr3' },
            { left: 'c4', right: 'cr4' }
          ]
        },
        win: { type: 'allMatched' },
        fx: { success: 'kite-rise' }
      }
    },
    {
      id: 'poem_boss_2',
      chapterId: 'boss',
      title: '我的朗诵会',
      emoji: '🎤',
      ageBands: [...UPPER_UP],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['art', 'music'],
      summary: '做一张属于自己的朗诵会纪念卡。',
      work: { minImages: 1, requireHandEdit: true },
      coPlay: '把孩子的朗诵卡摆在家里显眼的位置，问问家人最喜欢哪一句。',
      collectibleId: 'poem_shihui',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '选一首你最喜欢的诗，把它做成一张可以送给家人的朗诵会纪念卡。',
        hints: ['可以只贴几个字，也可以画一幅小画。'],
        data: {
          poem: {
            title: '选一首你喜欢的诗',
            author: '你',
            lines: ['写上你最想和家人分享的那句']
          },
          background: 'paper',
          palette: ['#3f3a33', '#8c3b2e', '#d9a441', '#7fb3a6', '#f6f1e4'],
          stickers: ['🎤', '📜', '🏮', '💌', '🖌️', '🌸'],
          minStrokes: 10
        },
        win: { type: 'artSaved' },
        fx: { success: 'scroll-open' }
      }
    },
    {
      id: 'poem_boss_4',
      chapterId: 'boss',
      title: '竹石',
      emoji: '🎋',
      ageBands: [...UPPER_UP],
      kind: 'boss',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['art'],
      summary: '画一株从岩石里长出来的竹子，读懂「坚劲」的力量。',
      work: { minImages: 1, requireHandEdit: true },
      coPlay: '请孩子讲讲：竹子为什么能在石头缝里站得这么稳？',
      collectibleId: 'poem_zhushi',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '在岩石上画一株竹子，把「千磨万击还坚劲」画出来。',
        hints: ['竹竿一节一节往上长。', '根要扎进石头缝里。'],
        data: {
          poem: {
            title: '竹石',
            author: '郑燮',
            lines: ['咬定青山不放松', '立根原在破岩中', '千磨万击还坚劲', '任尔东西南北风'],
            pinyin: { 劲: 'jìng', 还: 'hái' }
          },
          background: 'mountain',
          palette: ['#2f4858', '#5c7a6b', '#8c3b2e', '#d9a441', '#f4efe4'],
          stickers: ['🎋', '🪨', '🌬️', '🌿', '🖌️', '🖋️'],
          minStrokes: 14
        },
        win: { type: 'artSaved' },
        fx: { success: 'bamboo-glow' }
      }
    },

    /* ---------- 支线 ---------- */
    {
      id: 'poem_opt_draw',
      chapterId: 'land',
      title: '诗中有画',
      emoji: '🖼️',
      ageBands: [...MIDDLE_UP],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'art',
      subjects: ['chinese'],
      optional: true,
      requires: ['poem_land_1'],
      summary: '自选一首古诗，把它的画面画成一张画笺。',
      work: { minImages: 1, requireHandEdit: true },
      collectibleId: 'poem_hua_jian',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '选一首你喜欢的诗，把它的画面画下来。',
        hints: ['先想主色，再放最显眼的东西。'],
        data: {
          poem: {
            title: '自己选一首',
            author: '小诗人',
            lines: ['把你喜欢的诗句写进画里']
          },
          background: 'scroll',
          palette: ['#2f4858', '#7fb3a6', '#e07a5f', '#d9a441', '#f6f1e4'],
          stickers: ['🌕', '🌸', '🦢', '⛰️', '🌿', '🖌️'],
          minStrokes: 10
        },
        win: { type: 'artSaved' },
        fx: { success: 'ink-ripple' }
      }
    },
    {
      id: 'poem_opt_letter',
      chapterId: 'home',
      title: '给诗人写信',
      emoji: '💌',
      ageBands: [...MIDDLE_UP],
      kind: 'project',
      verify: 'gameWork',
      primarySubject: 'chinese',
      subjects: ['art'],
      optional: true,
      requires: ['poem_home_1'],
      summary: '拼贴一封写给诗人的短信。',
      work: { minImages: 1, requireHandEdit: true },
      collectibleId: 'poem_xin_jian',
      game: {
        template: 'puzzleArt',
        skin: 'ink',
        taskCard: '王维写重阳那天想起了弟弟，给他写一封你想说的话。',
        hints: ['可以只贴几个字，也可以画一朵花。'],
        data: {
          poem: {
            title: '给王维写封信',
            author: '你',
            lines: ['你写的那句诗，我也想家了']
          },
          background: 'paper',
          palette: ['#3f3a33', '#8c3b2e', '#d9a441', '#7fb3a6', '#f6f1e4'],
          stickers: ['🌾', '🍂', '🏮', '💌', '🖌️', '✉️'],
          minStrokes: 8
        },
        win: { type: 'artSaved' },
        fx: { success: 'ink-ripple' }
      }
    },
    {
      id: 'poem_opt_friend',
      chapterId: 'song',
      title: '诗人朋友圈',
      emoji: '📱',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['history'],
      optional: true,
      requires: ['poem_song_1'],
      summary: '把诗句拖进对应诗人的朋友圈。',
      collectibleId: 'poem_shi_ren_zhang',
      game: {
        template: 'groupBoard',
        skin: 'ink',
        taskCard: '把诗句拖进写它的那位诗人的朋友圈里。',
        hints: ['「大江东去」是苏轼写的。', '「昨夜西风凋碧树」是晏殊。'],
        data: {
          groups: [
            { id: 'libai', label: '李白', emoji: '🥂' },
            { id: 'dufu', label: '杜甫', emoji: '🍶' },
            { id: 'sushi', label: '苏轼', emoji: '🫖' }
          ],
          cards: [
            { id: 'c1', group: 'libai', label: '床前明月光' },
            { id: 'c2', group: 'libai', label: '飞流直下三千尺' },
            { id: 'c3', group: 'dufu', label: '会当凌绝顶' },
            { id: 'c4', group: 'dufu', label: '安得广厦千万间' },
            { id: 'c5', group: 'sushi', label: '但愿人长久' },
            { id: 'c6', group: 'sushi', label: '大江东去' }
          ]
        },
        win: { type: 'allGrouped' },
        fx: { success: 'card-stack' }
      }
    },
    {
      id: 'poem_opt_map',
      chapterId: 'fusion',
      title: '再放三位诗人',
      emoji: '🧭',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'geography',
      subjects: ['chinese', 'history'],
      optional: true,
      requires: ['poem_fusion_1'],
      summary: '把另外三位诗人送回他们写下名句的地方。',
      collectibleId: 'poem_shi_ren_tu',
      game: {
        template: 'buildMap',
        skin: 'ink',
        taskCard: '把杜甫、孟浩然和苏轼送回他们的山水。',
        hints: ['杜甫在泰山写下《望岳》。', '苏轼在西湖写下《饮湖上初晴后雨》。'],
        data: {
          cells: 9,
          pieces: [
            { id: 'dufu', label: '杜甫 · 泰山', emoji: '⛰️', slot: 'c3' },
            { id: 'meng', label: '孟浩然 · 春晓', emoji: '🌸', slot: 'c6' },
            { id: 'su', label: '苏轼 · 西湖', emoji: '🪷', slot: 'c9' }
          ],
          slots: [
            { id: 'c3', accept: 'dufu', label: '泰山' },
            { id: 'c6', accept: 'meng', label: '襄阳' },
            { id: 'c9', accept: 'su', label: '西湖' }
          ]
        },
        win: { type: 'allPlaced' },
        fx: { success: 'map-glow' }
      }
    },
    {
      id: 'poem_opt_family',
      chapterId: 'boss',
      title: '家庭飞花令',
      emoji: '👨‍👩‍👧',
      ageBands: [...ALL],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['music', 'social'],
      optional: true,
      requires: ['poem_boss_1'],
      summary: '和家人轮流接带「花」字的诗句。',
      collectibleId: 'poem_family_sticker',
      game: {
        template: 'rhythmTap',
        skin: 'ink',
        taskCard: '花瓣落下时，按顺序点出带「花」字的诗句。',
        hints: ['四句里都有花字。'],
        data: {
          bpm: 92,
          sequence: ['花落知多少', '花自飘零水自流', '花开堪折直须折', '人面不知何处去，桃花依旧笑春风'],
          poem: {
            title: '飞花令 · 花',
            author: '古诗集句',
            lines: ['花落知多少', '花自飘零水自流', '花开堪折直须折', '桃花依旧笑春风']
          }
        },
        win: { type: 'comboReached', value: 4 },
        fx: { success: 'petal-storm' }
      }
    },
    {
      id: 'poem_opt_season',
      chapterId: 'boss',
      title: '季节诗',
      emoji: '🍂',
      ageBands: [...UPPER_UP],
      kind: 'game',
      verify: 'game',
      primarySubject: 'chinese',
      subjects: ['geography'],
      optional: true,
      requires: ['poem_boss_1'],
      summary: '在四季画面里找出写该季节的诗句。',
      collectibleId: 'poem_season_poem',
      game: {
        template: 'findHidden',
        skin: 'ink',
        taskCard: '秋天的画面里藏着写它的诗句，点一点把它们找出来。',
        hints: ['和菊花、枫叶、月亮有关的，都可能是秋天。'],
        data: {
          poem: {
            title: '秋天的诗',
            author: '古诗集句',
            lines: ['空山新雨后', '停车坐爱枫林晚', '人闲桂花落', '今夜月明人尽望']
          },
          targetCount: 4,
          hotspots: [
            { id: 'mountain', label: '空山', x: 28, y: 32, r: 10 },
            { id: 'maple', label: '枫林', x: 62, y: 54, r: 10 },
            { id: 'flower', label: '桂花', x: 42, y: 74, r: 10 },
            { id: 'moon', label: '明月', x: 78, y: 22, r: 10 }
          ]
        },
        win: { type: 'allFound', value: 4 },
        fx: { success: 'leaf-fall' }
      }
    },

    /* ---------- 小学 1–6 年级诗库（自动同步自故事猫） ---------- */
    ...PRIMARY_LIBRARY_STAGES
  ],
  titles: [
    {
      id: 'poem_title_1',
      name: '初入诗门',
      emoji: '🚪',
      description: '完成 2 关，推开诗门',
      condition: { type: 'stageCount', value: 2 }
    },
    {
      id: 'poem_title_2',
      name: '小诗童',
      emoji: '🪶',
      description: '完成 5 关，能背会读',
      condition: { type: 'stageCount', value: 5 }
    },
    {
      id: 'poem_title_3',
      name: '山水行者',
      emoji: '⛰️',
      description: '走完山水卷',
      condition: { type: 'chapterDone', chapterId: 'land' }
    },
    {
      id: 'poem_title_4',
      name: '思乡人',
      emoji: '🌙',
      description: '走完思乡渡',
      condition: { type: 'chapterDone', chapterId: 'home' }
    },
    {
      id: 'poem_title_5',
      name: '山河画师',
      emoji: '🖌️',
      description: '完成诗画山河融合章',
      condition: { type: 'fusionDone' }
    },
    {
      id: 'poem_title_6',
      name: '诗境旅人',
      emoji: '📜',
      description: '完成整首古诗词史诗',
      condition: { type: 'epicDone' }
    }
  ]
}

export default poetryPack
