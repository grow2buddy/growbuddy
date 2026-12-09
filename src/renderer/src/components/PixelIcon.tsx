import { useMemo } from 'react'
import { Icon, type IconName } from './Icon'
import { useTheme } from '../theme/ThemeProvider'

/**
 * 12×12 手绘像素图标（方块大陆主题专用）。
 *
 * 为什么不用矢量图标：细线图标无论怎么加粗，笔画宽度都随缩放变化，
 * 和"方块"这种整数格子的语言对不上。像素图标每个格子固定占 2 个设备像素，
 * 边缘永远是硬的，放在砂岩面板上才像同一套材质。
 *
 * 画法：一行一个字符串，共 12 行 12 列，'.' 为透明，其余字符查 PALETTE。
 */

const PALETTE: Record<string, string> = {
  n: '#2b2b25', // 描边（和主题 ink 同族，压暗一档）
  w: '#c9a06a', // 木头亮面
  W: '#8a6134', // 木头暗面
  s: '#cfd4cc', // 石头亮面
  S: '#97a08f', // 石头暗面
  g: '#6fae3f', // 草亮
  G: '#4a7a28', // 草暗
  y: '#e8b23a', // 金
  Y: '#a97b18', // 金暗
  r: '#c25b4a', // 红（旗帜 / 绶带）
  b: '#5b9fd4', // 天蓝
  p: '#fbf5e4' // 纸/白（比面板砂岩更亮一档，镂空才不会糊成一块）
}

