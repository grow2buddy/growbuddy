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
import type { MoonAtlasTab } from './MoonAtlas'

/**
 * 史诗首页 = 一张摊开的山河社稷图。
 *
 * 整页是一幅从上到下的绢本长卷：上下木轴、两侧绫边、卷首朱印、卷尾题跋。
 * 中间一条河从卷首山间发源，蜿蜒到卷尾入海；十二册是河两岸的十二处山石地标，
 * 石面摩崖只刻册号；每一格是岸边的一座小渡口（桥柱上刻 A／B）。
 *
 * 图文默认全部收起：册名、格名、封面都不出现，鼠标停在石上或桥上才展开一小卷；
 * 河里的摩崖石刻标年代，画卷指到哪一段，就是哪一段的时间。
 * 图鉴馆化成画上一小片金线星图，悬停给提示，点一下进馆。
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
  /** 星图里的位置（画布百分比） */
  x: number
  y: number
  /** 有进度可读的那两类，给「已收 / 总数」 */
  progress?: boolean
}

const ATLAS_STARS: AtlasStar[] = [
  { tab: 'people', label: '人名图鉴', emoji: '🪪', count: MOON_PEOPLE.length, hint: '九十六个人，认一个亮一个', x: 16, y: 62, progress: true },
  { tab: 'truth', label: '真假', emoji: '⚖️', count: MOON_TRUTHS.length, hint: '哪些是传说，哪些确有其事', x: 27, y: 30 },
  { tab: 'xiaonian', label: '小年图鉴', emoji: '🐾', count: MOON_XIAONIAN.length, hint: '顺着河长大、一直换装的小年', x: 38, y: 74, progress: true },
  { tab: 'question', label: '疑问', emoji: '❓', count: MOON_QUESTIONS.length, hint: '史书没写清、还悬着的地方', x: 47, y: 24 },
  { tab: 'thing', label: '器物', emoji: '🏺', count: MOON_THINGS.length, hint: '陶罐、浑天仪、药碾、星盘', x: 56, y: 62 },
  { tab: 'place', label: '地点', emoji: '📍', count: MOON_PLACES.length, hint: '这条河流过的城、港与山', x: 65, y: 28 },
  { tab: 'event', label: '事件', emoji: '📌', count: MOON_EVENTS.length, hint: '那一年的那一件事', x: 72, y: 70 },
  { tab: 'work', label: '作品', emoji: '📖', count: MOON_WORKS.length, hint: '写下来、画下来、刻下来的东西', x: 80, y: 34 },
  { tab: 'thread', label: '三条纵线', emoji: '🧵', count: MOON_THREADS.length, hint: '科技、经济、思想，三股水', x: 87, y: 66 },
  { tab: 'cross', label: '通栏卡', emoji: '🗂️', count: MOON_CROSS.length, hint: '把几册串起来看的那几张卡', x: 93, y: 32 }
]

