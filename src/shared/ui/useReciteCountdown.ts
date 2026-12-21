import { useCallback, useEffect, useRef, useState } from 'react'

export interface ReciteCountdownOptions {
  /** 从几开始数，默认 3 */
  steps?: number
  /** 每一格多少毫秒，默认 750 */
  intervalMs?: number
}

/**
 * 「3、2、1、开始」的倒计时状态机。
 *
 * 桌面背诵板和手机背诵页共用：开始前先用它数三格，数到 0 再让录音正式计时，
 * 免得孩子还在清嗓子就被算进时长。
 */
export function useReciteCountdown({ steps = 3, intervalMs = 750 }: ReciteCountdownOptions = {}) {
  const [count, setCount] = useState(0)
  const remainingRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = null
    remainingRef.current = 0
    setCount(0)
  }, [])

  const begin = useCallback(
    (onDone: () => void) => {
      stop()
      const total = Math.max(1, Math.round(steps))
      remainingRef.current = total
      setCount(total)
      timerRef.current = setInterval(() => {
        remainingRef.current -= 1
        setCount(Math.max(0, remainingRef.current))
        if (remainingRef.current > 0) return
        if (timerRef.current) clearInterval(timerRef.current)
        timerRef.current = null
        onDone()
      }, Math.max(200, intervalMs))
    },
    [intervalMs, steps, stop]
  )

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current)
      timerRef.current = null
    }
  }, [])

  return { count, begin, stop }
}
