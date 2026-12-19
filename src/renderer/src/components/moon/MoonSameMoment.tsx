import type { ReactNode } from 'react'
import type { EpicGuessPerson } from '@shared/epic'
import { personPin } from '../../lib/epics/moonMap'
import { MoonArt } from './MoonArt'

/**
 * 一格结算的「同一时刻 · 四座城」长卷，按设计样例 03-同期长卷 的下半部分补。
 *
 * 四个人各占一幅竖景：天色按文明分色（青/赭/金/绛/黛），景里只放一个线描地标
 * （楼阁、窣堵坡、圆顶、教堂、鸟居、拱门、板屋、土屋、帆船、石阶），
 * 下面压一张笺纸写城名与今名、人名与身份。城名取卡面那颗「位置点」的口径
 * （事件发生地），所以同一格里偶尔会出现两个人同在一座城——那本身就是一句
 * 「同一轮月亮照过同一条街」，不另造城。
 */
const CIV_ART: Record<string, ReactNode[]> = {
  中国: [
    <>
      <path d="M8 20h32" />
      <path d="M11 20 24 12l13 8" />
      <path d="M15 20v14M33 20v14M20 20v14M28 20v14" />
      <path d="M6 34h36M12 40h24" />
      <path d="M20 40v-6h8v6" />
    </>,
    <>
      <path d="M24 6v4" />
      <path d="M14 14h20l-3 5H17z" />
      <path d="M17 19v5h14v-5" />
      <path d="M15 24h18l-3 5H18z" />
      <path d="M18 29v5h12v-5" />
      <path d="M12 34h24l-3 6H15z" />
      <path d="M8 40h32" />
    </>,
    <>
      <path d="M6 40V26h36v14" />
      <path d="M6 26h36M9 26v-3h30v3" />
      <path d="M17 40V31c0-3 3.1-5 7-5s7 2 7 5v9" />
      <path d="M8 33h8M32 33h8" />
    </>
  ],
  印度: [
    <>
      <path d="M10 34c0-8 6.3-13 14-13s14 5 14 13" />
      <path d="M24 21v-5h5v5" />
      <path d="M26.5 16V8" />
      <path d="M21 8h11" />
      <path d="M8 34h32M12 40h24" />
      <path d="M16 34v6M32 34v6" />
    </>,
    <>
      <path d="M14 40V26c0-6 4.5-11 10-11s10 5 10 11v14" />
      <path d="M18 40V28c0-4 2.7-7 6-7s6 3 6 7v12" />
      <path d="M24 15V8" />
      <path d="M20 8h8" />
      <path d="M8 40h32" />
    </>
  ],
  伊斯兰: [
    <>
      <path d="M12 34V24c0-6.6 5.4-12 12-12s12 5.4 12 12v10" />
      <path d="M9 34h30M13 40h22" />
      <path d="M18 40V29l6-4 6 4v11" />
      <path d="M34 10a4 4 0 1 0 2 7 5 5 0 0 1-2-7z" />
    </>,
    <>
      <path d="M16 40V16l4-6 4 6v24" />
      <path d="M24 40V26c0-6 4-10 10-10s10 4 10 10v14" />
      <path d="M30 40V31c0-3 1.8-5 4-5s4 2 4 5v9" />
      <path d="M6 40h36" />
      <path d="M19 6V3" />
    </>
  ],
  欧洲: [
    <>
      <path d="M9 40V20l5-4 5 4v20" />
      <path d="M29 40V20l5-4 5 4v20" />
      <path d="M19 40V26h10v14" />
      <path d="M24 26v-6M21 22h6" />
      <path d="M6 40h36" />
    </>,
    <>
      <path d="M8 40V22h10v18" />
      <path d="M22 40V14h6v26" />
      <path d="M32 40V24h8v16" />
      <path d="M8 22h10l-1-3h-8zM22 14h6l-1-3h-4zM32 24h8l-1-3h-6z" />
      <path d="M6 40h36" />
      <path d="M10 30h6M22 22h6M32 32h8" />
    </>,
    <>
      <path d="M6 26h36" />
      <path d="M8 26 24 16l16 10" />
      <path d="M12 26v14M20 26v14M28 26v14M36 26v14" />
      <path d="M8 40h32" />
    </>
  ],
  日本: [
    <>
      <path d="M8 14h32M11 14v10M37 14v10" />
      <path d="M13 24h22" />
      <path d="M24 24v16M18 32h12" />
      <path d="M6 40h36" />
    </>
  ],
  波斯: [
    <>
      <path d="M12 40V22c0-4 5.4-7 12-7s12 3 12 7v18" />
      <path d="M17 40V26c0-3 3.1-5 7-5s7 2 7 5v14" />
      <path d="M6 40h36" />
      <path d="M8 20V10M40 20V10" />
      <path d="M6 10h6M36 10h6" />
    </>
  ],
  朝鲜: [
    <>
      <path d="M9 22 24 13l15 9" />
      <path d="M13 22v16h22V22" />
      <path d="M6 38h36" />
      <path d="M18 38V28h12v10" />
    </>
  ],
  非洲: [
    <>
      <path d="M10 40v-8a6 6 0 0 1 12 0v8" />
      <path d="M7 30 16 20l9 10" />
      <path d="M26 40v-6a5 5 0 0 1 10 0v6" />
      <path d="M23 34 31 26l8 8" />
      <path d="M6 40h36" />
      <path d="M36 12a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />
    </>
  ],
  迦太基: [
    <>
      <path d="M20 36h14l-3-12H23z" />
      <path d="M27 24V10l8 8-8 6z" />
      <path d="M8 36c4 0 4 3 8 3s4-3 8-3" />
      <path d="M8 42c4 0 4 3 8 3s4-3 8-3" />
      <path d="M28 36c4 0 4 3 8 3s4-3 4-3" />
    </>
  ],
  美洲: [
    <>
      <path d="M10 40h28" />
      <path d="M14 40V32h20v8" />
      <path d="M17 32v-6h14v6" />
      <path d="M20 26v-6h8v6" />
      <path d="M24 20v-5" />
      <path d="M32 12a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z" />
    </>
  ]
}

