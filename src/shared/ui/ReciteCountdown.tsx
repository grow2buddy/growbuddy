import type { ReactNode } from 'react'

export interface ReciteCountdownProps {
  /** 当前读数 3、2、1；0 由调用方切换阶段，不再渲染 */
  count: number
  hint?: string
  /** 倒计时下面要放的东西：音量条、取消按钮等 */
  children?: ReactNode
}

/**
 * 开始背诵前的 3-2-1：数字弹入 + 光圈扫过，给小孩一个明确的「马上要开口」信号。
 * 结构固定，样式在 @shared/ui/recite-ui.css，桌面与手机同一套观感。
 */
export function ReciteCountdown({ count, hint = '深呼吸，看着画面，大声背', children }: ReciteCountdownProps) {
  return (
    <div className="recite-countdown" data-testid="recite-countdown" data-step={count}>
      <div className="recite-countdown-ring" aria-hidden="true">
        <span key={count} className="recite-countdown-num">
          {count}
        </span>
      </div>
      <p className="recite-countdown-tip" role="status">
        {count > 0 ? `${count} · ${hint}` : hint}
      </p>
      {children}
    </div>
  )
}
