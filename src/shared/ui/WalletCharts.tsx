/**
 * 三张零依赖 SVG 图：余额趋势、收支柱状、钱包占比环形。
 * 桌面端与手机端共用，只接收已推导好的数据，不直接读库。
 */
import type { ReactNode } from 'react'

const INCOME = '#3f9d7c'
const EXPENSE = '#e07a5f'
const LINE = '#4c7bd9'
const GRID = 'rgba(120, 120, 120, 0.22)'
const PALETTE = ['#4c7bd9', '#3f9d7c', '#e0a23f', '#b56ad1', '#e07a5f', '#4fa3b8', '#8f9a4a']

function money(cents: number): string {
  const value = Math.max(0, Math.round(Number(cents) || 0))
  return `¥${(value / 100).toFixed(value % 100 === 0 ? 0 : 2)}`
}

function ChartShell({
  title,
  hint,
  warnings,
  children
}: {
  title: string
  hint?: string
  warnings?: string[]
  children: ReactNode
}) {
  return (
    <section className="wallet-chart card" aria-label={title}>
      <header className="wallet-chart-head">
        <strong>{title}</strong>
        {hint && <span>{hint}</span>}
      </header>
      {children}
      {warnings && warnings.length > 0 && (
        <p className="wallet-chart-warning" role="status">
          ⚠️ 数据异常已按 0 处理：{warnings.slice(0, 2).join('；')}
        </p>
      )}
    </section>
  )
}

