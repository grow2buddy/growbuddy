import { pinPercent, type MoonPin } from '../../lib/epics/moonMap'

/**
 * 卡面上的「小地图位置点」：一张极简经纬网 + 一颗金点。
 * 不画海岸线——画不准的地图比不画更糟，位置点要的是「同一年他在世界的哪一角」。
 */
export function MoonPinView({ pin }: { pin: MoonPin }) {
  const { x, y } = pinPercent(pin)
  const cx = (x / 100) * 120
  const cy = (y / 100) * 62
  return (
    <figure className="moon-pin" data-testid="moon-pin" aria-label={`小地图位置点：${pin.place}，${pin.modern}`}>
      <svg className="moon-pin-map" viewBox="0 0 120 62" aria-hidden="true">
        <g className="moon-pin-grid">
          <path d="M20 0V62M40 0V62M60 0V62M80 0V62M100 0V62" />
          <path d="M0 15.5H120M0 31H120M0 46.5H120" />
        </g>
        <path className="moon-pin-equator" d="M0 27H120" />
        <circle className="moon-pin-halo" cx={cx} cy={cy} r="5.4" />
        <circle className="moon-pin-dot" cx={cx} cy={cy} r="2.4" />
      </svg>
      <figcaption>
        <b>{pin.place}</b>
        <span>{pin.modern}</span>
      </figcaption>
    </figure>
  )
}
