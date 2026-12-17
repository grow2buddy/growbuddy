/**
 * 教练日志事件与字段白名单：主进程与渲染层共用。
 * 注意 `coach:evaluate` 是 IPC 频道名，不是日志事件；日志事件一律用点号。
 */
export const COACH_LOG_EVENTS: ReadonlySet<string> = new Set([
  'coach.gen.call',
  'coach.gen.parse_fail',
  'coach.gen.fallback',
  'coach.gen.skip',
  'coach.evaluate',
  'coach.card.created',
  'coach.card.exposed',
  'coach.card.opened',
  'coach.card.adopted_task',
  'coach.card.adopted_reminder',
  'coach.card.snoozed',
  'coach.card.dismissed',
  'coach.notify.sent',
  'coach.notify.suppressed',
  'coach.notify.disabled',
  'coach.weekly.summary'
])

/** 只允许技术字段，不写姓名、对话正文、图片与 Key */
export const COACH_LOG_FIELDS: ReadonlySet<string> = new Set([
  'trigger',
  'childId',
  'source',
  'latencyMs',
  'provider',
  'model',
  'reason',
  'priority',
  'date',
  'slot',
  'cards',
  'suppressedDownranked',
  'via',
  'parseFail',
  'insightId',
  'taskId',
  'deviatedMs',
  'openRate',
  'adoptRate',
  'task7dCompletionRate',
  'recoveryRate',
  'notifyCloseRate',
  'fallbackRate',
  'parseFailRate',
  'notifyPerDayMax',
  'openRateByCard',
  'openRateByNotification'
])

/** 过滤后的事件字段；事件不在白名单时返回 null，由调用方直接丢弃 */
export function buildCoachLogFields(
  event: unknown,
  data?: unknown
): Record<string, string | number | boolean> | null {
  if (typeof event !== 'string' || !COACH_LOG_EVENTS.has(event)) return null
  const fields: Record<string, string | number | boolean> = {}
  if (data && typeof data === 'object') {
    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (!COACH_LOG_FIELDS.has(key)) continue
      if (typeof value === 'string') fields[key] = value.slice(0, 120)
      else if (typeof value === 'number' || typeof value === 'boolean') fields[key] = value
    }
  }
  return fields
}
