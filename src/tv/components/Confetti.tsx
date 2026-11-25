import { useMemo } from 'react'

const COLORS = ['#F97316', '#F5B942', '#34A853', '#3B82F6', '#EC4899', '#8B5CF6', '#F43F5E']

export function Confetti({ pieces = 36 }: { pieces?: number }) {
  const items = useMemo(
    () =>
      Array.from({ length: pieces }, (_, index) => ({
        id: index,
        left: (index * 97) % 100,
        delay: ((index * 37) % 90) / 100,
        duration: 3.2 + ((index * 29) % 140) / 100,
        color: COLORS[index % COLORS.length],
        rotate: (index * 47) % 180
      })),
    [pieces]
  )
  return (
    <div className="confetti" aria-hidden="true">
      {items.map((item) => (
        <span
          key={item.id}
          className="confetti-piece"
          style={{
            left: `${item.left}%`,
            backgroundColor: item.color,
            animationDelay: `${item.delay}s`,
            animationDuration: `${item.duration}s`,
            transform: `rotate(${item.rotate}deg)`
          }}
        />
      ))}
    </div>
  )
}
