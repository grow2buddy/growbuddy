import type { ChildStage, EpicChapter } from '@shared/epic'
import { moonHeroArt } from '../../lib/epics/moonArt'

/**
 * 《同一轮月亮下》的开始页。
 *
 * 原来这一页跟其他史诗共用同一个模板：左边一段文字 + 右边一张「旅程预览」清单。
 * 月亮这一套有二十四张格封面、一张长卷，用那个模板进去像个设置页。
 * 这里改成一张通栏长卷：四座城连成一片、小年坐在右下角看地图，
 * 标题压在左侧留白上，下面是「推门进去」和一条十二册的书脊。
 */

export interface MoonPortalBand {
  id: ChildStage
  label: string
}

interface MoonPortalProps {
  childName: string
  bands: MoonPortalBand[]
  band: ChildStage
  onBand: (band: ChildStage) => void
  onEnter: () => void
  chapters: EpicChapter[]
}

const STATS = [
  { value: '24', label: '同一时刻' },
  { value: '96', label: '真实的人' },
  { value: '12', label: '册读本' },
  { value: '24', label: '小年形态' }
]

export function MoonPortal({ childName, bands, band, onBand, onEnter, chapters }: MoonPortalProps) {
  return (
    <section className="moon-portal" data-testid="epic-hero" aria-label="进入同一轮月亮下">
      <div className="moon-portal-scene" aria-hidden="true">
        <img className="moon-portal-art" src={moonHeroArt()} alt="" />
        <span className="moon-portal-glow" />
        <span className="moon-portal-veil" />
      </div>

      <div className="moon-portal-copy">
        <p className="moon-portal-kicker">史诗之旅 · 十二册 · 二十四个同一时刻</p>
        <h2 className="moon-portal-title">同一轮月亮下</h2>
        <p className="moon-portal-sub">
          在这一年的月亮底下，认出九十六个人。每认出一个，跟着你走时间的小年就长一寸。
        </p>

        <ul className="moon-portal-stats">
          {STATS.map((item) => (
            <li key={item.label}>
              <strong>{item.value}</strong>
              <span>{item.label}</span>
            </li>
          ))}
        </ul>

        <div className="moon-portal-choose">
          <span>给 {childName} 选学段</span>
          <div className="epic-band-options">
            {bands.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`epic-band${item.id === band ? ' is-active' : ''}`}
                onClick={() => onBand(item.id)}
                data-testid={`band-${item.id}`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <button type="button" className="btn primary large moon-portal-enter" onClick={onEnter} data-testid="start-epic">
          推门进去
        </button>
      </div>
    </section>
  )
}

/** 开始页底下那条书脊：十二册各一格，封面在上、册名在下 */
export function MoonPortalShelf({ chapters }: { chapters: EpicChapter[] }) {
  return (
    <section className="moon-portal-shelf" aria-label="十二册">
      <header>
        <strong>十二册，顺着时间往东走</strong>
        <span>从公元前六世纪到二十世纪初，一册两格，一格里四个地方 · 左右滑动看全十二册</span>
      </header>
      <ul className="moon-portal-books">
        {chapters.map((chapter) => {
          const [book, theme] = chapter.title.split(' · ')
          return (
            <li key={chapter.id} className="moon-portal-book">
              <span className="moon-portal-book-cover">
                {chapter.cover ? <img src={chapter.cover} alt="" loading="lazy" /> : null}
              </span>
              <strong>{book}</strong>
              <span className="moon-portal-book-theme">{theme ?? ''}</span>
              <span className="moon-portal-book-summary">{chapter.summary}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
