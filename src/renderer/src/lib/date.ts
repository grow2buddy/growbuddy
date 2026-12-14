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

export function addDays(key: string, n: number): string {
  const d = parseKey(key)
  d.setDate(d.getDate() + n)
  return dateKey(d)
}

/** 周一为一周的开始 */
export function startOfWeek(key: string): string {
  const d = parseKey(key)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return dateKey(d)
}

export function weekDates(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))
}

export function endOfWeek(key: string): string {
  return addDays(startOfWeek(key), 6)
}

/** YYYY-MM */
export function monthKey(key: string): string {
  return key.slice(0, 7)
}

/** YYYY */
export function yearKey(key: string): string {
  return key.slice(0, 4)
}

export function startOfMonth(key: string): string {
  return `${monthKey(key)}-01`
}

export function endOfMonth(key: string): string {
  // 同时兼容 YYYY-MM 与 YYYY-MM-DD：月份键直接解析会得到 Invalid Date
  const d = parseKey(`${monthKey(key)}-01`)
  return dateKey(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export function weekdayCN(key: string): string {
  return WEEKDAYS[parseKey(key).getDay()]
}

export function weekdayShort(key: string): string {
  return ['日', '一', '二', '三', '四', '五', '六'][parseKey(key).getDay()]
}

export function formatCN(key: string): string {
  const d = parseKey(key)
  return `${d.getMonth() + 1}月${d.getDate()}日`
}

export function formatFullCN(key: string): string {
  const d = parseKey(key)
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`
}

export function diffDays(a: string, b: string): number {
  const ms = parseKey(a).getTime() - parseKey(b).getTime()
  return Math.round(ms / 86400000)
}

export function timeLabel(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

export function greeting(): string {
  const h = new Date().getHours()
  if (h < 6) return '夜深啦'
  if (h < 11) return '早上好'
  if (h < 14) return '中午好'
  if (h < 18) return '下午好'
  return '晚上好'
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
