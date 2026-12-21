import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { EpicStage } from '@shared/epic'
import {
  MOON_CROSS,
  MOON_EVENTS,
  MOON_PEOPLE,
  MOON_PLACES,
  MOON_QUESTIONS,
  MOON_THINGS,
  MOON_THREADS,
  MOON_TRUTHS,
  MOON_WORKS,
  MOON_XIAONIAN
} from '@shared/moon'
import { moonSceneArt, moonSceneUrl } from '../../lib/epics/moonArt'
import type { MoonAtlasTab } from './MoonAtlas'

/**
 * 史诗首页 = 一张摊开的山河社稷图（绢本设色）。
 *
 * 整页是一幅从上到下的长卷：上下木轴、四周绫边、绢纸底、卷首夜空与竖排卷名、卷尾题跋朱印。
 * 中间一条河从卷首山间发源，蜿蜒到卷尾入海；十二册是河两岸的十二处山石地标，
 * 石上立一方小签只写册号；每一格是河里的一座木栈桥渡口（桥面刻 A／B）。
 *
 * 图文默认全部收起：册名、格名、封面都不出现，鼠标停在石上或桥上才展开一小卷；
 * 河里的木牌标年代，画卷指到哪一段，就是哪一段的时间。
 * 图鉴馆化成卷首夜空里的一小片金色星座，悬停给提示，点一下进馆。
 */

export interface MoonRiverChapter {
  chapter: { id: string; title: string; summary: string; cover?: string; emoji: string }
  stages: EpicStage[]
  done: number
  total: number
  unlocked: boolean
}

interface MoonRiverProps {
  chapters: MoonRiverChapter[]
  /** stage.id → 是否已解锁（沿用 availability 的口径） */
  open: Map<string, boolean>
  completed: Set<string>
  pending: Set<string>
  doneCount: number
  totalCount: number
  knownPeopleDone: number
  knownPeopleTotal: number
  xiaonianLit: number
  /** 一格的副标记（认人／星座连线／待家人确认……） */
  stageMeta: (stage: EpicStage) => string
  onPlay: (stage: EpicStage) => void
  onOpenAtlas: (tab: MoonAtlasTab) => void
  onOpenReader: () => void
}

interface AtlasStar {
  tab: MoonAtlasTab
  label: string
  emoji: string
  count: number
  hint: string
  /** 夜空里的位置（百分比） */
  x: number
  y: number
  /** 有进度可读的那两类，给「已收 / 总数」 */
  progress?: boolean
}

const ATLAS_STARS: AtlasStar[] = [
  { tab: 'people', label: '人名图鉴', emoji: '🪪', count: MOON_PEOPLE.length, hint: '九十六个人，认一个亮一个', x: 15, y: 62, progress: true },
  { tab: 'truth', label: '真假', emoji: '⚖️', count: MOON_TRUTHS.length, hint: '哪些是传说，哪些确有其事', x: 24, y: 30 },
  { tab: 'xiaonian', label: '小年图鉴', emoji: '🐾', count: MOON_XIAONIAN.length, hint: '顺着河长大、一直换装的小年', x: 32, y: 72, progress: true },
  { tab: 'question', label: '疑问', emoji: '❓', count: MOON_QUESTIONS.length, hint: '史书没写清、还悬着的地方', x: 40, y: 26 },
  { tab: 'thing', label: '器物', emoji: '🏺', count: MOON_THINGS.length, hint: '陶罐、浑天仪、药碾、星盘', x: 48, y: 60 },
  { tab: 'place', label: '地点', emoji: '📍', count: MOON_PLACES.length, hint: '这条河流过的城、港与山', x: 56, y: 28 },
  { tab: 'event', label: '事件', emoji: '📌', count: MOON_EVENTS.length, hint: '那一年的那一件事', x: 63, y: 66 },
  { tab: 'work', label: '作品', emoji: '📖', count: MOON_WORKS.length, hint: '写下来、画下来、刻下来的东西', x: 70, y: 32 },
  { tab: 'thread', label: '三条纵线', emoji: '🧵', count: MOON_THREADS.length, hint: '科技、经济、思想，三股水', x: 77, y: 68 },
  { tab: 'cross', label: '通栏卡', emoji: '🗂️', count: MOON_CROSS.length, hint: '把几册串起来看的那几张卡', x: 84, y: 34 }
]

/** 河的摆幅与频率：一条连续的正弦河，一册一折，两岸山于是左右换位 */
const RIVER_AMP = 13.2
const RIVER_WAVES = 5.2

/** t（0–1，卷首到卷尾）处的河心横坐标，百分比 */
function riverCenterAt(t: number): number {
  return (
    50 +
    RIVER_AMP * Math.sin(2 * Math.PI * (RIVER_WAVES * t + 0.1)) +
    2.4 * Math.sin(2 * Math.PI * (1.35 * t + 0.42))
  )
}

