/**
 * 二十四个「同一时刻」的名字与封面。
 *
 * 方案文档里每一格原本只有编号（卷一·A）和一句 about；孩子看到卡面上只有编号，
 * 记不住「这一格讲的是什么」。这里给每格一个名字：短、可念、不剧透，
 * 谜面规则里不许出现的人名、朝代名、都城名，也一律不进这个名字。
 *
 * 名字的写法跟十二册的卷名同一路（卷名如「人该怎么活」「纸、星星与一部没写完的史」）：
 * 用一句话说这一格里四个人共同面对的处境，不用四字成语，不用书名号。
 */

export interface MoonMoment {
  /** 格号，如「卷一·A」 */
  code: string
  /** 卡面标题：这一格的名字 */
  name: string
  /** 封面文件名（public/moon/moments/<cover>），形如 1a */
  cover: string
}

export const MOON_MOMENTS: MoonMoment[] = [
  { code: '卷一·A', name: '四个人同时抬头', cover: '1a' },
  { code: '卷一·B', name: '东边记事，西边记病', cover: '1b' },
  { code: '卷二·A', name: '刚打下来的天下', cover: '2a' },
  { code: '卷二·B', name: '替国家记事', cover: '2b' },
  { code: '卷三·A', name: '纸做成了', cover: '3a' },
  { code: '卷三·B', name: '两副药方', cover: '3b' },
  { code: '卷四·A', name: '把字写好，把数算准', cover: '4a' },
  { code: '卷四·B', name: '抄一本书，注一条河', cover: '4b' },
  { code: '卷五·A', name: '四条路，一个声音', cover: '5a' },
  { code: '卷五·B', name: '把世界拉近', cover: '5b' },
  { code: '卷六·A', name: '抄一首诗，换一种数字', cover: '6a' },
  { code: '卷六·B', name: '一阕词，一部长故事', cover: '6b' },
  { code: '卷七·A', name: '先问一句凭什么', cover: '7a' },
  { code: '卷七·B', name: '告官的人，北上的军队', cover: '7b' },
  { code: '卷八·A', name: '路通了', cover: '8a' },
  { code: '卷八·B', name: '路的那一头', cover: '8b' },
  { code: '卷九·A', name: '船出海了', cover: '9a' },
  { code: '卷九·B', name: '纸印成书的那一年', cover: '9b' },
  { code: '卷十·A', name: '话该由谁来说', cover: '10a' },
  { code: '卷十·B', name: '一本药书，一座剧院', cover: '10b' },
  { code: '卷十一·A', name: '抬头算天', cover: '11a' },
  { code: '卷十一·B', name: '书编完，兵权交了', cover: '11b' },
  { code: '卷十二·A', name: '把墙拆开', cover: '12a' },
  { code: '卷十二·B', name: '墙拆开以后', cover: '12b' }
]

const BY_CODE = new Map(MOON_MOMENTS.map((item) => [item.code, item]))

/** 格号 → 名字与封面；未知格号返回 undefined，调用方回退到编号 */
export function momentOfCode(code?: string): MoonMoment | undefined {
  return code ? BY_CODE.get(code) : undefined
}