/** 年代石刻：挑几册，在那一册上游的岸上刻年代，画到对应河段 */
const ERA_STONES: { book: number; label: string; side: 'left' | 'right' }[] = [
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

/** 河的中线：从卷首山间发源，缓缓左右折，最后入海（viewBox 1000×1000，纵向拉伸） */
const RIVER_PATH =
  'M500 -6 C562 64 572 140 520 200 C468 260 428 300 440 370 C452 440 546 462 560 530 C574 598 460 630 445 700 C430 770 520 820 532 890 C540 940 514 976 504 1006'

/** 浪花：沿着河面点几笔白，横坐标跟着上面的曲线走 */
const FOAMS: { x: number; y: number; r: number; s: number }[] = [
  { x: 52, y: 7, r: -5, s: 0.95 },
  { x: 52, y: 13, r: 4, s: 0.8 },
  { x: 51, y: 19, r: -2, s: 1.05 },
  { x: 49, y: 25, r: 5, s: 0.85 },
  { x: 47, y: 31, r: -4, s: 1.1 },
  { x: 45.5, y: 37, r: 3, s: 0.9 },
  { x: 46, y: 43, r: -5, s: 1 },
  { x: 50, y: 49, r: 4, s: 1.05 },
  { x: 54, y: 55, r: -3, s: 0.85 },
  { x: 55, y: 61, r: 5, s: 1 },
  { x: 51, y: 67, r: -4, s: 0.9 },
  { x: 45, y: 73, r: 4, s: 1.05 },
  { x: 47, y: 79, r: -3, s: 0.85 },
  { x: 51, y: 85, r: 5, s: 1 },
  { x: 53, y: 91, r: -4, s: 0.8 }
]

function RiverWater() {
  return (
    <div className="moon-river-water" aria-hidden="true">
      <span className="moon-river-ink">
      <svg className="moon-river-ribbon" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id="moonRiverWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#93b6ac" stopOpacity="0.5" />
            <stop offset="0.36" stopColor="#b0cac2" stopOpacity="0.46" />
            <stop offset="0.66" stopColor="#bdcbb1" stopOpacity="0.42" />
            <stop offset="1" stopColor="#c3b58f" stopOpacity="0.46" />
          </linearGradient>
        </defs>
        <path
          d={RIVER_PATH}
          fill="none"
          stroke="#7d9a8d"
          strokeWidth="232"
          strokeOpacity="0.2"
          strokeLinecap="butt"
        />
        <path
          d={RIVER_PATH}
          fill="none"
          stroke="url(#moonRiverWater)"
          strokeWidth="222"
          strokeLinecap="butt"
        />
      </svg>
      {/* 深浅：两道柔化的水色，模糊掉边界，只在河里透出明暗 */}
      <svg className="moon-river-tone is-deep" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <defs>
          <linearGradient id="moonRiverDeep" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4f7a6f" stopOpacity="0.34" />
            <stop offset="0.5" stopColor="#5d867a" stopOpacity="0.22" />
            <stop offset="1" stopColor="#6d7f63" stopOpacity="0.3" />
          </linearGradient>
        </defs>
        <g transform="translate(34 0)">
          <path d={RIVER_PATH} fill="none" stroke="url(#moonRiverDeep)" strokeWidth="84" strokeLinecap="butt" />
        </g>
      </svg>
      <svg className="moon-river-tone is-shallow" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <g transform="translate(-36 0)">
          <path d={RIVER_PATH} fill="none" stroke="#f6faef" strokeWidth="58" strokeOpacity="0.5" strokeLinecap="butt" />
        </g>
      </svg>
      <svg className="moon-river-tone is-mid" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <path d={RIVER_PATH} fill="none" stroke="#ffffff" strokeWidth="14" strokeOpacity="0.16" strokeLinecap="butt" />
      </svg>
      {/* 岸线：用纸色把水带的硬边揉进纸里 */}
      <svg className="moon-river-tone is-bank" viewBox="0 0 1000 1000" preserveAspectRatio="none" focusable="false">
        <g transform="translate(-104 0)">
          <path d={RIVER_PATH} fill="none" stroke="#f4e8cd" strokeWidth="46" strokeOpacity="0.72" strokeLinecap="butt" />
        </g>
        <g transform="translate(104 0)">
          <path d={RIVER_PATH} fill="none" stroke="#f4e8cd" strokeWidth="46" strokeOpacity="0.72" strokeLinecap="butt" />
        </g>
      </svg>
      <span className="moon-river-clip" />
      </span>
      <span className="moon-river-mist is-a" />
      <span className="moon-river-mist is-b" />
      <span className="moon-river-mist is-c" />
      {FOAMS.map((foam, index) => (
        <span
          key={index}
          className="moon-river-foam"
          style={{
            left: `${foam.x}%`,
            top: `${foam.y}%`,
            transform: `translate(-50%, -50%) rotate(${foam.r}deg) scale(${foam.s})`
          }}
        />
      ))}
      <span className="moon-river-caption is-source">河从这里起</span>
    </div>
  )
}

/** 山石地标：一座淡墨小山，石面摩崖刻着册号 */
function PeakArt({ carve }: { carve: string }) {
  return (
    <span className="moon-river-peak-art" aria-hidden="true">
      <svg viewBox="0 0 200 116" focusable="false">
        <ellipse cx="100" cy="110" rx="86" ry="7" fill="#7d9a8d" opacity="0.16" />
        <path
          d="M6 110 L42 48 C51 34 62 34 71 48 L88 78 L106 40 C115 24 128 24 137 40 L174 106 Z"
          fill="#a9b5a2"
          opacity="0.62"
        />
        <path
          d="M6 110 L42 48 C51 34 62 34 71 48 L88 78 L106 40 C115 24 128 24 137 40 L174 106 Z"
          fill="none"
          stroke="#6d7d69"
          strokeWidth="1.5"
          opacity="0.32"
          strokeLinejoin="round"
        />
        <path
          d="M50 110 L80 66 C89 54 98 54 107 68 L136 110 Z"
          fill="#87977d"
          opacity="0.88"
        />
        <path d="M106 40 C111 36 115 36 119 39" fill="none" stroke="#5f7159" strokeWidth="1.8" opacity="0.4" strokeLinecap="round" />
        <path d="M64 56 C69 52 74 52 78 55" fill="none" stroke="#5f7159" strokeWidth="1.6" opacity="0.32" strokeLinecap="round" />
        <path d="M6 110 H194" stroke="#b3854a" strokeWidth="1" opacity="0.3" />
      </svg>
      <em className="moon-river-peak-carve">{carve}</em>
    </span>
  )
}

/** 渡口：一截伸到水面的小木桥，桥面收窄、桥柱渐短，用一点透视 */
function DockArt({ code }: { code: string }) {
  return (
    <span className="moon-river-dock" aria-hidden="true">
      <svg viewBox="0 0 152 72" focusable="false">
        {/* 倒影 */}
        <path d="M18 60 L138 43 L138 50 L18 70 Z" fill="#7f9d95" opacity="0.14" />
        {/* 桥柱：靠岸高、离岸矮 */}
        <path d="M22 58v13" stroke="#a57f4e" strokeWidth="6.4" strokeLinecap="round" />
        <path d="M74 50v10" stroke="#a57f4e" strokeWidth="5.2" strokeLinecap="round" />
        <path d="M126 44v7" stroke="#a57f4e" strokeWidth="4.4" strokeLinecap="round" />
        {/* 桥面：近端宽、远端窄，带侧板厚 */}
        <path d="M10 22 L144 33 L144 46 L10 66 Z" fill="#cba878" />
        <path d="M10 22 L144 33 L144 36.4 L10 27.6 Z" fill="#ead2a8" opacity="0.95" />
        <path d="M10 60 L144 41.5 L144 46 L10 66 Z" fill="#a37c4d" opacity="0.8" />
        {/* 木板缝：往水面方向收 */}
        <path
          d="M32 24.6 L32 63.6M54 26.4 L54 60.8M76 28.2 L76 58.2M97 29.9 L97 55.4M118 31.5 L118 52.8"
          stroke="#a9834f"
          strokeWidth="1.2"
          opacity="0.42"
        />
        <path d="M10 22 L144 33" stroke="#f4e0bb" strokeWidth="1.1" opacity="0.85" />
      </svg>
      <em className="moon-river-dock-code">{code}</em>
    </span>
  )
}

/** 岸边小景：松、芦苇、卧石，给两岸添几笔 */
function BankScenery() {
  const items: { x: number; y: number; kind: 'pine' | 'reed' | 'rock'; scale: number }[] = [
    { x: 30, y: 18, kind: 'pine', scale: 1 },
    { x: 69, y: 20, kind: 'reed', scale: 1.05 },
    { x: 30, y: 34, kind: 'rock', scale: 0.95 },
    { x: 70, y: 33, kind: 'pine', scale: 0.78 },
    { x: 69, y: 47, kind: 'pine', scale: 0.9 },
    { x: 30, y: 50, kind: 'reed', scale: 0.92 },
    { x: 30, y: 61, kind: 'reed', scale: 1.1 },
    { x: 70, y: 66, kind: 'rock', scale: 0.88 },
    { x: 69, y: 73, kind: 'rock', scale: 1.05 },
    { x: 31, y: 80, kind: 'pine', scale: 0.86 },
    { x: 31, y: 86, kind: 'pine', scale: 0.95 },
    { x: 69, y: 94, kind: 'reed', scale: 0.9 }
  ]

  return (
    <div className="moon-river-scenery" aria-hidden="true">
      {items.map((item, index) => (
        <span
          key={index}
          className={`moon-river-scenery-item is-${item.kind}`}
          style={{ left: `${item.x}%`, top: `${item.y}%`, '--s': item.scale } as CSSProperties}
        >
          {item.kind === 'pine' ? (
            <svg viewBox="0 0 64 60" focusable="false">
              <path d="M32 58V30" stroke="#8a6a41" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M32 12c9 6 13 14 15 20H17c2-6 6-14 15-20Z" fill="#7d9077" opacity="0.72" />
              <path d="M32 26c8 5 11 11 13 16H19c2-5 5-11 13-16Z" fill="#6d8069" opacity="0.78" />
              <path d="M32 38c7 4 9 8 11 12H21c2-4 4-8 11-12Z" fill="#5f7159" opacity="0.8" />
              <path d="M22 58c4-2 16-2 20 0" stroke="#b3854a" strokeWidth="1" opacity="0.3" />
            </svg>
          ) : item.kind === 'reed' ? (
            <svg viewBox="0 0 64 60" focusable="false">
              <g fill="none" stroke="#7d9077" strokeWidth="1.6" strokeLinecap="round" opacity="0.8">
                <path d="M20 58c-2-14 0-24 4-32" />
                <path d="M30 58c1-16 3-26 6-34" />
                <path d="M40 58c2-12 5-20 9-26" />
                <path d="M48 58c2-9 4-15 6-19" />
              </g>
              <g fill="#8a6a41" opacity="0.85">
                <ellipse cx="24" cy="24" rx="2.4" ry="5" transform="rotate(-8 24 24)" />
                <ellipse cx="37" cy="21" rx="2.4" ry="5" transform="rotate(2 37 21)" />
                <ellipse cx="50" cy="30" rx="2.2" ry="4.4" transform="rotate(10 50 30)" />
              </g>
            </svg>
          ) : (
            <svg viewBox="0 0 64 60" focusable="false">
              <path d="M8 54c2-10 10-16 20-16 8 0 14 4 18 10 4 2 8 4 10 6Z" fill="#98a495" opacity="0.82" />
              <path d="M8 54c2-10 10-16 20-16 8 0 14 4 18 10 4 2 8 4 10 6Z" fill="none" stroke="#5f7159" strokeWidth="1.4" opacity="0.42" />
              <path d="M22 46c6-3 12-3 17 1M34 40c5-1 10 1 13 4" fill="none" stroke="#5f7159" strokeWidth="1.1" opacity="0.34" strokeLinecap="round" />
              <path d="M26 38c4-6 12-8 18-5 5 2 8 7 9 12" fill="none" stroke="#5f7159" strokeWidth="1.2" opacity="0.26" strokeLinecap="round" />
              <path d="M10 56h46" stroke="#b3854a" strokeWidth="1" opacity="0.28" />
            </svg>
          )}
        </span>
      ))}
    </div>
  )
}

/** 画上的星图：金线把图鉴连成一小片星座 */
function StarChart({ starCount }: { starCount: number }) {
  const points = ATLAS_STARS.slice(0, starCount)
    .map((star) => `${star.x},${star.y}`)
    .join(' ')
  return (
    <svg className="moon-river-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polyline
        points={points}
        fill="none"
        stroke="#c39a58"
        strokeWidth="0.8"
        strokeDasharray="1 2.4"
        opacity="0.5"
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

  return (
    <section className="moon-river" data-testid="moon-river">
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
        <span className="moon-river-silk is-left" aria-hidden="true" />
        <span className="moon-river-silk is-right" aria-hidden="true" />

        <div className="moon-river-canvas">
          <RiverWater />
          <BankScenery />

          <div className="moon-river-chart">
            <StarChart starCount={ATLAS_STARS.length} />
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
            <span className="moon-river-chart-title">图鉴 · 画上星图</span>
          </div>

          {chapters.map((view, index) => {
            const { vol, theme } = splitChapterTitle(view.chapter.title)
            const era = ERA_STONES.find((item) => item.book === index)
            return (
              <section
                key={view.chapter.id}
                className={`moon-river-book${view.unlocked ? '' : ' is-locked'}`}
                data-book={index + 1}
              >
                {era ? (
                  <span className={`moon-river-era is-${era.side}`} aria-hidden="true">
                    <i className="moon-river-era-line" />
                    <em>{era.label}</em>
                  </span>
                ) : null}

                <div className="moon-river-peak" title={`${vol} · ${theme}`}>
                  <span
                    className="moon-river-peak-shift"
                    style={{ '--tilt': `${((index % 3) - 1) * 1.6}deg`, '--scale': `${0.94 + (index % 4) * 0.035}` } as CSSProperties}
                  >
                    <PeakArt carve={CN_NUM[index] ?? String(index + 1)} />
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
                    const slot = stage.code ? stage.code.split('·')[1]?.trim() ?? '' : ''
                    const meta = stageMeta(stage)
                    return (
                      <button
                        key={stage.id}
                        type="button"
                        className={`moon-river-pier is-${stageIndex % 2 === 0 ? 'left' : 'right'}${
                          unlocked ? '' : ' is-locked'
                        }${isDone ? ' is-done' : ''}${isPending ? ' is-pending' : ''}`}
                        disabled={!unlocked}
                        onClick={() => onPlay(stage)}
                        data-testid={`stage-${stage.id}`}
                        aria-label={`${stage.title}，${stage.code ? `${stage.code} · ${meta}` : meta}`}
                      >
                        <DockArt code={slot || '·'} />
                        <span className="moon-river-pier-scroll">
                          <span className="moon-river-pier-cover">
                            {stage.cover ? (
                              <img src={stage.cover} alt="" loading="lazy" />
                            ) : (
                              <em aria-hidden="true">{stage.emoji}</em>
                            )}
                          </span>
                          <span className="moon-river-pier-text">
                            <strong>{stage.title}</strong>
                            <em>{stage.code ? `${stage.code} · ${meta}` : meta}</em>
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

          <div className="moon-river-colophon">
            <span className="moon-river-colophon-line" aria-hidden="true" />
            <strong>河到这里入海</strong>
            <p>十二册二十四格走完，故事还没完。</p>
            <span className="moon-river-seal" aria-hidden="true">
              社稷
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
