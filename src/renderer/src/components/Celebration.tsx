import { useEffect, useMemo } from 'react'
import { useApp } from '../store'
import { playCheckinSound } from '../lib/sound'
import { ActivityIcon } from './ActivityIcon'

const CONFETTI = ['⭐', '🎉', '✨', '🌟', '🎈', '💫', '🌈', '🍀', '💛', '💚']

export default function Celebration() {
  const { celebration, actions } = useApp()

  const pieces = useMemo(
    () =>
      Array.from({ length: 28 }, (_, index) => ({
        id: index,
        char: CONFETTI[index % CONFETTI.length],
        left: Math.random() * 96,
        delay: Math.random() * 0.5,
        duration: 1.4 + Math.random() * 1.2,
        size: 20 + Math.random() * 26,
        drift: (Math.random() - 0.5) * 160
      })),
    [celebration]
  )

  useEffect(() => {
    if (!celebration) return
    playCheckinSound(celebration.badgeRules.length > 0)
    const timer = window.setTimeout(
      () => actions.dismissCelebration(),
      celebration.badgeRules.length > 0 ? 4500 : 2600
    )
    return () => window.clearTimeout(timer)
  }, [celebration, actions])

  if (!celebration) return null

  return (
    <div className="celebration" onClick={actions.dismissCelebration} role="status" aria-live="polite">
      <div className="confetti-layer" aria-hidden="true">
        {pieces.map((piece) => (
          <span
            key={piece.id}
            className="confetti"
            style={{
              left: `${piece.left}%`,
              animationDelay: `${piece.delay}s`,
              animationDuration: `${piece.duration}s`,
              fontSize: `${piece.size}px`,
              ['--drift' as string]: `${piece.drift}px`
            }}
          >
            {piece.char}
          </span>
        ))}
      </div>

      <div className="celebration-card">
        <div className="celebration-emoji">
          <ActivityIcon activity={{ emoji: celebration.activityEmoji }} size={48} />
        </div>
        <h2>太棒啦！</h2>
        <p>
          {celebration.kind === 'goal'
            ? `完成目标「${celebration.activityName}」`
            : celebration.kind === 'epic'
              ? `装置完成「${celebration.activityName}」`
              : `完成「${celebration.activityName}」打卡 +1`}
        </p>
        {celebration.badgeRules.length > 0 && (
          <div className="new-badges">
            <span className="new-badge-label">🎊 获得新勋章</span>
            <div className="new-badge-row">
              {celebration.badgeRules.map((rule) => (
                <div key={rule.id} className={`new-badge tier-${rule.tier}`}>
                  <span>{rule.emoji}</span>
                  <strong>{rule.name}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
        <span className="celebration-tip">点一下继续</span>
      </div>
    </div>
  )
}