/** 画稿表导出给测试用：12×12 的宽度和调色板字符都由用例兜住 */
export const PIXEL_ART: Record<string, string[]> = {
  // 房子：木屋顶 + 石墙 + 门
  home: [
    '............',
    '.....nn.....',
    '....nwwn....',
    '...nwwWwn...',
    '..nwwWWwwn..',
    '.nwwWWWWwwn.',
    'nwwWWWWWWwwn',
    '..nssssssn..',
    '..nssnnssn..',
    '..nssnnssn..',
    '..nssnnssn..',
    '..nnnnnnnn..'
  ],
  // 书：书脊 + 纸页 + 三道书页线
  book: [
    '............',
    '..nnnnnnnn..',
    '..nWpppppn..',
    '..nWpnnnpn..',
    '..nWpppppn..',
    '..nWpnnnpn..',
    '..nWpppppn..',
    '..nWpnnnpn..',
    '..nWpppppn..',
    '..nnnnnnnn..',
    '............',
    '............'
  ],
  // 沙漏：石头框 + 金沙
  timer: [
    '............',
    '..nnnnnnnn..',
    '..nssssssn..',
    '...nssssn...',
    '....nssn....',
    '.....nn.....',
    '.....nn.....',
    '....nssn....',
    '...nsyysn...',
    '..nsyyyysn..',
    '..nssssssn..',
    '..nnnnnnnn..'
  ],
  // 旗帜：任务书在世界里的样子
  target: [
    '..n.........',
    '..nnnnnnnn..',
    '..nrrrrrrn..',
    '..nrrrrrrn..',
    '..nnnnnnnn..',
    '..n.........',
    '..n.........',
    '..n.........',
    '..n.........',
    '..n.........',
    '..n.........',
    '..n.........'
  ],
  // 地图：纸 + 一块绿地
  map: [
    '............',
    '.nnnnnnnnnn.',
    '.nppppppppn.',
    '.nppggggppn.',
    '.nppggggppn.',
    '.nppppppppn.',
    '.nppppggppn.',
    '.nppppggppn.',
    '.nppppppppn.',
    '.nnnnnnnnnn.',
    '............',
    '............'
  ],
  // 钱袋：袋口 + 金币
  wallet: [
    '............',
    '....nnnn....',
    '...nWWWWn...',
    '....nWWn....',
    '..nnnnnnnn..',
    '.nwwwwwwwn..',
    '.nwwwyywwwn.',
    '.nwwwyywwwn.',
    '.nwwwwwwwwn.',
    '..nnnnnnnn..',
    '............',
    '............'
  ],
  // 画框：蓝天 + 绿山
  image: [
    '............',
    '..nnnnnnnn..',
    '..nbbbbbbn..',
    '..nbbbbbbn..',
    '..nbbybbbn..',
    '..nbbggbbn..',
    '..nbgGGgbn..',
    '..nnnnnnnn..',
    '............',
    '............',
    '............',
    '............'
  ],
  // 奖章：绶带 + 金牌
  medal: [
    '............',
    '....nnnn....',
    '...nrnnrn...',
    '..nrrnnrrn..',
    '..nnnnnnnn..',
    '.nyyyyyyyyn.',
    '.nyyyYYyyyn.',
    '.nyyyYYyyyn.',
    '.nyyyyyyyyn.',
    '..nnnnnnnn..',
    '............',
    '............'
  ],
  // 爪印：肉垫 + 四趾
  paw: [
    '............',
    '..nn....nn..',
    '.nppn..nppn.',
    '..nn....nn..',
    '....nnnn....',
    '..nnppppnn..',
    '.nppppppppn.',
    '.nppppppppn.',
    '..nnppppnn..',
    '....nnnn....',
    '............',
    '............'
  ],
  // 箱子：箱盖 + 锁扣（商店 = 工作台/仓库）
  cart: [
    '............',
    '..nnnnnnnn..',
    '.nWWWWWWWWn.',
    '.nWWWWWWWWn.',
    '.nnnnnnnnnn.',
    '.nwwwwwwwwn.',
    '.nwwwwyywwn.',
    '.nwwwwyywwn.',
    '.nwwwwwwwwn.',
    '..nnnnnnnn..',
    '............',
    '............'
  ],
  // 清单板：木夹 + 纸 + 三行条目（"今天想做什么"）
  list: [
    '............',
    '....nnnn....',
    '...nSSSSn...',
    '..nnnnnnnn..',
    '..nppppppn..',
    '..npnnnnpn..',
    '..nppppppn..',
    '..npnnnnpn..',
    '..nppppppn..',
    '..nnnnnnnn..',
    '............',
    '............'
  ],
  // 屏幕：投屏剧集那一栏
  tv: [
    '............',
    '..nnnnnnnn..',
    '..nbbbbbbn..',
    '..nbbybbbn..',
    '..nbbbbbbn..',
    '..nnnnnnnn..',
    '.....nn.....',
    '...nnnnnn...',
    '............',
    '............',
    '............',
    '............'
  ],
  // 篮球：户外运动（橙色球身 + 黑色缝线，12px 下最认得出的球）
  ball: [
    '............',
    '...nnnnnn...',
    '..nyyyyyyn..',
    '.nyyyyyyyyn.',
    '.nyynyyynyn.',
    '.nnnnnnnnnn.',
    '.nyynyyynyn.',
    '.nyyyyyyyyn.',
    '..nyyyyyyn..',
    '...nnnnnn...',
    '............',
    '............'
  ],
  // 牙刷：睡前刷牙（白刷头 + 蓝手柄，横竖都不糊）
  brush: [
    '............',
    '...nnnnnn...',
    '...npnpnpn..',
    '...npppppn..',
    '....nnnn....',
    '....nbbn....',
    '....nbbn....',
    '....nbbn....',
    '....nbbn....',
    '....nnnn....',
    '............',
    '............'
  ],
  // 扫把：家务
  broom: [
    '..........nn',
    '.........nwn',
    '........nwn.',
    '.......nwn..',
    '......nwn...',
    '.....nwn....',
    '....nnnn....',
    '...nyyyyn...',
    '..nyyyyyyn..',
    '..nynynyn...',
    '............',
    '............'
  ],
  // 调色板：才艺（深木色板身 + 四色颜料，深底才衬得出颜色）
  palette: [
    '............',
    '..nnnnnnnn..',
    '.nWWWWWWWWn.',
    '.nWrrWWbbWn.',
    '.nWrrWWbbWn.',
    '.nWWWWWWWWn.',
    '.nWyyWWggWn.',
    '.nWyyWWggWn.',
    '..nWWWWWWn..',
    '...nnnnnn...',
    '............',
    '............'
  ],
  // 铅笔：作业（橡皮 + 笔身 + 木尖 + 笔芯，笔身 4 格宽才不显细）
  pencil: [
    '....nnnn....',
    '....nrrn....',
    '....nrrn....',
    '....nnnn....',
    '...nyyyyn...',
    '...nyyyyn...',
    '...nyyyyn...',
    '...nWWWWn...',
    '....nWWn....',
    '.....nn.....',
    '............',
    '............'
  ],
  // 月亮：睡觉
  moon: [
    '............',
    '....nnnn....',
    '...nyyyyn...',
    '..nyyynnn...',
    '..nyyn......',
    '..nyyn......',
    '..nyyynnn...',
    '...nyyyyn...',
    '....nnnn....',
    '............',
    '............',
    '............'
  ],
  // 水杯：喝水
  cup: [
    '............',
    '............',
    '..n......n..',
    '..nbbbbbbn..',
    '..nbbyybbn..',
    '..nbbbbbbn..',
    '...nbbbbn...',
    '....nnnn....',
    '............',
    '............',
    '............',
    '............'
  ],
}

