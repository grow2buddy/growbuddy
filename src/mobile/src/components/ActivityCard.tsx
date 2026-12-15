import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { Activity } from '@shared/types'
import { inkIconFor } from '../lib/ink-icon'

interface Props {
  activity: Activity
  done: boolean
  required: boolean
  weekCount: number
  onClick: () => void
}

const SPARKS = Array.from({ length: 10 })

export default function ActivityCard({ activity, done, required, weekCount, onClick }: Props) {
  const isWork = activity.type === 'work'
  const goal = Math.max(1, activity.weeklyGoal || 1)
  const ratio = Math.min(1, weekCount / goal)
  const prevDone = useRef(done)
  const [burst, setBurst] = useState(0)

  useEffect(() => {
    if (!prevDone.current && done) setBurst((value) => value + 1)
    prevDone.current = done
  }, [done])

  useEffect(() => {
    if (!burst) return
    const timer = window.setTimeout(() => setBurst(0), 900)
    return () => window.clearTimeout(timer)
  }, [burst])

  return (
    <button
      type="button"
      className={`activity-card ${done ? 'done' : ''} ${isWork ? 'work' : ''} ${
        burst ? 'just-done' : ''
      }`}
      onClick={onClick}
      aria-pressed={done}
    >
      <span
        className={`activity-emoji tone-${activity.category}`}
        data-ink-icon={inkIconFor(activity)}
        aria-hidden="true"
      >
        {activity.emoji || (isWork ? '🎨' : '✅')}
      </span>
      <span className="activity-title">
        <span className="activity-name">{activity.name}</span>
        {required && (
          <span
            className="activity-required"
            title={`必打卡，漏打扣 ${activity.penalty ?? 1} 枚勋章`}
          >
            必打卡
          </span>
        )}
      </span>
      <span className="activity-meta">
        {done ? (
          <span className="activity-done">今天已完成</span>
        ) : isWork ? (
          <span>记录一件作品</span>
        ) : (
          <span>点一下完成</span>
        )}
      </span>
      {!isWork && (
        <span className="activity-bar" aria-hidden="true">
          <span style={{ width: `${ratio * 100}%` }} />
        </span>
      )}
      <span className="activity-week">
        本周 {weekCount}/{goal}
        {isWork ? ' 件' : ' 次'}
      </span>
      {done && (
        <span className="activity-check" aria-hidden="true">
          ✓
        </span>
      )}
      {burst > 0 && (
        <span key={burst} className="activity-burst" aria-hidden="true">
          {SPARKS.map((_, index) => (
            <i
              key={index}
              style={
                {
                  '--angle': `${index * 36}deg`,
                  '--dist': `${28 + (index % 4) * 11}px`
                } as CSSProperties
              }
            />
          ))}
          <span className="burst-plus">+1</span>
        </span>
      )}
    </button>
  )
}
