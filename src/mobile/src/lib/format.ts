export function todayKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function nowISO(): string {
  return new Date().toISOString()
}

export function uid(prefix = 'm'): string {
  const bytes = new Uint8Array(8)
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256)
  }
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${prefix}_${Date.now().toString(36)}${hex}`
}

export function formatMoney(fen: number, withSign = false): string {
  const value = (Math.abs(Math.round(fen)) / 100).toFixed(2)
  if (!withSign) return `¥${value}`
  return `${fen < 0 ? '-' : '+'}¥${value}`
}

export function formatMoneyShort(fen: number): string {
  const value = Math.round(fen) / 100
  return Number.isInteger(value) ? String(value) : value.toFixed(2)
}

export function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function dayLabel(dateKey: string): string {
  const today = todayKey()
  if (dateKey === today) return '今天'
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  if (dateKey === todayKey(yesterday)) return '昨天'
  // 兼容 ISO 时间串（如复习到期日 2025-12-15T08:00:00.000Z），先剥掉时间部分
  const parts = dateKey.split('T')[0].split('-')
  if (parts.length === 3) return `${Number(parts[1])}月${Number(parts[2])}日`
  return dateKey
}

export function monthLabel(date = new Date()): string {
  return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月`
}

export function relativeTime(iso: string | null): string {
  if (!iso) return '还没同步'
  const diff = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(diff)) return '还没同步'
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`
  return new Date(iso).toLocaleDateString('zh-CN')
}

export function weekdayLabel(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00`)
  if (Number.isNaN(date.getTime())) return ''
  return ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()]
}
