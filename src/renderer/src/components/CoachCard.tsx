import { useEffect, useRef, useState } from 'react'
import type { Insight } from '@shared/types'
import { coachDataOf } from '@shared/ai/coach/stats'
import { useApp } from '../store'
import { consumeCoachFocus } from '../lib/assistant/coach'

const FACT_LABELS: Record<string, string> = {
  lastDate: '上次打卡',
  daysInactive: '未打卡天数',
  lastActivityName: '最后一项',
  activityName: '项目',
  done: '本周已完成',
  goal: '周目标',
  missing: '还差次数',
  remainingDays: '本周剩余天数',
  donePrev2: '上上周完成',
  donePrev1: '上周完成',
  streakDays: '连续天数',
  habitTitle: '家庭公约',
  repairCount: '修复次数',
  lastRepairDate: '最近修复',
  subject: '学科',
  previousValue: '前一周',
  currentValue: '上一周',
  sampleCount: '样本数',
  declinePct: '下降百分比',
  totalCheckins: '累计打卡'
}

const HIDDEN_FACTS = new Set(['childId', 'childName', 'trigger', 'dataDate'])

function coachLog(event: string, trigger: string, childId: string, via: string = 'card'): void {
  try {
    window.babyAPI?.coachLog?.(event, { trigger, childId, via })
  } catch {
    // 日志失败不影响卡片
  }
}

/**
 * 小芽教练卡片：本地标题 + 模型一句话 + 一个动作。
 * 曝光口径：可见面积 ≥50% 且连续 1 秒；切页/滚出视口都会重置计时。
 */
export default function CoachCard({ insight }: { insight: Insight }) {
  const { actions } = useApp()
  const card = coachDataOf(insight)
  const ref = useRef<HTMLElement | null>(null)
  const [showData, setShowData] = useState(false)
  const [now, setNow] = useState(Date.now())
  const childId = String(card?.facts.childId ?? insight.childId ?? '')

  // 曝光：IntersectionObserver 阈值 0.5 + 连续 1 秒
  useEffect(() => {
    const node = ref.current
    if (!node || !card || card.exposedAt) return
    let timer: number | null = null
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0]
        if (!entry) return
        if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
          if (timer === null) {
            timer = window.setTimeout(() => {
              timer = null
              actions.coachCardEvent(insight.id, 'exposed')
              coachLog('coach.card.exposed', card.trigger, childId)
            }, 1000)
          }
        } else if (timer !== null) {
          window.clearTimeout(timer)
          timer = null
        }
      },
      { threshold: [0, 0.5, 1] }
    )
    observer.observe(node)
    return () => {
      observer.disconnect()
      if (timer !== null) window.clearTimeout(timer)
    }
  }, [actions, card, childId, insight.id])

  // 通知点击定位：只认领自己的焦点
  useEffect(() => {
    if (!consumeCoachFocus(insight.id)) return
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    ref.current?.classList.add('coach-card-focus')
    const timer = window.setTimeout(() => {
      ref.current?.classList.remove('coach-card-focus')
    }, 2200)
    return () => window.clearTimeout(timer)
  }, [insight.id])

  // 撤销窗口 10 秒，需要每秒刷新剩余时间
  useEffect(() => {
    if (!card || card.state !== 'adopted' || !card.adoptedAt) return
    setNow(Date.now())
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [card])

  if (!card) return null

  const adopted = card.state === 'adopted'
  const undoSeconds =
    adopted && card.adoptedAt
      ? Math.max(0, 10 - Math.floor((now - Date.parse(card.adoptedAt)) / 1000))
      : 0

  const open = (): void => {
    if (!showData) {
      actions.coachCardEvent(insight.id, 'opened')
      coachLog('coach.card.opened', card.trigger, childId)
    }
    setShowData((value) => !value)
  }

  const adopt = (): void => {
    if (card.action.type === 'task') {
      actions.adoptCoachTask(insight.id)
      coachLog('coach.card.adopted_task', card.trigger, childId)
    } else if (card.action.type === 'reminder') {
      actions.adoptCoachReminder(insight.id)
      coachLog('coach.card.adopted_reminder', card.trigger, childId)
    }
  }

  const snooze = (): void => {
    actions.coachCardEvent(insight.id, 'snoozed')
    coachLog('coach.card.snoozed', card.trigger, childId)
  }

  const dismiss = (): void => {
    actions.coachCardEvent(insight.id, 'dismissed')
    coachLog('coach.card.dismissed', card.trigger, childId)
  }

  const factRows = Object.entries(card.facts).filter(([key]) => !HIDDEN_FACTS.has(key))

  return (
    <section
      ref={ref}
      className="coach-card"
      aria-label="小芽教练建议"
      data-testid="coach-card"
      data-trigger={card.trigger}
    >
      <div className="coach-card-head">
        <span className="coach-card-icon">🌱</span>
        <div className="coach-card-copy">
          <span className="coach-card-kicker">
            小芽教练{card.source === 'template' ? ' · 本地模板' : ''}
          </span>
          <h4>{card.title}</h4>
        </div>
        <button type="button" className="btn btn-ghost small" onClick={open}>
          {showData ? '收起数据' : '查看数据'}
        </button>
      </div>

      <p className="coach-card-message">{card.message}</p>
      <p className="coach-card-action">
        {card.action.type === 'none'
          ? '建议：先观察，不自动改目标'
          : `${card.action.type === 'task' ? '任务' : '提醒'}：${card.action.title} · ${card.action.time}`}
      </p>

      {showData && (
        <dl className="coach-card-facts">
          {factRows.map(([key, value]) => (
            <div key={key}>
              <dt>{FACT_LABELS[key] ?? key}</dt>
              <dd>{String(value)}</dd>
            </div>
          ))}
          <div>
            <dt>数据截止</dt>
            <dd>{card.dataDate}</dd>
          </div>
        </dl>
      )}

      <div className="coach-card-actions">
        {adopted ? (
          <>
            <span className="coach-card-adopted">
              已采纳
              {card.adoptedTask ? `：${card.adoptedTask.title}` : ''}
              {card.adoptedReminder ? `：${card.adoptedReminder.title}` : ''}
            </span>
            {undoSeconds > 0 && (
              <button
                type="button"
                className="btn btn-ghost small"
                onClick={() => actions.undoCoachAdoption(insight.id)}
              >
                撤销（{undoSeconds}s）
              </button>
            )}
          </>
        ) : (
          <>
            {card.action.type === 'task' && (
              <button type="button" className="btn btn-primary small" onClick={adopt}>
                采纳为任务
              </button>
            )}
            {card.action.type === 'reminder' && (
              <button type="button" className="btn btn-primary small" onClick={adopt}>
                采纳为提醒
              </button>
            )}
            <button type="button" className="btn btn-ghost small" onClick={snooze}>
              稍后（3 天）
            </button>
            <button type="button" className="btn btn-ghost small" onClick={dismiss}>
              不再提示（14 天）
            </button>
          </>
        )}
      </div>
      <span className="coach-card-source">数据来源：本机打卡与任务记录，不上传</span>
    </section>
  )
}
