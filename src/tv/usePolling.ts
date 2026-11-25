import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from './api'

export interface PollingState<T> {
  data: T | null
  error: string
  loading: boolean
  reload: () => Promise<void>
}

/**
 * 定时拉取电脑端数据；intervalMs 为 0 时只加载一次。
 * deps 变化（例如切换孩子）时立刻重新加载。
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

  const reload = useCallback(async () => {
    try {
      const next = await loaderRef.current()
      setData(next)
      setError('')
    } catch (caught) {
      setError(messageOf(caught))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let alive = true
    const run = async (): Promise<void> => {
      if (!alive) return
      await reload()
    }
    void run()
    if (intervalMs <= 0) {
      return () => {
        alive = false
      }
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void run()
    }, intervalMs)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalMs, reload, ...deps])

  return { data, error, loading, reload }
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
