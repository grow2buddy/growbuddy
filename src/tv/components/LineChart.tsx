import type { TvGrowthMetricPoint } from '@shared/tv'

interface Props {
  points: TvGrowthMetricPoint[]
  unit: string
  lowerIsBetter?: boolean
}

const WIDTH = 640
const HEIGHT = 248
const PAD_X = 46
const PAD_TOP = 22
const PAD_BOTTOM = 30

/** 轻量 SVG 折线图，避免引入图表库，兼容 Chrome 69 */
export function LineChart({ points, unit, lowerIsBetter }: Props) {
  if (points.length === 0) {
    return <div className="chart-empty">还没有测量记录，量一次身高体重就会出现在这里</div>
  }

  const values = points.map((point) => point.value)
  let min = Math.min(...values)
  let max = Math.max(...values)
  if (max === min) {
    const pad = Math.max(Math.abs(max) * 0.08, 1)
    min -= pad
    max += pad
  } else {
    const pad = (max - min) * 0.16
    min -= pad
    max += pad
  }
  const span = max - min || 1
  const innerWidth = WIDTH - PAD_X * 2
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM
  const xOf = (index: number): number =>
    points.length === 1 ? WIDTH / 2 : PAD_X + (innerWidth * index) / (points.length - 1)
  const yOf = (value: number): number => PAD_TOP + innerHeight * (1 - (value - min) / span)

  const line = points.map((point, index) => `${xOf(index)},${yOf(point.value)}`).join(' ')
  const area = `${PAD_X},${PAD_TOP + innerHeight} ${line} ${xOf(points.length - 1)},${PAD_TOP + innerHeight}`
  const gridValues = [0, 0.25, 0.5, 0.75, 1]
  const last = points[points.length - 1]

  return (
    <svg
      className="chart-svg"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label={`${last.value}${unit} 趋势`}
    >
      <defs>
        <linearGradient id="tv-chart-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f97316" stopOpacity="0.26" />
          <stop offset="100%" stopColor="#f97316" stopOpacity="0" />
        </linearGradient>
      </defs>
      {gridValues.map((ratio) => {
        const y = PAD_TOP + innerHeight * ratio
        const value = max - span * ratio
        return (
          <g key={ratio}>
            <line className="chart-grid" x1={PAD_X} y1={y} x2={WIDTH - 12} y2={y} />
            <text className="chart-label" x={PAD_X - 8} y={y + 4} textAnchor="end">
              {Math.round(value * 10) / 10}
            </text>
          </g>
        )
      })}
      <polygon points={area} fill="url(#tv-chart-area)" />
      <polyline className="chart-line" points={line} />
      {points.map((point, index) => (
        <circle
          key={`${point.date}-${index}`}
          className="chart-dot"
          cx={xOf(index)}
          cy={yOf(point.value)}
          r={index === points.length - 1 ? 6 : 4}
        />
      ))}
      <text className="chart-label" x={PAD_X} y={HEIGHT - 8} textAnchor="start">
        {points[0].date.slice(5)}
      </text>
      {points.length > 1 ? (
        <text className="chart-label" x={WIDTH - 12} y={HEIGHT - 8} textAnchor="end">
          {last.date.slice(5)}
        </text>
      ) : null}
      <text className="chart-label" x={WIDTH - 12} y={PAD_TOP + 12} textAnchor="end">
        {last.value}
        {unit}
        {lowerIsBetter ? '（越低越好）' : ''}
      </text>
    </svg>
  )
}
