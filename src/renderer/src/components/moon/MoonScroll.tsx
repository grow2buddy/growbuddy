import type { ReactNode } from 'react'

/**
 * 卷首长卷绶带：按设计样例「03-同期长卷」。
 * 三条水彩色带打成一条起伏的河，河上串七枚圆牌，牌里各画一件小小的事；
 * 它不承担信息，只把「同一轮月亮、同一个时刻」这件事先立起来。
 */
const MEDALS: { label: string; icon: ReactNode }[] = [
  {
    label: '一 · 两个人同时在问',
    icon: (
      <>
        <circle cx="12" cy="12" r="4.2" />
        <path d="M12 3.4v2.2M12 18.4v2.2M3.4 12h2.2M18.4 12h2.2" />
      </>
    )
  },
  {
    label: '二 · 帝国是怎么做成的',
    icon: (
      <>
        <path d="M3.6 18.6h16.8" />
        <path d="M3.6 9.4h16.8v6.2H3.6z" />
        <path d="M6.6 9.4V6.2h2.4v3.2M10.8 9.4V6.2h2.4v3.2M15 9.4V6.2h2.4v3.2" />
      </>
    )
  },
  {
    label: '三 · 纸、星星与一部没写完的史',
    icon: (
      <>
        <path d="M6 3.8h9.6l2.8 2.8v13.6H6z" />
        <path d="M15.4 3.8v2.9h2.9" />
        <path d="M8.6 11h6.6M8.6 14h6.6M8.6 17h4.2" />
      </>
    )
  },
  {
    label: '四 · 书变成可以翻的东西',
    icon: (
      <>
        <path d="M4 19.4V8.2l4-3.6 4 3.6v11.2" />
        <path d="M12 19.4V6.4l4-2.8 4 3.2v12.6" />
        <path d="M4 19.4h16" />
      </>
    )
  },
  {
    label: '五 · 三条路，一本书',
    icon: (
      <>
        <path d="M3.8 18.4h16.4" />
        <path d="M3.8 18.4 12 7.2l8.2 11.2" />
        <circle cx="12" cy="5.6" r="1.6" />
      </>
    )
  },
  {
    label: '六 · 让不识字的人也听得懂',
    icon: (
      <>
        <circle cx="12" cy="12" r="1.6" />
        <path d="M12 10.4V4.6M12 13.6v5.8M10.4 12H4.6M13.6 12h5.8" />
        <path d="M8.4 8.4l2.2 2.2M15.6 8.4l-2.2 2.2M8.4 15.6l2.2-2.2M15.6 15.6l-2.2-2.2" />
      </>
    )
  },
  {
    label: '十二 · 同一轮月亮下',
    icon: (
      <>
        <path d="M15.4 4.4a7.6 7.6 0 1 0 4.2 9.8 6.2 6.2 0 0 1-4.2-9.8z" />
        <path d="M18.8 5.2l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z" />
      </>
    )
  }
]

export function MoonScroll() {
  return (
    <section className="moon-scroll" data-testid="moon-scroll" aria-label="同一轮月亮下 · 卷首长卷">
      <div className="moon-scroll-ribbon">
        <svg className="moon-scroll-band" viewBox="0 0 1200 120" preserveAspectRatio="none" aria-hidden="true">
          <path
            className="band is-teal"
            d="M0 44c150-24 300 16 450 6s300-28 450-12 210 30 300 16v22c-90-14-190 2-300-14s-300 4-450 18-300-30-450-6c-70 11-110 4-150-2z"
          />
          <path
            className="band is-rose"
            d="M0 62c130-16 250 12 380 8s260-22 400-12 250 24 420 10v20c-170 14-300-6-430-16s-230 10-370 16-260-14-400 2c-60 6-100 2-140-4z"
          />
          <path
            className="band is-gold"
            d="M0 82c140-12 260 10 390 8s250-16 390-10 260 18 420 6v18c-160 12-300-4-430-10s-240 10-380 14-270-12-390-2z"
          />
          <path
            className="moon-scroll-dash"
            d="M70 62c120-22 220 10 340 4s240-22 370-12 240 22 380 8"
            fill="none"
          />
        </svg>
        <ol className="moon-scroll-medals">
          {MEDALS.map((medal) => (
            <li key={medal.label} title={medal.label}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {medal.icon}
              </svg>
              <span className="moon-scroll-label">{medal.label}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="moon-scroll-caption">
        <strong>同一轮月亮下</strong>
        <span>十二册 · 二十四格 · 九十六个人 · 一只叫小年的年兽</span>
      </div>
    </section>
  )
}