export type PixelIconName = keyof typeof PIXEL_ART

export const PIXEL_ICON_NAMES = Object.keys(PIXEL_ART) as PixelIconName[]

export function hasPixelIcon(name: string): name is PixelIconName {
  return name in PIXEL_ART
}

interface Run {
  x: number
  y: number
  w: number
  color: string
}

/** 把字符网格压成横向连续的色块，一个图标 20~40 个 rect，比逐格画轻得多 */
function toRuns(rows: string[]): Run[] {
  const runs: Run[] = []
  rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.' || !PALETTE[ch]) {
        x += 1
        continue
      }
      let w = 1
      while (x + w < row.length && row[x + w] === ch) w += 1
      runs.push({ x, y, w, color: PALETTE[ch] })
      x += w
    }
  })
  return runs
}

const RUNS: Record<PixelIconName, Run[]> = Object.fromEntries(
  (Object.keys(PIXEL_ART) as PixelIconName[]).map((name) => [name, toRuns(PIXEL_ART[name])])
) as Record<PixelIconName, Run[]>

interface Props {
  name: PixelIconName
  /** 建议用 24 / 36 这类 12 的整数倍，保证每个格子落在整数像素上 */
  size?: number
  className?: string
  title?: string
}

export function PixelIcon({ name, size = 24, className, title }: Props) {
  const runs = useMemo(() => RUNS[name] ?? [], [name])
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {runs.map((run, i) => (
        <rect key={i} x={run.x} y={run.y} width={run.w} height={1} fill={run.color} />
      ))}
    </svg>
  )
}

/**
 * 同一处图标在两种主题下自动选型：
 * 方块大陆用像素图，其它主题仍是原来的细线矢量图。
 * 像素版没有对应画稿时回落到矢量，不会出现空图标。
 */
export function ThemeIcon({
  name,
  size = 22
}: {
  name: IconName | PixelIconName
  size?: number
}) {
  const { theme } = useTheme()
  if (theme.id === 'block-world' && hasPixelIcon(name)) {
    return <PixelIcon name={name} size={24} />
  }
  // 只在像素稿里存在的名字（如清单板），切回默认主题时用语义最接近的矢量图标顶上
  const vectorName = hasPixelIcon(name) ? (VECTOR_FALLBACK[name] ?? 'target') : (name as IconName)
  return <Icon name={vectorName} size={size} />
}

const VECTOR_FALLBACK: Partial<Record<PixelIconName, IconName>> = {
  list: 'puzzle',
  target: 'target',
  map: 'map',
  wallet: 'wallet',
  image: 'image',
  medal: 'medal',
  paw: 'paw',
  cart: 'cart',
  book: 'book',
  home: 'home',
  timer: 'timer',
  tv: 'tv'
}