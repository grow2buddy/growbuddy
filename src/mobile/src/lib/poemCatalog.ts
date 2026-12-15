/**
 * 手机 / 平板「古诗背诵」内置诗单。
 *
 * 桌面端史诗里有 275 首水墨诗关，手机端这里先放各学段最常考的 30 首，
 * 保证离线也能选诗、脱稿背、自动评分；后续可改成跟着史诗进度同步。
 */

export type PoemBand = 'lower' | 'middle' | 'upper'

export interface MobilePoem {
  id: string
  title: string
  author: string
  dynasty: string
  band: PoemBand
  /** 一句一句排，背诵时不显示，只用于评测原文与「提示首句」 */
  lines: string[]
  /** 忘词时给的第一句提示 */
  hint: string
  /**
   * 异读字读音：同一个字在别的诗里读法不同（还 hái / huán），
   * 所以按诗登记，背诵前给孩子看一眼，免得引擎判错、家长也糊涂。
   */
  pinyin?: Record<string, string>
}

export const POEM_BAND_LABEL: Record<PoemBand, string> = {
  lower: '低年级',
  middle: '中年级',
  upper: '高年级'
}

export const MOBILE_POEMS: MobilePoem[] = [
  {
    id: 'jingyesi',
    title: '静夜思',
    author: '李白',
    dynasty: '唐',
    band: 'lower',
    lines: ['床前明月光，', '疑是地上霜。', '举头望明月，', '低头思故乡。'],
    hint: '床前明月光'
  },
  {
    id: 'yonge',
    title: '咏鹅',
    author: '骆宾王',
    dynasty: '唐',
    band: 'lower',
    lines: ['鹅，鹅，鹅，', '曲项向天歌。', '白毛浮绿水，', '红掌拨清波。'],
    hint: '鹅，鹅，鹅'
  },
  {
    id: 'chunxiao',
    title: '春晓',
    author: '孟浩然',
    dynasty: '唐',
    band: 'lower',
    lines: ['春眠不觉晓，', '处处闻啼鸟。', '夜来风雨声，', '花落知多少。'],
    hint: '春眠不觉晓'
  },
  {
    id: 'minnong',
    title: '悯农（其二）',
    author: '李绅',
    dynasty: '唐',
    band: 'lower',
    lines: ['锄禾日当午，', '汗滴禾下土。', '谁知盘中餐，', '粒粒皆辛苦。'],
    hint: '锄禾日当午'
  },
  {
    id: 'dengguanquelou',
    title: '登鹳雀楼',
    author: '王之涣',
    dynasty: '唐',
    band: 'lower',
    lines: ['白日依山尽，', '黄河入海流。', '欲穷千里目，', '更上一层楼。'],
    hint: '白日依山尽'
  },
  {
    id: 'jiangxue',
    title: '江雪',
    author: '柳宗元',
    dynasty: '唐',
    band: 'lower',
    lines: ['千山鸟飞绝，', '万径人踪灭。', '孤舟蓑笠翁，', '独钓寒江雪。'],
    hint: '千山鸟飞绝'
  },
  {
    id: 'chishang',
    title: '池上',
    author: '白居易',
    dynasty: '唐',
    band: 'lower',
    lines: ['小娃撑小艇，', '偷采白莲回。', '不解藏踪迹，', '浮萍一道开。'],
    hint: '小娃撑小艇'
  },
  {
    id: 'xiaochi',
    title: '小池',
    author: '杨万里',
    dynasty: '宋',
    band: 'lower',
    lines: ['泉眼无声惜细流，', '树阴照水爱晴柔。', '小荷才露尖尖角，', '早有蜻蜓立上头。'],
    hint: '泉眼无声惜细流'
  },
  {
    id: 'hua',
    title: '画',
    author: '王维',
    dynasty: '唐',
    band: 'lower',
    lines: ['远看山有色，', '近听水无声。', '春去花还在，', '人来鸟不惊。'],
    hint: '远看山有色'
  },
  {
    id: 'cunju',
    title: '村居',
    author: '高鼎',
    dynasty: '清',
    band: 'lower',
    lines: ['草长莺飞二月天，', '拂堤杨柳醉春烟。', '儿童散学归来早，', '忙趁东风放纸鸢。'],
    hint: '草长莺飞二月天',
    pinyin: { 长: 'zhǎng' }
  },
  {
    id: 'wanglushanpubu',
    title: '望庐山瀑布',
    author: '李白',
    dynasty: '唐',
    band: 'middle',
    lines: ['日照香炉生紫烟，', '遥看瀑布挂前川。', '飞流直下三千尺，', '疑是银河落九天。'],
    hint: '日照香炉生紫烟',
    pinyin: { 看: 'kān' }
  },
  {
    id: 'jueju',
    title: '绝句',
    author: '杜甫',
    dynasty: '唐',
    band: 'middle',
    lines: ['两个黄鹂鸣翠柳，', '一行白鹭上青天。', '窗含西岭千秋雪，', '门泊东吴万里船。'],
    hint: '两个黄鹂鸣翠柳'
  },
  {
    id: 'zaofabaidicheng',
    title: '早发白帝城',
    author: '李白',
    dynasty: '唐',
    band: 'middle',
    lines: ['朝辞白帝彩云间，', '千里江陵一日还。', '两岸猿声啼不住，', '轻舟已过万重山。'],
    hint: '朝辞白帝彩云间',
    pinyin: { 还: 'huán' }
  },
  {
    id: 'shanxing',
    title: '山行',
    author: '杜牧',
    dynasty: '唐',
    band: 'middle',
    lines: ['远上寒山石径斜，', '白云生处有人家。', '停车坐爱枫林晚，', '霜叶红于二月花。'],
    hint: '远上寒山石径斜',
    pinyin: { 斜: 'xiá' }
  },
  {
    id: 'zengwanglun',
    title: '赠汪伦',
    author: '李白',
    dynasty: '唐',
    band: 'middle',
    lines: ['李白乘舟将欲行，', '忽闻岸上踏歌声。', '桃花潭水深千尺，', '不及汪伦送我情。'],
    hint: '李白乘舟将欲行'
  },
  {
    id: 'huanghelou',
    title: '黄鹤楼送孟浩然之广陵',
    author: '李白',
    dynasty: '唐',
    band: 'middle',
    lines: ['故人西辞黄鹤楼，', '烟花三月下扬州。', '孤帆远影碧空尽，', '唯见长江天际流。'],
    hint: '故人西辞黄鹤楼'
  },
  {
    id: 'tixilinbi',
    title: '题西林壁',
    author: '苏轼',
    dynasty: '宋',
    band: 'middle',
    lines: ['横看成岭侧成峰，', '远近高低各不同。', '不识庐山真面目，', '只缘身在此山中。'],
    hint: '横看成岭侧成峰'
  },
  {
    id: 'youzijin',
    title: '游子吟',
    author: '孟郊',
    dynasty: '唐',
    band: 'middle',
    lines: ['慈母手中线，', '游子身上衣。', '临行密密缝，', '意恐迟迟归。', '谁言寸草心，', '报得三春晖。'],
    hint: '慈母手中线'
  },
  {
    id: 'jiuyuejiuri',
    title: '九月九日忆山东兄弟',
    author: '王维',
    dynasty: '唐',
    band: 'middle',
    lines: ['独在异乡为异客，', '每逢佳节倍思亲。', '遥知兄弟登高处，', '遍插茱萸少一人。'],
    hint: '独在异乡为异客',
    pinyin: { 为: 'wéi' }
  },
  {
    id: 'wangtianmenshan',
    title: '望天门山',
    author: '李白',
    dynasty: '唐',
    band: 'middle',
    lines: ['天门中断楚江开，', '碧水东流至此回。', '两岸青山相对出，', '孤帆一片日边来。'],
    hint: '天门中断楚江开'
  },
  {
    id: 'wangdongting',
    title: '望洞庭',
    author: '刘禹锡',
    dynasty: '唐',
    band: 'middle',
    lines: ['湖光秋月两相和，', '潭面无风镜未磨。', '遥望洞庭山水翠，', '白银盘里一青螺。'],
    hint: '湖光秋月两相和'
  },
  {
    id: 'chusa',
    title: '出塞',
    author: '王昌龄',
    dynasty: '唐',
    band: 'upper',
    lines: ['秦时明月汉时关，', '万里长征人未还。', '但使龙城飞将在，', '不教胡马度阴山。'],
    hint: '秦时明月汉时关',
    pinyin: { 还: 'huán' }
  },
  {
    id: 'liangzhouci',
    title: '凉州词',
    author: '王翰',
    dynasty: '唐',
    band: 'upper',
    lines: ['葡萄美酒夜光杯，', '欲饮琵琶马上催。', '醉卧沙场君莫笑，', '古来征战几人回。'],
    hint: '葡萄美酒夜光杯'
  },
  {
    id: 'shier',
    title: '示儿',
    author: '陆游',
    dynasty: '宋',
    band: 'upper',
    lines: ['死去元知万事空，', '但悲不见九州同。', '王师北定中原日，', '家祭无忘告乃翁。'],
    hint: '死去元知万事空'
  },
  {
    id: 'tilin',
    title: '题临安邸',
    author: '林升',
    dynasty: '宋',
    band: 'upper',
    lines: ['山外青山楼外楼，', '西湖歌舞几时休？', '暖风熏得游人醉，', '直把杭州作汴州。'],
    hint: '山外青山楼外楼'
  },
  {
    id: 'jihaizashi',
    title: '己亥杂诗',
    author: '龚自珍',
    dynasty: '清',
    band: 'upper',
    lines: ['九州生气恃风雷，', '万马齐喑究可哀。', '我劝天公重抖擞，', '不拘一格降人才。'],
    hint: '九州生气恃风雷',
    pinyin: { 重: 'chóng' }
  },
  {
    id: 'zhushi',
    title: '竹石',
    author: '郑燮',
    dynasty: '清',
    band: 'upper',
    lines: ['咬定青山不放松，', '立根原在破岩中。', '千磨万击还坚劲，', '任尔东西南北风。'],
    hint: '咬定青山不放松',
    pinyin: { 还: 'hái' }
  },
  {
    id: 'shihuiyin',
    title: '石灰吟',
    author: '于谦',
    dynasty: '明',
    band: 'upper',
    lines: ['千锤万凿出深山，', '烈火焚烧若等闲。', '粉骨碎身浑不怕，', '要留清白在人间。'],
    hint: '千锤万凿出深山'
  },
  {
    id: 'changgexing',
    title: '长歌行（节选）',
    author: '汉乐府',
    dynasty: '汉',
    band: 'upper',
    lines: ['青青园中葵，', '朝露待日晞。', '阳春布德泽，', '万物生光辉。', '常恐秋节至，', '焜黄华叶衰。', '百川东到海，', '何时复西归？', '少壮不努力，', '老大徒伤悲。'],
    hint: '青青园中葵',
    pinyin: { 衰: 'cuī' }
  },
  {
    id: 'furonglou',
    title: '芙蓉楼送辛渐',
    author: '王昌龄',
    dynasty: '唐',
    band: 'upper',
    lines: ['寒雨连江夜入吴，', '平明送客楚山孤。', '洛阳亲友如相问，', '一片冰心在玉壶。'],
    hint: '寒雨连江夜入吴'
  }
]

export function poemById(id: string): MobilePoem | undefined {
  return MOBILE_POEMS.find((poem) => poem.id === id)
}

/** 评测原文：去掉标点后的整首诗，交给 SOE 做段落评测 */
export function poemRefText(poem: MobilePoem): string {
  return poem.lines.join('').replace(/[，。？！、；：“”‘’《》…—]/g, '')
}