export function WalletBalanceTrendChart({
  points,
  range,
  warnings
}: {
  points: { date: string; balance: number }[]
  range: 7 | 30 | 90
  warnings?: string[]
}) {
  const width = 520
  const height = 180
  const padX = 34
  const padY = 18
  const safe = points.map((point) => ({ ...point, balance: Math.max(0, point.balance) }))
  const max = Math.max(1, ...safe.map((point) => point.balance))
  const stepX = safe.length > 1 ? (width - padX * 2) / (safe.length - 1) : 0
  const yOf = (value: number) => height - padY - (value / max) * (height - padY * 2)
  const path = safe
    .map((point, index) => {
      const x = padX + index * stepX
      const y = yOf(point.balance)
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`
    })
    .join(' ')
  const area =
    safe.length > 0
      ? `${path} L${(padX + (safe.length - 1) * stepX).toFixed(2)},${height - padY} L${padX},${height - padY} Z`
      : ''
  const ticks = [0, Math.round(max / 2), max]
  return (
    <ChartShell title="余额趋势" hint={`最近 ${range} 天`} warnings={warnings}>
      <svg
        className="wallet-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`余额趋势，最近 ${range} 天`}
        data-testid="wallet-chart-balance"
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={padX}
              x2={width - padX}
              y1={yOf(tick)}
              y2={yOf(tick)}
              stroke={GRID}
              strokeDasharray="3 4"
            />
            <text x={4} y={yOf(tick) + 4} fontSize={10} fill="currentColor" opacity={0.65}>
              {money(tick)}
            </text>
          </g>
        ))}
        {area && <path d={area} fill={LINE} opacity={0.12} />}
        {path && <path d={path} fill="none" stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" />}
        {safe
          .filter((_, index) => index === safe.length - 1)
          .map((point, index) => (
            <circle
              key={`${point.date}-${index}`}
              cx={padX + (safe.length - 1) * stepX}
              cy={yOf(point.balance)}
              r={4}
              fill={LINE}
            />
          ))}
        {safe.length === 0 && (
          <text x={width / 2} y={height / 2} fontSize={12} textAnchor="middle" fill="currentColor">
            暂无余额数据
          </text>
        )}
      </svg>
    </ChartShell>
  )
}

export function WalletFlowChart({
  buckets,
  mode,
  warnings
}: {
  buckets: { key: string; label: string; income: number; expense: number }[]
  mode: 'month' | 'category'
  warnings?: string[]
}) {
  const width = 520
  const height = 190
  const padX = 34
  const padY = 18
  const max = Math.max(1, ...buckets.flatMap((bucket) => [bucket.income, bucket.expense]))
  const groupWidth = buckets.length > 0 ? (width - padX * 2) / buckets.length : 0
  const barWidth = Math.max(4, Math.min(18, groupWidth / 3))
  const baseline = height - padY
  const barHeight = (value: number) => (Math.max(0, value) / max) * (height - padY * 2)
  return (
    <ChartShell title="收支对比" hint={mode === 'month' ? '最近 6 个月' : '按分类'} warnings={warnings}>
      <svg
        className="wallet-chart-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="钱包收支对比柱状图"
        data-testid="wallet-chart-flow"
      >
        <line x1={padX} x2={width - padX} y1={baseline} y2={baseline} stroke={GRID} />
        {buckets.map((bucket, index) => {
          const center = padX + groupWidth * (index + 0.5)
          const incomeHeight = barHeight(bucket.income)
          const expenseHeight = barHeight(bucket.expense)
          return (
            <g key={bucket.key}>
              <rect
                x={center - barWidth - 2}
                y={baseline - incomeHeight}
                width={barWidth}
                height={incomeHeight}
                rx={2}
                fill={INCOME}
              >
                <title>{`${bucket.label} 收入 ${money(bucket.income)}`}</title>
              </rect>
              <rect
                x={center + 2}
                y={baseline - expenseHeight}
                width={barWidth}
                height={expenseHeight}
                rx={2}
                fill={EXPENSE}
              >
                <title>{`${bucket.label} 支出 ${money(bucket.expense)}`}</title>
              </rect>
              <text
                x={center}
                y={height - 4}
                fontSize={10}
                textAnchor="middle"
                fill="currentColor"
                opacity={0.72}
              >
                {bucket.label}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="wallet-chart-legend">
        <span>
          <i style={{ background: INCOME }} /> 收入
        </span>
        <span>
          <i style={{ background: EXPENSE }} /> 支出
        </span>
      </div>
    </ChartShell>
  )
}

export function WalletShareChart({
  slices,
  warnings
}: {
  slices: { walletId: string; label: string; value: number; percent: number }[]
  warnings?: string[]
}) {
  const size = 190
  const radius = 66
  const stroke = 22
  const center = size / 2
  const circumference = 2 * Math.PI * radius
  const total = slices.reduce((sum, slice) => sum + Math.max(0, slice.value), 0)
  let offset = 0
  return (
    <ChartShell title="钱包占比" hint="当前余额" warnings={warnings}>
      <div className="wallet-share-wrap">
        <svg
          className="wallet-chart-donut"
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="钱包余额占比环形图"
          data-testid="wallet-chart-share"
        >
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="none"
            stroke={GRID}
            strokeWidth={stroke}
          />
          {total > 0 &&
            slices.map((slice, index) => {
              const length = (Math.max(0, slice.value) / total) * circumference
              const circle = (
                <circle
                  key={slice.walletId}
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={PALETTE[index % PALETTE.length]}
                  strokeWidth={stroke}
                  strokeDasharray={`${length} ${circumference - length}`}
                  strokeDashoffset={-offset}
                  transform={`rotate(-90 ${center} ${center})`}
                >
                  <title>{`${slice.label} ${money(slice.value)}（${slice.percent}%）`}</title>
                </circle>
              )
              offset += length
              return circle
            })}
          <text x={center} y={center - 2} textAnchor="middle" fontSize={13} fill="currentColor">
            合计
          </text>
          <text x={center} y={center + 18} textAnchor="middle" fontSize={14} fontWeight={600} fill="currentColor">
            {money(total)}
          </text>
        </svg>
        <ul className="wallet-share-legend">
          {slices.map((slice, index) => (
            <li key={slice.walletId}>
              <i style={{ background: PALETTE[index % PALETTE.length] }} />
              <span>{slice.label}</span>
              <strong>{slice.percent}%</strong>
            </li>
          ))}
          {slices.length === 0 && <li className="muted">暂无钱包</li>}
        </ul>
      </div>
    </ChartShell>
  )
}
