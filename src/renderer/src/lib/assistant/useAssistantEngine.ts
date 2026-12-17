import { useCallback, useEffect, useRef, useState } from 'react'
import type { AssistantDigestScope } from '@shared/types'
import { dateKey, isDigestDue, isReminderDue, weekKey } from '@shared/ai/time'
import { isTaskDue, taskDueKey } from '@shared/ai/task'
import { useApp } from '../../store'
import { isDesktop } from '../storage'
import { playTimerWarningSound } from '../sound'
import { runDigestForAll } from './engine'
import { requestSchoolReminder } from './phase2'
import { openCoachCardFromNotification, runCoachEvaluation, type CoachEvaluateEvent } from './coach'

interface EngineOptions {
  onOpenAssistant: () => void
  /** 教练通知点击：打开家长中心「今日动态」 */
  onOpenParentDaily?: () => void
}

export function useAssistantEngine({ onOpenAssistant, onOpenParentDaily }: EngineOptions): {
  running: boolean
  lastError: string | null
} {
  const { data, actions } = useApp()
  const dataRef = useRef(data)
  const actionsRef = useRef(actions)
  const openRef = useRef(onOpenAssistant)
  const openDailyRef = useRef(onOpenParentDaily)
  const [running, setRunning] = useState(false)
  const [lastError, setLastError] = useState<string | null>(null)
  const digestPending = useRef(0)

  useEffect(() => {
    dataRef.current = data
  }, [data])
  useEffect(() => {
    actionsRef.current = actions
  }, [actions])
  useEffect(() => {
    openRef.current = onOpenAssistant
  }, [onOpenAssistant])
  useEffect(() => {
    openDailyRef.current = onOpenParentDaily
  }, [onOpenParentDaily])

  const handleDigest = useCallback(async (scope: AssistantDigestScope) => {
    const current = dataRef.current
    if (!current) return
    digestPending.current += 1
    setRunning(true)
    try {
      const result = await runDigestForAll(current, actionsRef.current, scope)
      setLastError(result.error ?? null)
      actionsRef.current.showToast(
        !result.aiEnabled
          ? '已生成本地统计总结（AI 未启用）'
          : result.usedAI
            ? 'AI 总结已更新'
            : 'AI 调用失败，已用本地统计'
      )
    } finally {
      digestPending.current = Math.max(0, digestPending.current - 1)
      if (digestPending.current === 0) setRunning(false)
    }
  }, [])

  const handleCoach = useCallback(async (event: CoachEvaluateEvent) => {
    const current = dataRef.current
    if (!current) return
    try {
      await runCoachEvaluation(current, actionsRef.current, event)
    } catch (error) {
      setLastError(error instanceof Error ? error.message : '成长教练评估失败')
    }
  }, [])

  const handleSchool = useCallback(async () => {
    const current = dataRef.current
    if (!current) return
    setRunning(true)
    try {
      const result = await requestSchoolReminder(current, actionsRef.current.saveInsight)
      // 无论成功与否都记录日期，避免每分钟重试反复产生模型费用
      actionsRef.current.updateAssistantSettings({ lastSchoolReminderDate: dateKey(new Date()) })
      if (result.ok) actionsRef.current.showToast('今日上学提醒已生成')
      else setLastError(result.error ?? null)
    } finally {
      setRunning(false)
    }
  }, [])

  // 主进程定时推送：提醒、总结、上学提醒、通知点击打开助手
  useEffect(() => {
    const api = window.babyAPI
    if (!api) return
    const offReminder = api.onAssistantReminder?.((event) => {
      actionsRef.current.markReminderFired(event.key)
      actionsRef.current.showToast(event.message)
      playTimerWarningSound()
    })
    const offDigest = api.onAssistantDigest?.((event) => {
      void handleDigest(event.scope)
    })
    const offOpen = api.onAssistantOpen?.(() => openRef.current())
    const offSchool = api.onAssistantSchool?.(() => {
      void handleSchool()
    })
    const offCoach = api.onCoachEvaluate?.((event) => {
      void handleCoach(event)
    })
    const offCoachOpen = api.onCoachOpen?.((event) => {
      const current = dataRef.current
      if (current) openCoachCardFromNotification(event.insightId, current, actionsRef.current)
      ;(openDailyRef.current ?? openRef.current)()
    })
    return () => {
      offReminder?.()
      offDigest?.()
      offOpen?.()
      offSchool?.()
      offCoach?.()
      offCoachOpen?.()
    }
  }, [handleCoach, handleDigest, handleSchool])

  // 浏览器 / Android 无主进程调度，本地兜底检查提醒与总结时间
  useEffect(() => {
    if (isDesktop()) return
    const tick = (): void => {
      const current = dataRef.current
      if (!current) return
      const assistant = current.settings.assistant
      if (!assistant?.enabled) return
      const now = new Date()
      const today = dateKey(now)
      const fires = assistant.reminderFires ?? {}

      for (const reminder of assistant.reminders ?? []) {
        const key = isReminderDue(reminder, now)
        if (!key || fires[key]) continue
        actionsRef.current.markReminderFired(key)
        actionsRef.current.showToast(`「${reminder.title}」时间到啦`)
        playTimerWarningSound()
      }

      for (const task of current.assistantTasks ?? []) {
        if (!isTaskDue(task, now)) continue
        const key = taskDueKey(task, now)
        if (fires[key]) continue
        actionsRef.current.markReminderFired(key)
        actionsRef.current.showToast(`今天的小任务：${task.title}`)
      }

      if (isDigestDue(now, assistant.digestTime || '20:30') && assistant.lastDigestDate !== today) {
        void handleDigest('daily')
      }
      if (
        now.getDay() === (assistant.weeklyDigestDay ?? 0) &&
        assistant.lastWeeklyDigest !== weekKey(today)
      ) {
        void handleDigest('weekly')
      }
    }
    tick()
    const timer = window.setInterval(tick, 30_000)
    return () => window.clearInterval(timer)
  }, [handleDigest])

  return { running, lastError }
}
