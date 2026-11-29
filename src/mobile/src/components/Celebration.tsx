import type { CSSProperties } from 'react'

interface Props {
  show: boolean
}

const COLORS = ['#f4a259', '#5aa877', '#ffcf66', '#f4a8bd', '#9ecdf2', '#c7b5f0', '#f08a6a']

const PIECES = Array.from({ length: 30 }, (_, index) => {
  const drift = ((index * 37) % 120) - 60
  return {
    left: `${(index * 17 + 7) % 100}%`,
    background: COLORS[index % COLORS.length],
    animationDelay: `${(index % 9) * 0.055}s`,
    animationDuration: `${1.15 + (index % 6) * 0.12}s`,
    drift,
    size: index % 4 === 0 ? 10 : 8
  }
})

export default function Celebration({ show }: Props) {
  if (!show) return null
  return (
    <div className="celebration" aria-live="polite">
      <div className="celebration-pieces" aria-hidden="true">
        {PIECES.map((piece, index) => (
          <i
            key={index}
            style={
              {
                left: piece.left,
                background: piece.background,
                animationDelay: piece.animationDelay,
                animationDuration: piece.animationDuration,
                width: piece.size,
                '--drift': `${piece.drift}px`
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="celebration-card" role="status">
        <span className="celebration-emoji" aria-hidden="true">
          🎉
        </span>
        <strong>今天全部完成！</strong>
        <small>给自己一个大大的拥抱</small>
      </div>
    </div>
  )
}
