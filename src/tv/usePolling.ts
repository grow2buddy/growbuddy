import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api'
import { nextPollDelayMs, TV_POLL_MAX_BACKOFF_MS } from './polling'

export interface PollingState<T> {
  data: T | null
  error: string
  loading: boolean
  /** 连续拉取失败次数，0 表示当前连通 */
  failStreak: number
  reload: () => Promise<void>
}

/**
 * 定时拉取电脑端数据；intervalMs 为 0 时只加载一次。
 * deps 变化（例如切换孩子）时立刻重新加载；连续失败按退避间隔重试，成功即恢复原节奏。
 */
export function usePolling<T>(
  loader: () => Promise<T>,
  intervalMs: number,
  deps: unknown[] = []
): PollingState<T> {
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [failStreak, setFailStreak] = useState(0)
  const streakRef = useRef(0)

  const reload = useCallback(async () => {
    try {
      const next = await loaderRef.current()
      streakRef.current = 0
      setFailStreak(0)
      setData(next)
      setError('')
    } catch (caught) {
      // 失败时保留上一份数据，避免电视画面因为一次抖动就整屏清空
      streakRef.current += 1
      setFailStreak(streakRef.current)
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    let timer = 0

    function schedule(): void {
      if (!alive || intervalMs <= 0) return
      const hidden = document.visibilityState === 'hidden'
      const delay = hidden
        ? Math.max(intervalMs, TV_POLL_MAX_BACKOFF_MS)
        : nextPollDelayMs(intervalMs, streakRef.current)
      timer = window.setTimeout(() => {
        void run()
      }, delay)
    }

    async function run(): Promise<void> {
      if (!alive) return
      if (document.visibilityState === 'hidden') {
        // 电视待机时不拉数据，只保留低频心跳，回到前台立刻补一次
        schedule()
        return
      }
      await reload()
      schedule()
    }

    function onVisibilityChange(): void {
      if (document.visibilityState !== 'visible') return
      window.clearTimeout(timer)
      void run()
    }

    document.addEventListener('visibilitychange', onVisibilityChange)
    void run()
    return () => {
      alive = false
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, reload, ...deps])

  return { data, error, loading, failStreak, reload }
}

/** 每秒刷新的时钟，用于倒计时与顶部时间 */
export function useTick(active: boolean): number {
  const [tick, setTick] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    const timer = window.setInterval(() => setTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [active])
  return tick
}
