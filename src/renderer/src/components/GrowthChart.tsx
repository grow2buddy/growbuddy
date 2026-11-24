import type { GrowthMetric } from '@shared/types'
import { formatCN } from '../lib/date'

const WIDTH = 320
const HEIGHT = 140
const PAD_LEFT = 34
const PAD_RIGHT = 12
const PAD_TOP = 16
const PAD_BOTTOM = 24

export default function GrowthChart({
  points,
  metric
}: {
  points: { date: string; value: number }[]
  metric: GrowthMetric
}) {
  if (points.length === 0) return null
  const values = points.map((point) => point.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM

  const coords = points.map((point, index) => {
    const x =
      points.length === 1
        ? PAD_LEFT + innerWidth / 2
        : PAD_LEFT + (index / (points.length - 1)) * innerWidth
    const y = PAD_TOP + innerHeight - ((point.value - min) / span) * innerHeight
    return { ...point, x, y }
  })

  const line = coords.map((point) => `${point.x},${point.y}`).join(' ')
  const first = points[0]
  const last = points[points.length - 1]

  return (
    <div className="growth-chart">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${metric.label}趋势图`}
      >
        <line
          x1={PAD_LEFT}
          y1={PAD_TOP + innerHeight}
          x2={WIDTH - PAD_RIGHT}
          y2={PAD_TOP + innerHeight}
          className="growth-chart-axis"
        />
        <text x={4} y={PAD_TOP + 6} className="growth-chart-label">
          {Math.round(max * 10) / 10}
        </text>
        <text x={4} y={PAD_TOP + innerHeight + 2} className="growth-chart-label">
          {Math.round(min * 10) / 10}
        </text>
        {points.length > 1 && <polyline points={line} className="growth-chart-line" />}
        {coords.map((point) => (
          <g key={`${point.date}-${point.value}`}>
            <circle cx={point.x} cy={point.y} r={4} className="growth-chart-point">
              <title>{`${formatCN(point.date)} ${point.value}${metric.unit}`}</title>
            </circle>
          </g>
        ))}
        <text x={PAD_LEFT} y={HEIGHT - 6} className="growth-chart-label">
          {formatCN(first.date).slice(5)}
        </text>
        {points.length > 1 && (
          <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 6} textAnchor="end" className="growth-chart-label">
            {formatCN(last.date).slice(5)}
          </text>
        )}
      </svg>
    </div>
  )
}
