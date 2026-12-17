import type { AppData, Insight } from '@shared/types'
import { evaluateCoach } from '@shared/ai/coach/engine'
import { coachDataOf, coachMetrics } from '@shared/ai/coach/stats'
import type { CoachCardData, CoachCardEvent, CoachCardVia } from '@shared/ai/coach/types'
import type { CoachGeneration } from '@shared/ai/coach/engine'
import { addDays, dateKey } from '@shared/ai/time'

/** 教练只依赖这几个 action，按 chat/engine 的窄接口写法声明，不耦合整份 Actions */
interface CoachActions {
  saveCoachGenerations: (input: {
    generations: CoachGeneration[]
    date: string
    slot: string
  }) => string[]
  coachCardEvent: (insightId: string, event: CoachCardEvent, via?: CoachCardVia) => void
  markCoachNotified: (insightId: string) => void
  recordCoachNotify: (date: string, sent: boolean, reason?: string) => void
}

export interface CoachRunResult {
  skipped: boolean
  reason?: string
  cards: number
  notified: boolean
  notifyReason?: string
}

export interface CoachEvaluateEvent {
  date: string
  slot: string
  /** 启动补评估时为 false：出卡但不补发过期通知 */
  notify: boolean
}

let pendingCoachFocus: string | null = null

/** 通知点击后定位到卡片：跨组件传一次性焦点，没有路由也不污染数据 */
export function requestCoachFocus(insightId: string): void {
  pendingCoachFocus = insightId
}

export function consumeCoachFocus(insightId: string): boolean {
  if (pendingCoachFocus !== insightId) return false
  pendingCoachFocus = null
  return true
}

/**
 * 通知点击：定位卡片前先补 opened（store 会一并补 exposedAt 与曝光计数），
 * 再写入一条 coach.card.opened 日志，最后设置一次性焦点。
 */
export function openCoachCardFromNotification(
  insightId: string,
  data: AppData,
  actions: Pick<CoachActions, 'coachCardEvent'>
): boolean {
  const insight = data.insights.find((item) => item.id === insightId)
  const card = insight ? coachDataOf(insight) : null
  if (!insight || !card) return false
  actions.coachCardEvent(insightId, 'opened', 'notification')
  logCoach('coach.card.opened', {
    trigger: card.trigger,
    childId: String(card.facts.childId),
    via: 'notification'
  })
  requestCoachFocus(insightId)
  return true
}

function logCoach(event: string, data?: Record<string, string | number | boolean>): void {
  try {
    window.babyAPI?.coachLog?.(event, data)
  } catch {
    // 日志失败不影响出卡
  }
}

/**
 * 今日动态里要展示的教练卡片：
 * 开关关闭时不出卡；只看 24 小时内且状态未被关闭/稍后的最新一张。
 */
export function selectCoachInsight(
  data: AppData,
  childId: string,
  today: string,
  now = Date.now()
): Insight | null {
  const assistant = data.settings.assistant
  if (!assistant.enabled || !assistant.coach.enabled || !data.settings.ai.enabled) return null
  const since = addDays(today, -1)
  const cards = data.insights
    .filter((insight) => insight.childId === childId && insight.date >= since)
    .filter((insight) => now - Date.parse(insight.at) <= 24 * 60 * 60 * 1000)
    .map((insight) => ({ insight, coach: coachDataOf(insight) }))
    .filter((row): row is { insight: Insight; coach: CoachCardData } => Boolean(row.coach))
    .filter((row) => row.coach.state !== 'dismissed')
    .filter(
      (row) =>
        row.coach.state !== 'snoozed' ||
        !row.coach.snoozedUntil ||
        row.coach.snoozedUntil <= today
    )
    .sort((a, b) => b.insight.at.localeCompare(a.insight.at))
  return cards[0]?.insight ?? null
}

/**
 * 教练评估：规则、模型、校验与落库都在渲染层完成，主进程只管时点与通知节流。
 * 每张卡最多 1 次模型调用，失败或校验不通过走本地模板。
 */
export async function runCoachEvaluation(
  data: AppData,
  actions: CoachActions,
  event: CoachEvaluateEvent
): Promise<CoachRunResult> {
  const date = event.date || dateKey(new Date())
  const api = window.babyAPI
  const result = await evaluateCoach({
    data,
    today: date,
    now: new Date().toISOString(),
    chat: api?.aiChat ? (request) => api.aiChat(request) : undefined
  })

  if (result.skipped) {
    logCoach('coach.gen.skip', { reason: result.reason ?? 'unknown', date })
    return { skipped: true, reason: result.reason, cards: 0, notified: false }
  }

  const ids = actions.saveCoachGenerations({
    generations: result.generations,
    date,
    slot: event.slot
  })
  logCoach('coach.evaluate', {
    date,
    slot: event.slot,
    cards: ids.length,
    suppressedDownranked: (result.downranked ?? []).join(',')
  })

  for (const generation of result.generations) {
    const fields = {
      trigger: generation.candidate.trigger,
      childId: String(generation.candidate.facts.childId),
      source: generation.source,
      latencyMs: generation.latencyMs
    }
    if (generation.modelCalls > 0) logCoach('coach.gen.call', fields)
    if (generation.parseFail) logCoach('coach.gen.parse_fail', fields)
    if (generation.source === 'template') logCoach('coach.gen.fallback', fields)
    logCoach('coach.card.created', fields)
  }

  // 每周一次本地汇总，供灰度复盘；周日 07:30 那次评估输出
  if (event.slot === '07:30' && new Date(`${date}T12:00:00`).getDay() === 0) {
    const metrics = coachMetrics(data, date)
    logCoach('coach.weekly.summary', {
      date,
      openRate: Math.round(metrics.openRate * 100),
      openRateByCard: Math.round(metrics.openRateByCard * 100),
      openRateByNotification: Math.round(metrics.openRateByNotification * 100),
      adoptRate: Math.round(metrics.adoptRate * 100),
      task7dCompletionRate: Math.round(metrics.task7dCompletionRate * 100),
      recoveryRate: Math.round(metrics.recoveryRate * 100),
      notifyCloseRate: Math.round(metrics.notifyCloseRate * 100),
      fallbackRate: Math.round(metrics.fallbackRate * 100),
      parseFailRate: Math.round(metrics.parseFailRate * 100),
      notifyPerDayMax: metrics.notifyPerDayMax
    })
  }

  let notified = false
  let notifyReason: string | undefined
  const top = result.generations[0]
  if (event.notify && top && ids.length > 0 && api?.coachNotify) {
    const response = await api.coachNotify({
      insightId: ids[0],
      trigger: top.candidate.trigger,
      priority: top.candidate.priority,
      title: top.card.title,
      body: top.card.message,
      childId: String(top.candidate.facts.childId)
    })
    notified = response.sent
    notifyReason = response.reason
    if (response.sent) actions.markCoachNotified(ids[0])
    actions.recordCoachNotify(date, response.sent, response.reason)
    logCoach(response.sent ? 'coach.notify.sent' : 'coach.notify.suppressed', {
      reason: response.reason ?? 'sent',
      trigger: top.candidate.trigger,
      priority: top.candidate.priority
    })
  }

  return {
    skipped: false,
    cards: ids.length,
    notified,
    notifyReason
  }
}
