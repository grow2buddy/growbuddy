export function ProgressRing({
  percent,
  done,
  total
}: {
  percent: number
  done: number
  total: number
}) {
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const safe = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0))
  return (
    <div className="ring-wrap">
      <svg className="ring-svg" viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ring-track" cx="60" cy="60" r={radius} />
        <circle
          className="ring-value"
          cx="60"
          cy="60"
          r={radius}
          strokeDasharray={`${(circumference * safe) / 100} ${circumference}`}
        />
      </svg>
      <div className="ring-center">
        <span className="ring-number">{Math.round(safe)}%</span>
        <span className="ring-label">
          {done}/{total} 项
        </span>
      </div>
    </div>
  )
}
