import type { Settings } from '@shared/types'
import { isRestDay } from './schedule'

function parseHHmm(value: string): number {
  const [h, m] = value.split(':').map(Number)
  if (Number.isNaN(h) || Number.isNaN(m)) return 0
  return h * 60 + m
}

/**
 * 兑换时段限制：返回非空文案表示当前时间不允许兑换。
 * - redeem.enabled 为 false 时不限制；
 * - 休息日（周末+法定假日）全天允许；
 * - 工作日需在 weekdayStart ~ weekdayEnd 之间。
 *
 * 仅用于孩子端兑换前置拦截，家长手动登记不受此限制。
 */
export function redeemRestriction(
  settings: Pick<Settings, 'redeem' | 'display'>,
  now = new Date()
): string | null {
  const redeem = settings.redeem
  if (!redeem?.enabled) return null
  if (isRestDay(settings.display.holidays, now)) return null

  const start = parseHHmm(redeem.weekdayStart)
  const end = parseHHmm(redeem.weekdayEnd)
  const current = now.getHours() * 60 + now.getMinutes()

  if (current < start) {
    return `工作日 ${redeem.weekdayStart} 后才能兑换哦`
  }
  if (current > end) {
    return `工作日兑换截止到 ${redeem.weekdayEnd}，明天再来吧`
  }
  return null
}
