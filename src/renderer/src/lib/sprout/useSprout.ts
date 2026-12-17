import { useCallback, useEffect, useRef, useState } from 'react'
import type { SproutSettings } from '@shared/types'
import {
  createInitialState,
  diffSproutState,
  emitSproutTelemetry,
  emptyBudget,
  reduce,
  rollBudget,
  type ReduceContext,
  type SproutBudget,
  type SproutEffect,
  type SproutEvent,
  type SproutHiddenReason,
  type SproutPage,
  type SproutState
} from '@shared/sprout'

/**
 * 把角色内核接到 React 上。
 *
 * 只做三件事：
 * 1. 持有 state，dispatch 走纯函数 reduce；
 * 2. 执行 effects（声音 / 粒子 / 播报 / 打开语音）；
 * 3. 把每日配额存到 localStorage，重开应用不清零（跨天由 reduce 自己清）。
 */

const BUDGET_PREFIX = 'growbuddy-sprout-budget-v1'

function budgetKey(childId: string | null | undefined): string {
  return `${BUDGET_PREFIX}:${childId ?? 'all'}`
}

function loadBudget(childId: string | null | undefined, now: number): SproutBudget | null {
  try {
    const raw = window.localStorage.getItem(budgetKey(childId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SproutBudget>
    if (!parsed || typeof parsed !== 'object') return null
    return rollBudget(
      {
        ...emptyBudget(now),
        ...parsed,
        recentTurns: Array.isArray(parsed.recentTurns) ? parsed.recentTurns : [],
        introduced: Array.isArray(parsed.introduced) ? parsed.introduced : []
      },
      now
    )
  } catch {
    return null
  }
}

function saveBudget(childId: string | null | undefined, budget: SproutBudget): void {
  try {
    window.localStorage.setItem(budgetKey(childId), JSON.stringify(budget))
  } catch {
    // 隐私模式 / 配额满：不存也不影响使用
  }
}

export interface SproutHandlers {
  onSpeak?: (text: string) => void
  onStopSpeak?: () => void
  onOpenVoice?: () => void
  onSound?: (name: 'pop' | 'cheer' | 'sad' | 'wake') => void
  onNavigate?: (page: SproutPage) => void
  onParticle?: (emoji: string) => void
}

export interface UseSproutOptions {
  page: SproutPage
  settings: SproutSettings
  childId?: string | null
  childName?: string
  remaining?: number
  hiddenReason: SproutHiddenReason | null
  handlers: SproutHandlers
}

export interface UseSproutResult {
  state: SproutState
  dispatch: (event: SproutEvent) => void
}

export function useSprout(options: UseSproutOptions): UseSproutResult {
  const { page, settings, childId, childName, remaining, hiddenReason, handlers } = options

  const [state, setState] = useState<SproutState>(() => {
    const now = Date.now()
    const initial = createInitialState(now, page, settings)
    const saved = loadBudget(childId, now)
    return saved ? { ...initial, budget: saved } : initial
  })

  const stateRef = useRef(state)
  const handlersRef = useRef(handlers)
  handlersRef.current = handlers

  const ctxRef = useRef<ReduceContext>({
    now: Date.now(),
    settings,
    childName,
    remaining,
    hiddenReason
  })
  ctxRef.current = {
    now: Date.now(),
    settings,
    childName,
    remaining,
    hiddenReason
  }

  const runEffects = useCallback((effects: SproutEffect[]) => {
    const api = handlersRef.current
    for (const effect of effects) {
      switch (effect.kind) {
        case 'sound':
          api.onSound?.(effect.name)
          break
        case 'particle':
          api.onParticle?.(effect.emoji)
          break
        case 'speak':
          api.onSpeak?.(effect.text)
          break
        case 'stopSpeak':
          api.onStopSpeak?.()
          break
        case 'openVoice':
          api.onOpenVoice?.()
          break
        case 'navigate':
          api.onNavigate?.(effect.page)
          break
        default:
          break
      }
    }
  }, [])

  const dispatch = useCallback(
    (event: SproutEvent) => {
      const current = stateRef.current
      const result = reduce(current, event, ctxRef.current)
      stateRef.current = result.state
      setState(result.state)
      if (result.state.budget !== current.budget) {
        saveBudget(childId, result.state.budget)
      }
      // 出现 / 隐藏 / 冒了新气泡：比较前后两帧，两端共用同一份判定
      const { dailyBubbles } = ctxRef.current.settings
      for (const item of diffSproutState(current, result.state, {
        remainingBubbles: Math.max(0, dailyBubbles - result.state.budget.bubbles)
      })) {
        emitSproutTelemetry(item)
      }
      runEffects(result.effects)
    },
    [childId, runEffects]
  )

  // 页面切换：进入新页面
  useEffect(() => {
    dispatch({ type: 'enter', page })
    // 只在页面变化时触发
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page])

  // 外部隐藏条件
  useEffect(() => {
    if (hiddenReason) dispatch({ type: 'hide', reason: hiddenReason })
    else dispatch({ type: 'show' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hiddenReason])

  // 静置入睡：一个低频心跳，不驱动动画
  useEffect(() => {
    const timer = window.setInterval(() => {
      dispatch({ type: 'idle', ms: Date.now() - stateRef.current.lastActiveAt })
    }, 20_000)
    return () => window.clearInterval(timer)
  }, [dispatch])

  // 切换孩子：配额与台词都换人
  useEffect(() => {
    const now = Date.now()
    const saved = loadBudget(childId, now)
    dispatch({ type: 'budget', budget: saved ?? emptyBudget(now) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [childId])

  // 家长改静音：立刻停掉正在播的那句
  useEffect(() => {
    dispatch({ type: 'mute', muted: settings.muted })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.muted])

  return { state, dispatch }
}