/** 十二册各自的河心偏移（百分比，正为偏右）：供 CSS 摆渡口、木牌
 *  采样点按"落点所在那一行"取（不是册的中心），否则册内的河道弯曲会让物件掉到岸上 */
const RIVER_FLOW = Array.from({ length: 12 }, (_, index) =>
  Number((riverCenterAt((index + 0.6) / 12) - 50).toFixed(1))
)

/** 年代竖签：挑五册，插在那一册山脚坡岸上（高度按册微调，避开云气与关卡卡） */
const ERA_TOPS: Record<number, string> = {
  0: '58%',
  3: '44%',
  6: '52%',
  9: '40%',
  11: '54%'
}

const ERA_SIGNS: { book: number; label: string; side: 'left' | 'right' }[] = [
  { book: 0, label: '公元前六世纪', side: 'left' },
  { book: 3, label: '公元前三世纪', side: 'right' },
  { book: 6, label: '公元一世纪', side: 'left' },
  { book: 9, label: '公元十世纪', side: 'right' },
  { book: 11, label: '二十世纪初', side: 'right' }
]

const CN_NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二']

function splitChapterTitle(title: string): { vol: string; theme: string } {
  const cut = title.indexOf('·')
  if (cut < 0) return { vol: '', theme: title }
  return { vol: title.slice(0, cut).trim(), theme: title.slice(cut + 1).trim() }
}

/** 河心在某一高度（0–1）的横坐标，百分比 */
function riverXAt(t: number): number {
  return riverCenterAt(t)
}

const RIVER_STEPS = 150

/** 河在某一高度的半边宽度（百分比）：恒定宽度，纵向拉多长都不会变形 */
const RIVER_HALF = 13.4

function riverPoints(steps = RIVER_STEPS): { y: number; c: number }[] {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const t = index / steps
    return { y: -18 + t * 1036, c: riverCenterAt(t) }
  })
}

/** 岸线的手绘抖动：两股高频正弦，让河岸不是一刀切的弧 */
function edgeNoise(t: number, side: number): number {
  return (
    0.95 * Math.sin(2 * Math.PI * (9.7 * t + side * 0.23)) +
    0.5 * Math.sin(2 * Math.PI * (17.3 * t + side * 0.61)) +
    0.16 * Math.sin(2 * Math.PI * (31.1 * t + side * 0.17))
  )
}

/** 一条从卷首到卷尾的河带（闭合面）：左右两边各偏移 a、b 个百分点 */
function bandPath(a: number, b: number): string {
  const pts = riverPoints()
  const left = pts.map((p, index) => {
    const t = index / RIVER_STEPS
    return `${((p.c + a + edgeNoise(t, -1)) * 10).toFixed(1)} ${p.y.toFixed(1)}`
  })
  const right = pts
    .map((p, index) => {
      const t = index / RIVER_STEPS
      return `${((p.c + b + edgeNoise(t, 1)) * 10).toFixed(1)} ${p.y.toFixed(1)}`
    })
    .reverse()
  return `M${left[0]} L${left.slice(1).join(' L')} L${right.join(' L')} Z`
}

/** 沿岸的一条线（不闭合） */
function edgePath(a: number, side = 1): string {
  const pts = riverPoints()
  return `M${pts.map((p, index) => {
    const t = index / RIVER_STEPS
    return `${((p.c + a + edgeNoise(t, side)) * 10).toFixed(1)} ${p.y.toFixed(1)}`
  }).join(' L')}`
}