const CIV_FALLBACK: ReactNode[] = [
  <>
    <path d="M7 36 18 16l8 12 6-8 9 16z" />
    <path d="M6 40h36" />
  </>
]

/** 同一文明里也会有几座不同的城：按人物编号错开地标，别让四幅画长成一个样 */
function civArt(civ: string | undefined, personId: string): ReactNode {
  const list = (civ && CIV_ART[civ]) || CIV_FALLBACK
  const seed = Number(personId.replace(/\D/g, '')) || 0
  return list[seed % list.length] ?? list[0]
}

interface MoonSameMomentProps {
  people: EpicGuessPerson[]
  /** 人物 id → 时间粮 */
  grains: Record<string, number>
  year?: string
}

export function MoonSameMoment({ people, grains, year }: MoonSameMomentProps) {
  if (people.length === 0) return null
  return (
    <section className="moon-moment" data-testid="moon-moment" aria-label="同一时刻 · 四座城">
      <header className="moon-moment-head">
        <strong>同一时刻</strong>
        <span>
          {year ? `${year} · ` : ''}
          四个人，四座城，同一片月亮
        </span>
      </header>
      <div className="moon-moment-rail">
        {people.map((person) => {
          const pin = personPin(person.id)
          return (
            <figure key={person.id} className="moon-moment-panel" data-civ={person.civ ?? '其他'}>
              <div className="moon-moment-scene">
                <span className="moon-moment-sun" aria-hidden="true" />
                <span className="moon-moment-ground" aria-hidden="true" />
                <svg className="moon-moment-glyph" viewBox="0 0 48 48" aria-hidden="true">
                  {civArt(person.civ, person.id)}
                </svg>
                <MoonArt
                  kind="people"
                  id={person.id}
                  alt={`${person.name}的画像`}
                  className="moon-moment-art"
                  fallback={person.emoji ?? '🌙'}
                />
              </div>
              <figcaption className="moon-moment-caption">
                <span className="moon-moment-city">{pin?.place ?? '不知何处'}</span>
                <span className="moon-moment-modern">{pin?.modern ?? ''}</span>
                <b>{person.name}</b>
                <em>{person.blurb}</em>
                <i>时间粮 {grains[person.id] ?? 0}</i>
              </figcaption>
            </figure>
          )
        })}
      </div>
    </section>
  )
}
