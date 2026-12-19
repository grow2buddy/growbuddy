import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from 'react'
import type { AppData } from '@shared/types'
import { settleAllowances } from '../allowance'
import { calibrateBadges } from '../badges'
import { nowISO, todayKey } from '../date'
import { normalizeHabitRooms, habitSettings } from '@shared/habits'
import { createFragmentState } from '@shared/fragments'
import { createSeedData } from '../seed'
import { isDesktop, loadData, normalizeData, saveData } from '../storage'
import { isTimerEnded } from '../timer'
import { playReminderSound, playTimerEndSound, playTimerWarningSound } from '../sound'
import { allowanceGrantMessage } from './helpers'

interface RuntimeEffectsDeps {
  commit: (next: AppData) => void
  ready: boolean
  data: AppData | null
  toast: string | null
  setToast: Dispatch<SetStateAction<string | null>>
  dataRef: MutableRefObject<AppData | null>
  setReady: Dispatch<SetStateAction<boolean>>
}

/** 数据加载、跨天结算、计时器事件与保存失败提示等运行时副作用，集中在一个钩子里按原顺序注册 */
export function useStoreRuntimeEffects({
  commit,
  ready,
  data,
  toast,
  setToast,
  dataRef,
  setReady
}: RuntimeEffectsDeps): void {
  useEffect(() => {
    let alive = true
    void (async () => {
      let initial: AppData
      try {
        window.babyAPI?.perfMark?.('renderer-data-load-start', Date.now())
        const stored = await loadData()
        // 启动耗时埋点：读库往返耗时（含主进程 IPC 与库初始化）
        window.babyAPI?.perfMark?.('renderer-data-loaded', Date.now())
        initial = stored ? normalizeData(stored) : createSeedData()
      } catch (error) {
        // 数据损坏时不能一直卡在加载页：退回空种子数据让界面先可用，再把错误报给主进程日志
        console.error('初始化数据失败，已退回默认数据', error)
        initial = createSeedData()
      }
      if (!alive) return
      const settled = settleAllowances(initial)
      // 老数据没有碎片状态时，先按孩子补一份默认状态，落库后开箱 / 装备才不会丢
      if (!Array.isArray(settled.data.fragmentStates) || settled.data.fragmentStates.length === 0) {
        settled.data.fragmentStates = (settled.data.children ?? []).map((child) =>
          createFragmentState(child.id, todayKey())
        )
      }
      // 启动时做一次全量勋章校准：收回数据变动后失效的勋章，补发历史周期/连续类漏发勋章
      const calibrated = calibrateBadges(settled.data)
      commit(calibrated.data)
      setReady(true)
      const notes: string[] = []
      if (settled.grants.length > 0) {
        notes.push(allowanceGrantMessage(settled.grants, initial.children))
      }
      const addedMedals = calibrated.added.reduce((sum, award) => sum + (award.medals ?? 1), 0)
      const pendingMedals = calibrated.pending.reduce((sum, award) => sum + (award.medals ?? 1), 0)
      if (addedMedals > 0 || pendingMedals > 0) {
        const parts: string[] = []
        if (addedMedals > 0) parts.push(`补发 ${addedMedals} 枚`)
        if (pendingMedals > 0) parts.push(`发现 ${pendingMedals} 枚待核对`)
        notes.push(`勋章校准：${parts.join('，')}`)
      }
      if (notes.length > 0) setToast(notes.join('；'))
    })()
    return () => {
      alive = false
    }
  }, [commit])

  // 家庭空间：仅首次从米家房间自动导入一次，之后全端共用同一份清单（不再每次打开弹窗读米家）
  const roomsImported = useRef(false)
  useEffect(() => {
    if (!ready || roomsImported.current) return
    roomsImported.current = true
    const api = window.babyAPI
    if (!api?.miListHomes) return
    const current = dataRef.current
    if (!current) return
    if (normalizeHabitRooms(habitSettings(current).rooms).length > 0) return
    void api
      .miListHomes()
      .then((homes) => {
        const names: string[] = []
        for (const home of homes ?? []) {
          for (const room of home.rooms ?? []) names.push(room.name ?? '')
        }
        const rooms = normalizeHabitRooms(names)
        if (rooms.length === 0) return
        const latest = dataRef.current
        if (!latest) return
        const base = habitSettings(latest)
        // 期间用户可能已经手动加了空间，有则不再覆盖，避免自动导入把手工内容挤掉
        if (normalizeHabitRooms(base.rooms).length > 0) return
        commit({ ...latest, settings: { ...latest.settings, habit: { ...base, rooms } } })
      })
      .catch(() => {
        /* 未登录米家或网络异常：保持空，弹窗自动退回常用位置 */
      })
  }, [ready, commit])

  // 跨天或应用恢复可见时补结算漏打（当天不结算，次日生效）
  useEffect(() => {
    if (!ready) return
    let last = todayKey()
    const settleIfNewDay = () => {
      const today = todayKey()
      if (today === last) return
      last = today
      const current = dataRef.current
      if (!current) return
      const settled = settleAllowances(current, today)
      commit(settled.data)
      if (settled.grants.length > 0) {
        setToast(allowanceGrantMessage(settled.grants, settled.data.children))
      }
    }
    const handle = window.setInterval(settleIfNewDay, 60000)
    const onVisible = () => {
      if (document.visibilityState === 'visible') settleIfNewDay()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(handle)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [ready, commit])

  useEffect(() => {
    if (!ready || !data) return
    const timer = window.setTimeout(() => {
      void saveData(data)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [data, ready])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 2400)
    return () => window.clearTimeout(timer)
  }, [toast])

  // 写库失败要让人看得见：静默失败等于悄悄丢数据（GB-001 的兜底提示）
  useEffect(() => {
    let lastAt = 0
    const onSaveFailed = (): void => {
      const now = Date.now()
      if (now - lastAt < 60_000) return
      lastAt = now
      setToast('保存到本地库失败，本次改动可能没有写入，请检查磁盘空间或重启应用')
    }
    window.addEventListener('growbuddy:save-failed', onSaveFailed)
    return () => window.removeEventListener('growbuddy:save-failed', onSaveFailed)
  }, [])

  // 主进程计时调度到点/临期时推送事件，这里同步数据并提示
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onTimer) return
    return api.onTimer((event) => {
      const current = dataRef.current
      if (!current) return
      const timer = (current.timers ?? []).find((item) => item.id === event.timerId)
      if (!timer) return
      if (event.phase === 'warn') {
        if (timer.warnedAt) return
        commit({
          ...current,
          timers: current.timers.map((item) =>
            item.id === event.timerId ? { ...item, warnedAt: nowISO() } : item
          )
        })
        playTimerWarningSound()
      } else {
        if (timer.status !== 'running') return
        commit({
          ...current,
          timers: current.timers.map((item) =>
            item.id === event.timerId
              ? {
                  ...item,
                  status: 'finished',
                  endedAt: nowISO(),
                  actionResult: event.actionResult,
                  actionError: event.actionError
                }
              : item
          )
        })
        playTimerEndSound()
      }
      setToast(event.message)
    })
  }, [commit])

  // 小爱播报没送达（未登录 / 没选音箱 / 超时或失败）时改用本地响铃，别让提醒静默失败
  useEffect(() => {
    const api = window.babyAPI
    if (!api?.onMiReminderFallback) return
    return api.onMiReminderFallback((event) => {
      playReminderSound()
      setToast(event.message)
    })
  }, [setToast])

  // 浏览器/Android 没有主进程调度，本地兜底检测到点
  useEffect(() => {
    if (isDesktop()) return
    const fired = new Set<string>()
    const tick = (): void => {
      const current = dataRef.current
      if (!current) return
      const expired = (current.timers ?? []).filter(
        (timer) => timer.status === 'running' && isTimerEnded(timer)
      )
      if (expired.length === 0) return
      const ids = new Set(expired.map((timer) => timer.id))
      commit({
        ...current,
        timers: current.timers.map((timer) =>
          ids.has(timer.id)
            ? {
                ...timer,
                status: 'finished',
                endedAt: nowISO(),
                actionResult: 'skipped'
              }
            : timer
        )
      })
      for (const timer of expired) {
        if (fired.has(timer.id)) continue
        fired.add(timer.id)
        playTimerEndSound()
        setToast(`「${timer.title}」时间到啦`)
      }
    }
    tick()
    const handle = window.setInterval(tick, 1000)
    return () => window.clearInterval(handle)
  }, [commit])
}