/** 把河道做成遮罩：水色、深浅、岸边柔光全靠它裁进河里 */
function shapeMask(d: string, width?: number): string {
  const shape = width
    ? `<path d="${d}" fill="none" stroke="white" stroke-width="${width}" stroke-linecap="round"/>`
    : `<path d="${d}" fill="white"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" preserveAspectRatio="none">${shape}</svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

const WATER_MASK = shapeMask(bandPath(-RIVER_HALF, RIVER_HALF))
const FEATHER_LEFT_MASK = shapeMask(bandPath(-RIVER_HALF - 1.8, -RIVER_HALF + 0.8))
const FEATHER_RIGHT_MASK = shapeMask(bandPath(RIVER_HALF - 0.8, RIVER_HALF + 1.8))

/* ── 水纹手绘：细浪 + 漩涡 + 岸边白沫，全是矢量线，没有平铺接缝 ── */

/** 画布高约是宽的 4.7 倍；在 0–1000 的坐标系里画圆要压扁这么多，看着才是圆的 */
const RIVER_SQUASH = 0.21

/** 一条横着的水纹：沿河心左右各展开 span 个百分点，中间起伏两三次 */
function ripplePath(y: number, center: number, span: number, amp: number, phase: number, freq: number): string {
  const pts: string[] = []
  for (let i = 0; i <= 12; i += 1) {
    const k = i / 12
    const x = (center - span + span * 2 * k) * 10
    const wave = Math.sin(phase + k * Math.PI * freq) * amp
    pts.push(`${x.toFixed(1)} ${(y + wave).toFixed(1)}`)
  }
  return `M${pts.join(' L')}`
}

const RIVER_BODY = bandPath(-RIVER_HALF + 0.3, RIVER_HALF - 0.3)

/** 一层层细浪：长短错开、左右错位，像一河碎浪而不是等高线 */
const RIPPLES: string[] = Array.from({ length: 96 }, (_, index) => {
  const y = -10 + index * 10.8
  const t = Math.min(1, Math.max(0, (y + 18) / 1036))
  const center = riverCenterAt(t)
  const room = RIVER_HALF - 3.2
  const span = room * (0.42 + ((index * 7) % 5) * 0.12)
  const shift = (((index * 3) % 5) - 2) * (room - span) * 0.62
  const amp = 1.1 + ((index * 5) % 4) * 0.42
  return ripplePath(y, center + shift, span, amp, index * 1.9, 1 + (index % 3))
})

/** 河面的长浪脊：比细浪更长更白，压在近岸的白沫之间 */
const CREST_LINES: string[] = Array.from({ length: 44 }, (_, index) => {
  const y = 4 + index * 23.4
  const t = Math.min(1, Math.max(0, (y + 18) / 1036))
  const center = riverCenterAt(t)
  const span = (RIVER_HALF - 4.6) * 0.82
  const shift = (((index * 4) % 5) - 2) * 1.6
  return ripplePath(y, center + shift, span, 1.9 + (index % 3) * 0.7, index * 2.3, 1.5)
})

/** 河面上的漩涡：成串的同心椭圆，偏左偏右错开 */
const SWIRLS: { cx: number; cy: number; r: number }[] = Array.from({ length: 26 }, (_, index) => {
  const t = (index + 0.55) / 26
  const y = -18 + t * 1036
  const center = riverCenterAt(t)
  const off = ((index % 3) - 1) * 4.6 + (index % 2 === 0 ? 1.2 : -1.2)
  return { cx: (center + off) * 10, cy: y, r: 15 + ((index * 5) % 4) * 5.2 }
})

/** 岸边白沫：贴着两岸来回拍的小浪头 */
const FOAM_CRESTS: string[] = Array.from({ length: 64 }, (_, index) => {
  const t = (index + 0.4) / 64
  const y = -18 + t * 1036
  const center = riverCenterAt(t)
  const side = index % 2 === 0 ? -1 : 1
  const edge = center + side * (RIVER_HALF - 2.4)
  const span = 2.6 + (index % 3) * 1.1
  const a = (edge - span * side) * 10
  const b = edge * 10
  const ly = y + (index % 2 === 0 ? 0.7 : -0.7)
  return `M${a.toFixed(1)} ${ly.toFixed(1)} Q${((a + b) / 2).toFixed(1)} ${(ly + side * 1.5).toFixed(1)} ${b.toFixed(1)} ${ly.toFixed(1)}`
})

/** 沙洲：靠近河心的浅滩 */
const SANDBARS: { x: number; y: number; s: number; r: number }[] = Array.from({ length: 5 }, (_, index) => {
  const t = (index + 0.5) / 5
  const off = index % 2 === 0 ? 7.2 : -7.2
  return { x: riverXAt(t) + off, y: t * 100, s: 0.55 + ((index * 3) % 4) * 0.1, r: index % 2 === 0 ? 4 : -5 }
})

/** 河面上飘着的纸船与落叶：纯装饰，不可点 */
const AMBIENT: { kind: 'boat' | 'leaf'; x: number; y: number; s: number; delay: number; dur: number }[] = Array.from(
  { length: 22 },
  (_, index) => {
    const t = (index + 0.35) / 22
    const kind = index % 5 === 2 ? 'boat' : 'leaf'
    const off = (((index * 37) % 11) - 5) * 1.15
    return {
      kind,
      x: riverXAt(t) + off,
      y: t * 100,
      s: 0.42 + ((index * 13) % 5) * 0.08,
      delay: -((index * 1.7) % 9),
      dur: 7 + ((index * 11) % 6)
    }
  }
)

/** 卷首到卷尾的三缕云气 */
const MIST: { x: number; y: number; s: number; r: number }[] = [
  { x: 24, y: 33, s: 1.1, r: -2 },
  { x: 74, y: 46, s: 0.95, r: 3 },
  { x: 26, y: 68, s: 1.05, r: 1 }
]

/**
 * 岸边的小蝴蝶。位置都贴着坡岸与草洲，不压河道中央，
 * `s` 是大小倍率，`dur` 是一圈飘动时长，`flap` 是扇翅周期，错开才不像复读。
 */
const BUTTERFLIES: {
  key: string
  art: 'item-butterfly' | 'item-butterfly-blue'
  x: number
  y: number
  s: number
  dur: number
  delay: number
  flap: number
}[] = [
  { key: 'fly-1', art: 'item-butterfly', x: 27, y: 43, s: 1.05, dur: 18, delay: 0, flap: 1.7 },
  { key: 'fly-2', art: 'item-butterfly-blue', x: 73, y: 47, s: 0.9, dur: 22, delay: 4, flap: 2.1 },
  { key: 'fly-3', art: 'item-butterfly', x: 19, y: 62, s: 0.78, dur: 16, delay: 8, flap: 1.5 },
  { key: 'fly-4', art: 'item-butterfly', x: 81, y: 65, s: 1.25, dur: 24, delay: 2, flap: 1.9 },
  { key: 'fly-5', art: 'item-butterfly-blue', x: 58, y: 84, s: 0.85, dur: 20, delay: 11, flap: 2.3 }
]

/** 河：一层水色底 + 手绘细浪／漩涡／岸边白沫 + 一道湿边，河心几块沙洲 */
function RiverWater() {
  return (
    <div className="moon-river-water" aria-hidden="true">
      <span
        className="moon-river-water-tint"
        style={{ WebkitMaskImage: WATER_MASK, maskImage: WATER_MASK }}
      />
      <svg
        className="moon-river-water-art"
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="moon-water-tone" x1="0" y1="0" x2="1" y2="0.2">
            <stop offset="0" stopColor="#d3d8cc" />
            <stop offset="0.42" stopColor="#c1cabf" />
            <stop offset="0.72" stopColor="#b3bfb5" />
            <stop offset="1" stopColor="#c6cbb6" />
          </linearGradient>
        </defs>
        <path d={RIVER_BODY} fill="url(#moon-water-tone)" opacity="0.92" />
        <g
          fill="none"
          stroke="#9ab9be"
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity="0.3"
          vectorEffect="non-scaling-stroke"
        >
          {RIPPLES.map((d, index) => (
            <path key={`ripple-${index}`} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g
          fill="none"
          stroke="#fffdf2"
          strokeWidth="2.6"
          strokeLinecap="round"
          opacity="0.34"
          vectorEffect="non-scaling-stroke"
        >
          {CREST_LINES.map((d, index) => (
            <path key={`crest-line-${index}`} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g
          fill="none"
          stroke="#fffdf2"
          strokeWidth="3"
          opacity="0.62"
          vectorEffect="non-scaling-stroke"
        >
          {SWIRLS.map((swirl, index) => (
            <g key={`swirl-${index}`}>
              <ellipse cx={swirl.cx} cy={swirl.cy} rx={swirl.r} ry={swirl.r * RIVER_SQUASH} vectorEffect="non-scaling-stroke" />
              <ellipse cx={swirl.cx} cy={swirl.cy} rx={swirl.r * 0.62} ry={swirl.r * 0.62 * RIVER_SQUASH} vectorEffect="non-scaling-stroke" />
              <ellipse cx={swirl.cx} cy={swirl.cy} rx={swirl.r * 0.3} ry={swirl.r * 0.3 * RIVER_SQUASH} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
        </g>
        <g
          fill="none"
          stroke="#fffdf2"
          strokeWidth="3.4"
          strokeLinecap="round"
          opacity="0.9"
          vectorEffect="non-scaling-stroke"
        >
          {FOAM_CRESTS.map((d, index) => (
            <path key={`crest-${index}`} d={d} vectorEffect="non-scaling-stroke" />
          ))}
        </g>
        <g fill="none" stroke="#5e807a" strokeWidth="1.2" opacity="0.26" vectorEffect="non-scaling-stroke">
          <path d={edgePath(-RIVER_HALF + 0.5)} vectorEffect="non-scaling-stroke" />
          <path d={edgePath(RIVER_HALF - 0.5)} vectorEffect="non-scaling-stroke" />
        </g>
        <g
          fill="none"
          stroke="#fffdf2"
          strokeWidth="7"
          strokeLinecap="round"
          opacity="0.42"
          vectorEffect="non-scaling-stroke"
        >
          <path d={edgePath(-RIVER_HALF + 1)} vectorEffect="non-scaling-stroke" />
          <path d={edgePath(RIVER_HALF - 1)} vectorEffect="non-scaling-stroke" />
        </g>
      </svg>
      <span
        className="moon-river-water-feather is-left"
        style={{ WebkitMaskImage: FEATHER_LEFT_MASK, maskImage: FEATHER_LEFT_MASK }}
      />
      <span
        className="moon-river-water-feather is-right"
        style={{ WebkitMaskImage: FEATHER_RIGHT_MASK, maskImage: FEATHER_RIGHT_MASK }}
      />

      {SANDBARS.map((bar, index) => (
        <span
          key={`bar-${index}`}
          className="moon-river-sandbar"
          style={{
            left: `${bar.x}%`,
            top: `${bar.y}%`,
            transform: `translate(-50%, -50%) rotate(${bar.r}deg) scale(${bar.s})`
          }}
        />
      ))}

      {AMBIENT.map((item, index) => (
        <span
          key={`amb-${index}`}
          className={`moon-river-ambient is-${item.kind}`}
          style={
            {
              left: `${item.x}%`,
              top: `${item.y}%`,
              '--amb-scale': item.s,
              '--amb-delay': `${item.delay}s`,
              '--amb-dur': `${item.dur}s`
            } as CSSProperties
          }
        >
          <span className="moon-river-ambient-art">
            <img src={moonSceneArt(item.kind === 'boat' ? 'item-boat' : 'item-leaf')} alt="" />
          </span>
        </span>
      ))}

      <span className="moon-river-caption is-source">河从这里起</span>
    </div>
  )
}

/** 山石地标：一张青绿山手绘，山腰把册号凿进石里（不贴牌子） */
function PeakArt({ carve, variant, flip }: { carve: string; variant: 'a' | 'c'; flip: boolean }) {
  return (
    <span className="moon-river-peak-art" aria-hidden="true">
      <img
        src={moonSceneArt(variant === 'c' ? 'peak-c' : 'peak-a')}
        alt=""
        style={flip ? { transform: 'scaleX(-1)' } : undefined}
      />
      <span className="moon-river-peak-mist" />
      <em className="moon-river-peak-carve" data-long={carve.length > 2 ? 'true' : undefined}>
        卷{carve}
      </em>
    </span>
  )
}

/** 可点提示：所有落点共用一圈会呼吸的金晕，孩子一看就知道能点 */
function ItemHalo() {
  return (
    <>
      <span className="moon-river-item-halo" aria-hidden="true" />
      <span className="moon-river-item-spark" aria-hidden="true" />
    </>
  )
}

/** 渡口：一座伸进水面的木栈桥 */
function DockArt() {
  return (
    <span className="moon-river-dock" aria-hidden="true">
      <img src={moonSceneArt('jetty')} alt="" />
      <ItemHalo />
    </span>
  )
}

/** 一格的落点不都是渡口：纸船、跃鱼、落叶轮着来 */
type StageKind = 'pier' | 'boat' | 'fish' | 'leaf'
const STAGE_KINDS: StageKind[] = ['pier', 'boat', 'fish', 'leaf']

/** 纸船：绢本设色的一只折纸船，漂在水上（素材见 item-boat.webp） */
function BoatArt() {
  return (
    <span className="moon-river-item is-boat" aria-hidden="true">
      <img src={moonSceneArt('item-boat')} alt="" />
      <ItemHalo />
    </span>
  )
}

/** 跃鱼：一尾鱼跃出水面，嘴里叼着一小卷纸卷 */
function FishArt() {
  return (
    <span className="moon-river-item is-fish" aria-hidden="true">
      <img src={moonSceneArt('item-fish')} alt="" />
      <ItemHalo />
    </span>
  )
}

/** 落叶：一片秋叶平漂在水面 */
function LeafArt() {
  return (
    <span className="moon-river-item is-leaf" aria-hidden="true">
      <img src={moonSceneArt('item-leaf')} alt="" />
      <ItemHalo />
    </span>
  )
}

function StageArt({ kind }: { kind: StageKind }) {
  if (kind === 'boat') return <BoatArt />
  if (kind === 'fish') return <FishArt />
  if (kind === 'leaf') return <LeafArt />
  return <DockArt />
}

/** 十二册各配一处点景，学画卷里"一屏一景"的排法：关隘、书院、观星台、宫阙、灯塔… */
type MarkName = 'gate' | 'tower' | 'obs' | 'palace' | 'light' | 'stele' | 'pine' | 'fall'
const CHAPTER_MARKS: MarkName[] = [
  'gate',
  'stele',
  'pine',
  'tower',
  'fall',
  'obs',
  'pine',
  'palace',
  'tower',
  'gate',
  'obs',
  'light'
]

function LandmarkArt({ mark, side, flip }: { mark: MarkName; side: 'left' | 'right'; flip: boolean }) {
  return (
    <span className={`moon-river-mark is-${mark} is-${side}${flip ? ' is-flip' : ''}`} aria-hidden="true">
      <img src={moonSceneArt(`mark-${mark}`)} alt="" />
    </span>
  )
}

/** 从点景牵一缕金线到河边——画卷里那些细金线 */
function GoldThread({ side }: { side: 'left' | 'right' }) {
  const end = side === 'left' ? 194 : 6
  return (
    <span className={`moon-river-thread is-${side}`} aria-hidden="true">
      <svg viewBox="0 0 200 90" preserveAspectRatio="none" focusable="false">
        <path
          d={side === 'left' ? 'M4 78 C58 66 118 48 194 16' : 'M196 78 C142 66 82 48 6 16'}
          fill="none"
          stroke="#c2964e"
          strokeWidth="1"
          strokeDasharray="8 6"
          strokeLinecap="round"
          opacity="0.5"
          vectorEffect="non-scaling-stroke"
        />
        <circle cx={end} cy="16" r="2" fill="#c2964e" opacity="0.75" vectorEffect="non-scaling-stroke" />
      </svg>
    </span>
  )
}

/** 画上的星座：金线把图鉴连成一片 */
function StarChart({ starCount }: { starCount: number }) {
  const points = ATLAS_STARS.slice(0, starCount)
    .map((star) => `${star.x},${star.y}`)
    .join(' ')
  return (
    <svg className="moon-river-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polyline
        points={points}
        fill="none"
        stroke="#e8c887"
        strokeWidth="0.9"
        strokeDasharray="1.2 2.6"
        opacity="0.62"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export function MoonRiver({
  chapters,
  open,
  completed,
  pending,
  doneCount,
  totalCount,
  knownPeopleDone,
  knownPeopleTotal,
  xiaonianLit,
  stageMeta,
  onPlay,
  onOpenAtlas,
  onOpenReader
}: MoonRiverProps) {
  const ratio = Math.round((doneCount / Math.max(totalCount, 1)) * 100)

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const bookRefs = useRef<(HTMLElement | null)[]>([])
  const [pet, setPet] = useState<{
    x: number
    y: number
    side: 'left' | 'right'
    art: string
    stage: EpicStage | null
    line: string
  } | null>(null)

  /**
   * 小年在画卷上带路：站在"已开、还没通关"的第一格旁边的岸上。
   * 全部通关了就停在最后一册，改为劝人去翻读本——卷上得一直有个活物等着。
   */
  const petStop = useMemo(() => {
    for (let index = 0; index < chapters.length; index += 1) {
      const stage = chapters[index]?.stages.find(
        (item) => (open.get(item.id) ?? false) && !completed.has(item.id)
      )
      if (stage) return { index, stage }
    }
    const last = chapters[chapters.length - 1]
    return last ? { index: chapters.length - 1, stage: null } : null
  }, [chapters, open, completed])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !petStop) return
    const measure = () => {
      const book = bookRefs.current[petStop.index]
      if (!book) return
      const flow = RIVER_FLOW[petStop.index] ?? 0
      const side: 'left' | 'right' = flow >= 0 ? 'left' : 'right'
      const width = canvas.clientWidth
      const x = width * (0.5 + flow / 100) + (side === 'left' ? -width * 0.19 : width * 0.19)
      const y = book.offsetTop + book.offsetHeight * 0.63
      const art = moonSceneArt('pet-xiaonian')
      const line = petStop.stage ? '这一格还空着，跟我来？' : '都走完啦，要不要翻翻读本？'
      setPet((prev) =>
        prev &&
        Math.abs(prev.x - x) < 2 &&
        Math.abs(prev.y - y) < 2 &&
        prev.art === art &&
        prev.line === line
          ? prev
          : { x, y, side, art, stage: petStop.stage, line }
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [petStop])

  return (
    <section
      className="moon-river"
      data-testid="moon-river"
      style={
        {
          '--river-silk': moonSceneUrl('silk'),
          '--river-paper': moonSceneUrl('paper'),
          '--river-water': moonSceneUrl('water'),
          '--river-foam': moonSceneUrl('foam'),
          '--river-cloud': moonSceneUrl('cloud'),
          '--river-sandbar': moonSceneUrl('sandbar')
        } as CSSProperties
      }
    >
      <header className="moon-river-head" data-testid="moon-shelf">
        <div className="moon-river-head-main">
          <span className="moon-river-kicker">山河社稷图 · 十二册二十四格 · 河岸上有一片亮星</span>
          <p className="moon-river-sub">
            已点亮 {doneCount} / {totalCount} 格 · 已认出 {knownPeopleDone} / {knownPeopleTotal} 人 · 小年点亮{' '}
            {xiaonianLit} / {MOON_XIAONIAN.length} 形态
          </p>
          <div className="moon-shelf-bar" aria-hidden="true">
            <i style={{ width: `${ratio}%` }} />
          </div>
        </div>
        <div className="moon-river-head-actions">
          <span className="moon-river-hint">停在石上见册 · 停在桥上见格</span>
          <button
            type="button"
            className="moon-river-btn ghost"
            onClick={onOpenReader}
            data-testid="moon-open-reader"
          >
            翻十二册读本
          </button>
          <button
            type="button"
            className="moon-river-btn"
            onClick={() => onOpenAtlas('people')}
            data-testid="moon-open-atlas"
          >
            🌙 图鉴馆
          </button>
        </div>
      </header>

      <div className="moon-river-scroll">
        <span className="moon-river-roller is-top" aria-hidden="true" />
        <span className="moon-river-roller is-bottom" aria-hidden="true" />

        <div className="moon-river-frame">
          <span className="moon-river-corner is-tl" aria-hidden="true" />
          <span className="moon-river-corner is-tr" aria-hidden="true" />
          <span className="moon-river-corner is-bl" aria-hidden="true" />
          <span className="moon-river-corner is-br" aria-hidden="true" />
          <div className="moon-river-paper">
            <div className="moon-river-canvas" ref={canvasRef}>
              <RiverWater />

              {MIST.map((mist, index) => (
                <span
                  key={`mist-${index}`}
                  className="moon-river-mist"
                  style={{
                    left: `${mist.x}%`,
                    top: `${mist.y}%`,
                    transform: `translate(-50%, -50%) rotate(${mist.r}deg) scale(${mist.s})`
                  }}
                />
              ))}

              <div className="moon-river-sky">
                <img src={moonSceneArt('sky')} alt="" />
                <span className="moon-river-sky-veil" />
                <StarChart starCount={ATLAS_STARS.length} />
              </div>

              {/* 题名：竖排纸签，压在夜空与纸面之间，不再被夜空裁掉 */}
              <span className="moon-river-title">
                <span className="moon-river-title-seal" aria-hidden="true">
                  山河
                  <br />
                  社稷
                </span>
                <strong>山河社稷图</strong>
              </span>

              {/* 图鉴星单独一层：压在山水之上，提示框才不会被后面的山挡住 */}
              <div className="moon-river-stars">
                {ATLAS_STARS.map((star) => {
                  const lit =
                    star.tab === 'people' ? knownPeopleDone : star.tab === 'xiaonian' ? xiaonianLit : 0
                  const bright = lit > 0 || !star.progress
                  return (
                    <button
                      key={star.tab}
                      type="button"
                      className={`moon-river-star${bright ? ' is-bright' : ''}`}
                      style={{ left: `${star.x}%`, top: `${star.y}%` }}
                      onClick={() => onOpenAtlas(star.tab)}
                      data-testid={`moon-star-${star.tab}`}
                      aria-label={`${star.label}：${
                        star.progress ? `已收 ${lit} / ${star.count}` : `馆里 ${star.count} 条`
                      }，点击打开图鉴馆`}
                    >
                      <span className="moon-river-star-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24" focusable="false">
                          <path d="M12 1.8 14.1 9.9 22.2 12 14.1 14.1 12 22.2 9.9 14.1 1.8 12 9.9 9.9Z" />
                        </svg>
                      </span>
                      <span className="moon-river-star-tip" role="tooltip">
                        <strong>
                          {star.emoji} {star.label}
                        </strong>
                        <span className="moon-river-star-hint">{star.hint}</span>
                        <em>{star.progress ? `已收 ${lit} / ${star.count}` : `馆里 ${star.count} 条`}</em>
                        <span className="moon-river-star-go">点一下进馆 ›</span>
                      </span>
                    </button>
                  )
                })}
              </div>

              {chapters.map((view, index) => {
                const { vol, theme } = splitChapterTitle(view.chapter.title)
                const era = ERA_SIGNS.find((item) => item.book === index)
                const flow = RIVER_FLOW[index] ?? 0
                const side = flow >= 0 ? 'left' : 'right'
                return (
                  <section
                    key={view.chapter.id}
                    ref={(node) => {
                      bookRefs.current[index] = node
                    }}
                    className={`moon-river-book is-${side}${view.unlocked ? '' : ' is-locked'}`}
                    data-book={index + 1}
                    style={{ '--flow': `${flow}%` } as CSSProperties}
                  >
                    <span className={`moon-river-bank is-${side}`} aria-hidden="true">
                      <img src={moonSceneArt('ridge-b')} alt=""  />
                    </span>
                    <span className={`moon-river-far is-${side}`} aria-hidden="true">
                      <img src={moonSceneArt('ridge-b')} alt="" />
                    </span>
                    <span className={`moon-river-far is-deep is-${side === 'left' ? 'right' : 'left'}`} aria-hidden="true">
                      <img src={moonSceneArt('ridge-b')} alt="" />
                    </span>
                    <span
                      className="moon-river-range"
                      aria-hidden="true"
                      style={
                        {
                          '--range-top': `${24 + (index % 3) * 14}%`,
                          '--range-flip': index % 3 === 1 ? '-1' : '1'
                        } as CSSProperties
                      }
                    >
                      <img src={moonSceneArt(index % 2 === 0 ? 'range-a' : 'range-b')} alt="" />
                    </span>

                    {era ? (
                      <span
                        className={`moon-river-era is-${era.side}`}
                        style={{ '--era-top': ERA_TOPS[era.book] ?? '46%' } as CSSProperties}
                        aria-hidden="true"
                      >
                        <em>{era.label}</em>
                        <span className="moon-river-era-seal" />
                      </span>
                    ) : null}

                    <LandmarkArt
                      mark={CHAPTER_MARKS[index % CHAPTER_MARKS.length]}
                      side={side}
                      flip={(index + 1) % 3 === 0}
                    />
                    <GoldThread side={side} />

                    <div className="moon-river-peak" title={`${vol} · ${theme}`}>
                      <span
                        className="moon-river-peak-shift"
                        style={{ '--tilt': `${((index % 3) - 1) * 1.6}deg`, '--scale': `${0.88 + (index % 4) * 0.06}` } as CSSProperties}
                      >
                        <PeakArt
                          carve={CN_NUM[index] ?? String(index + 1)}
                          variant={index % 3 === 2 ? 'a' : 'c'}
                          flip={index % 2 === 1}
                        />
                      </span>
                      <span className="moon-river-peak-tag">
                        <strong>{theme || vol}</strong>
                        <em>{view.chapter.summary}</em>
                        <span className="moon-river-peak-count">
                          {view.done} / {view.total}
                        </span>
                      </span>
                    </div>

                    <div className="moon-river-piers">
                      {view.stages.map((stage, stageIndex) => {
                        const unlocked = open.get(stage.id) ?? false
                        const isDone = completed.has(stage.id)
                        const isPending = !isDone && pending.has(stage.id)
                        const badge = isDone ? '✅' : isPending ? '⏳' : unlocked ? stage.emoji : '🔒'
                        // 只在悬停卡里露"卷几"，格号字母一律不出现
                        const vol = stage.code ? (stage.code.split('·')[0] ?? '').trim() : ''
                        const meta = stageMeta(stage)
                        const kind = STAGE_KINDS[(index * 5 + stageIndex * 3) % STAGE_KINDS.length]
                        const onLeft = stageIndex % 2 === 0
                        return (
                          <button
                            key={stage.id}
                            type="button"
                            className={`moon-river-pier is-${onLeft ? 'left' : 'right'} is-kind-${kind}${
                              unlocked ? '' : ' is-locked'
                            }${isDone ? ' is-done' : ''}${isPending ? ' is-pending' : ''}`}
                            disabled={!unlocked}
                            onClick={() => onPlay(stage)}
                            data-testid={`stage-${stage.id}`}
                            aria-label={`${stage.title}，${vol ? `${vol} · ${meta}` : meta}`}
                          >
                            <StageArt kind={kind} />
                            <span className="moon-river-pier-scroll">
                              <span className="moon-river-pier-cover">
                                {stage.cover ? (
                                  <img src={stage.cover} alt=""  />
                                ) : (
                                  <em aria-hidden="true">{stage.emoji}</em>
                                )}
                              </span>
                              <span className="moon-river-pier-text">
                                <strong>{stage.title}</strong>
                                <em>{vol ? `${vol} · ${meta}` : meta}</em>
                              </span>
                              <span className="moon-river-pier-badge" aria-hidden="true">
                                {badge}
                              </span>
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                )
              })}

              {/*
                蝴蝶：纯装饰，不接事件。
                一只蝴蝶扇一下翅膀，很远的岸上就换了一季——这是整卷的题眼，
                所以让它停在岸边慢慢飘，数量控制在五只以内，别抢了地标。
              */}
              {/*
                小年：整卷唯一会喘气的东西。
                他停在"下一格"那一侧的岸上，会呼吸、隔一会儿蹦一下；指过去会说一句，
                点一下就直接进那一格——孩子不必先学会看画，跟着毛球走也行。
              */}
              {pet ? (
                <button
                  type="button"
                  className={`moon-river-pet is-${pet.side}`}
                  style={{ '--pet-x': `${pet.x}px`, '--pet-y': `${pet.y}px` } as CSSProperties}
                  onClick={() => (pet.stage ? onPlay(pet.stage) : onOpenReader())}
                  data-testid="moon-river-pet"
                  aria-label={pet.line}
                >
                  <span className="moon-river-pet-say" role="tooltip">
                    {pet.line}
                  </span>
                  <span className="moon-river-pet-art">
                    <img src={pet.art} alt="" />
                  </span>
                  <span className="moon-river-pet-paws" aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </button>
              ) : null}

              <div className="moon-river-butterflies" aria-hidden="true">
                {BUTTERFLIES.map((fly) => (
                  <span
                    key={fly.key}
                    className="moon-river-butterfly"
                    style={
                      {
                        left: `${fly.x}%`,
                        top: `${fly.y}%`,
                        '--s': fly.s,
                        '--dur': `${fly.dur}s`,
                        '--delay': `-${fly.delay}s`,
                        '--flap': `${fly.flap}s`
                      } as CSSProperties
                    }
                  >
                    <img src={moonSceneArt(fly.art)} alt="" />
                  </span>
                ))}
              </div>

              <div className="moon-river-colophon">
                <span className="moon-river-sea" aria-hidden="true" />
                <strong>河到这里入海</strong>
                <p>十二册二十四格走完，故事还没完。</p>
                <span className="moon-river-seal" aria-hidden="true">
                  社稷
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}











