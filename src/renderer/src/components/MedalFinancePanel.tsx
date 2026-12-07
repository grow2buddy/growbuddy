import { useMemo, useState } from 'react'
import type { AppData } from '@shared/types'
import { medalFinanceSeries, type MedalFinanceDay } from '../lib/medalFinance'
import { formatCN } from '../lib/date'

type Range = 7 | 30

const RANGES: { key: Range; label: string }[] = [
  { key: 7, label: '近 7 天' },
  { key: 30, label: '近 30 天' }
]

const WIDTH = 320
const HEIGHT = 140
const PAD_LEFT = 34
const PAD_RIGHT = 12
const PAD_TOP = 16
const PAD_BOTTOM = 24

function BalanceLine({ days }: { days: MedalFinanceDay[] }) {
  const values = days.map((day) => day.balance)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM

  const coords = days.map((day, index) => {
    const x =
      days.length === 1 ? PAD_LEFT + innerWidth / 2 : PAD_LEFT + (index / (days.length - 1)) * innerWidth
    const y = PAD_TOP + innerHeight - ((day.balance - min) / span) * innerHeight
    return { ...day, x, y }
  })
  const line = coords.map((point) => `${point.x},${point.y}`).join(' ')

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="勋章结余走势">
      <line
        x1={PAD_LEFT}
        y1={PAD_TOP + innerHeight}
        x2={WIDTH - PAD_RIGHT}
        y2={PAD_TOP + innerHeight}
        className="mfs-axis"
      />
      <text x={4} y={PAD_TOP + 6} className="mfs-label">
        {Math.round(max)}
      </text>
      <text x={4} y={PAD_TOP + innerHeight + 2} className="mfs-label">
        {Math.round(min)}
      </text>
      {days.length > 1 && <polyline points={line} className="mfs-line" />}
      {coords.map((point) => (
        <g key={`${point.date}-${point.balance}`}>
          <circle cx={point.x} cy={point.y} r={4} className="mfs-point">
            <title>{`${formatCN(point.date)} 结余 ${point.balance} 枚`}</title>
          </circle>
        </g>
      ))}
      <text x={PAD_LEFT} y={HEIGHT - 6} className="mfs-label">
        {formatCN(days[0].date).slice(5)}
      </text>
      {days.length > 1 && (
        <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 6} textAnchor="end" className="mfs-label">
          {formatCN(days[days.length - 1].date).slice(5)}
        </text>
      )}
    </svg>
  )
}

export default function MedalFinancePanel({ data, childId }: { data: AppData; childId: string }) {
  const [range, setRange] = useState<Range>(7)
  const summary = useMemo(() => medalFinanceSeries(data, childId, range), [data, childId, range])
  const netLabel = summary.net >= 0 ? `+${summary.net}` : `${summary.net}`

  return (
    <div className="medal-finance">
      <div className="medal-finance-head">
        <h4>勋章收支与结余</h4>
        <div className="adjust-mode" role="tablist" aria-label="统计区间">
          {RANGES.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`adjust-mode-btn ${range === item.key ? 'active plus' : ''}`}
              onClick={() => setRange(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="medal-finance-stats">
        <div className="mfs-stat income">
          <span>收入</span>
          <strong>+{summary.income}</strong>
        </div>
        <div className="mfs-stat expense">
          <span>支出</span>
          <strong>−{summary.expense}</strong>
        </div>
        <div className="mfs-stat balance">
          <span>当前结余</span>
          <strong>{summary.endBalance}</strong>
          <em>区间净额 {netLabel}</em>
        </div>
      </div>

      <BalanceLine days={summary.days} />
    </div>
  )
}
