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
const HEIGHT = 104
const PAD_LEFT = 34
const PAD_RIGHT = 10
const PAD_TOP = 12
const PAD_BOTTOM = 18

type SeriesKey = 'income' | 'expense' | 'balance'

const SERIES: { key: SeriesKey; label: string; className: string }[] = [
  { key: 'income', label: '收入', className: 'series-income' },
  { key: 'expense', label: '支出', className: 'series-expense' },
  { key: 'balance', label: '结余', className: 'series-balance' }
]

function SeriesChart({ days }: { days: MedalFinanceDay[] }) {
  const values = days.flatMap((day) => [day.income, day.expense, day.balance])
  const min = Math.min(...values, 0)
  const max = Math.max(...values, 0)
  const span = max - min || 1
  const innerWidth = WIDTH - PAD_LEFT - PAD_RIGHT
  const innerHeight = HEIGHT - PAD_TOP - PAD_BOTTOM

  const yByKey: Record<SeriesKey, (point: MedalFinanceDay) => number> = {
    income: (day) => PAD_TOP + innerHeight - ((day.income - min) / span) * innerHeight,
    expense: (day) => PAD_TOP + innerHeight - ((day.expense - min) / span) * innerHeight,
    balance: (day) => PAD_TOP + innerHeight - ((day.balance - min) / span) * innerHeight
  }

  const coords = days.map((day, index) => {
    const x =
      days.length === 1 ? PAD_LEFT + innerWidth / 2 : PAD_LEFT + (index / (days.length - 1)) * innerWidth
    return { ...day, x, yIncome: yByKey.income(day), yExpense: yByKey.expense(day), yBalance: yByKey.balance(day) }
  })

  const lineOf = (key: SeriesKey) => coords.map((point) => `${point.x},${yByKey[key](point)}`).join(' ')

  return (
    <div className="mfs-chart-wrap">
      <div className="mfs-legend" aria-hidden="true">
        {SERIES.map((item) => (
          <span key={item.key} className={`mfs-legend-item ${item.className}`}>
            <i />
            {item.label}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="勋章收入、支出与结余走势">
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
        {SERIES.map((item) => (
          <polyline
            key={item.key}
            points={lineOf(item.key)}
            className={`mfs-line ${item.className}`}
          />
        ))}
        {coords.map((point) => (
          <g key={`${point.date}-${point.balance}`}>
            {SERIES.map((item) => (
              <circle
                key={item.key}
                cx={point.x}
                cy={yByKey[item.key](point)}
                r={item.key === 'balance' ? 3.2 : 2.8}
                className={`mfs-point ${item.className}`}
              >
                <title>{`${formatCN(point.date)} ${item.label} ${point[item.key]} 枚`}</title>
              </circle>
            ))}
          </g>
        ))}
        <text x={PAD_LEFT} y={HEIGHT - 5} className="mfs-label">
          {formatCN(days[0].date).slice(5)}
        </text>
        {days.length > 1 && (
          <text x={WIDTH - PAD_RIGHT} y={HEIGHT - 5} textAnchor="end" className="mfs-label">
            {formatCN(days[days.length - 1].date).slice(5)}
          </text>
        )}
      </svg>
    </div>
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

      <SeriesChart days={summary.days} />
    </div>
  )
}
