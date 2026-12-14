/**
 * 共享纯日期工具：无 DOM、无 Node 依赖，桌面端与手机端共用。
 * 与桌面端 src/renderer/src/lib/date.ts 保持行为一致；该文件改为从这里 re-export。
 */

export function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function dateKey(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function todayKey(): string {
  return dateKey(new Date())
}

/** 把 ISO 时间按本地时区转成 YYYY-MM-DD，避免直接截取 UTC 字符串导致偏一天 */
export function localDayKey(iso: string): string {
  const d = new Date(iso)
  return Number.isFinite(d.getTime()) ? dateKey(d) : ''
}

export function parseKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** 周一为一周的开始 */
export function startOfWeek(key: string): string {
  const d = parseKey(key)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return dateKey(d)
}

/** 中文星期简称，周一至周日 */
export function weekdayShort(key: string): string {
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][parseKey(key).getDay()]
}

/** 按本地日历加减天数，跨月与跨年由 Date 自动处理 */
export function addDays(key: string, days: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + days)
  return dateKey(d)
}

/** 按本地日历加减月份；目标月没有该日时退到月末 */
export function addMonths(key: string, months: number): string {
  const d = parseKey(key)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, lastDay))
  return dateKey(d)
}

/** 所在月份的第一天 */
export function startOfMonth(key: string): string {
  return `${key.slice(0, 7)}-01`
}

/** 所在月份的最后一天（兼容 YYYY-MM 与 YYYY-MM-DD） */
export function endOfMonth(key: string): string {
  const d = parseKey(`${key.slice(0, 7)}-01`)
  return dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

export function nowISO(): string {
  return new Date().toISOString()
}

export function uid(prefix = ''): string {
  const raw =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
  return prefix ? `${prefix}_${raw}` : raw
}
