import {
  RECITE_METER_BARS,
  reciteMeterLabel,
  reciteMeterLit,
  reciteMeterTone
} from './reciteMeterModel'

export interface ReciteMeterProps {
  /** 当前音量 0~1 */
  level: number
  /** 当前峰值 0~1，用来判断爆音 */
  peak: number
  /** 紧凑模式：小芽对话这种空间小的地方只留条和短文案 */
  compact?: boolean
  className?: string
}

/**
 * 实时音量条：背诗和和小芽说话共用一套观感。
 * 逐格点亮 + 一行人话提示，孩子自己就能看出声音够不够。
 */
export function ReciteMeter({ level, peak, compact = false, className }: ReciteMeterProps) {
  const tone = reciteMeterTone(level, peak)
  const lit = reciteMeterLit(level)
  const percent = Math.round(Math.max(0, Math.min(1, level)) * 100)
  const label = reciteMeterLabel(tone, compact)
  const classes = ['recite-meter', `is-${tone}`]
  if (compact) classes.push('is-compact')
  if (className) classes.push(className)

  return (
    <div
      className={classes.join(' ')}
      data-testid="recite-meter"
      data-level={percent}
      data-tone={tone}
      role="meter"
      aria-label="麦克风音量"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
    >
      <div className="recite-meter-bars" aria-hidden="true">
        {Array.from({ length: RECITE_METER_BARS }, (_, index) => (
          <span
            key={index}
            className={`recite-meter-bar${index < lit ? ' is-on' : ''}`}
            style={{ height: `${28 + (index / (RECITE_METER_BARS - 1)) * 72}%` }}
          />
        ))}
      </div>
      <div className="recite-meter-meta">
        <span className="recite-meter-value">{percent}%</span>
        <span className="recite-meter-label">{label}</span>
      </div>
    </div>
  )
}
