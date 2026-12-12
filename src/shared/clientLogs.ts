/**
 * 端上报日志：电视端、投屏端、手机/平板端出问题时，把现场信息回传给电脑端留存。
 *
 * 走的是局域网直连（电脑端 18760 / 18770 端口），所以只适合「连得上电脑」的场景；
 * 连不上时各端只能留在本地，等下次连上再一起回传。
 */

/** 上报来源：电视网页、电视壳（APK）、手机/平板、投屏 */
export type ClientLogSource = 'tv' | 'tv-app' | 'phone' | 'cast'

export const CLIENT_LOG_SOURCES: Record<ClientLogSource, string> = {
  tv: '电视端',
  'tv-app': '电视壳',
  phone: '手机/平板',
  cast: '投屏'
}

export function clientLogSourceLabel(source: string): string {
  return CLIENT_LOG_SOURCES[source as ClientLogSource] ?? source
}

export type ClientLogLevel = 'info' | 'warn' | 'error'

export const CLIENT_LOG_LEVELS: ClientLogLevel[] = ['info', 'warn', 'error']

/** 单次上报最多带多少条，避免一次把请求体撑爆 */
export const CLIENT_LOG_MAX_ENTRIES = 40
export const CLIENT_LOG_MAX_MESSAGE = 500
export const CLIENT_LOG_MAX_TOPIC = 40
export const CLIENT_LOG_MAX_EXTRA_KEYS = 12
export const CLIENT_LOG_BODY_LIMIT = 48 * 1024

export interface ClientLogEntry {
  /** 端上报的发生时间（ISO 字符串），缺失时电脑端按收到时间补 */
  at?: string
  level?: ClientLogLevel
  topic?: string
  message: string
  extra?: Record<string, string | number | boolean>
}

export interface ClientLogReport {
  source: ClientLogSource
  deviceName?: string
  appVersion?: string
  platform?: string
  entries: ClientLogEntry[]
}

/** 电脑端落库后的完整记录 */
export interface StoredClientLog {
  id: string
  receivedAt: string
  at: string
  source: ClientLogSource
  sourceLabel: string
  level: ClientLogLevel
  topic: string
  message: string
  deviceName: string
  appVersion: string
  remote: string
  extra?: Record<string, string | number | boolean>
}

/** 键名里带这些词的字段一律不落盘（令牌、密码之类不能进日志） */
const SENSITIVE_KEYS = ['token', 'password', 'pin', 'secret', 'authorization', 'cookie']

function safeText(value: unknown, limit: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, limit)
}

function safeExtra(value: unknown): Record<string, string | number | boolean> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const out: Record<string, string | number | boolean> = {}
  let count = 0
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (count >= CLIENT_LOG_MAX_EXTRA_KEYS) break
    const name = key.slice(0, 24)
    if (SENSITIVE_KEYS.some((item) => name.toLowerCase().includes(item))) continue
    if (typeof raw === 'string') {
      out[name] = raw.slice(0, 200)
      count += 1
    } else if (typeof raw === 'number' && Number.isFinite(raw)) {
      out[name] = raw
      count += 1
    } else if (typeof raw === 'boolean') {
      out[name] = raw
      count += 1
    }
  }
  return count ? out : undefined
}

function normalizeEntry(raw: unknown, fallbackAt: string): ClientLogEntry | null {
  if (!raw || typeof raw !== 'object') return null
  const item = raw as Record<string, unknown>
  const message = safeText(item.message, CLIENT_LOG_MAX_MESSAGE)
  if (!message) return null
  const level = CLIENT_LOG_LEVELS.includes(item.level as ClientLogLevel)
    ? (item.level as ClientLogLevel)
    : 'error'
  const at = safeText(item.at, 40) || fallbackAt
  return {
    at,
    level,
    topic: safeText(item.topic, CLIENT_LOG_MAX_TOPIC) || 'app',
    message,
    extra: safeExtra(item.extra)
  }
}

/** 校验各端上报的请求体；结构不对直接丢弃，不做兜底猜测 */
export function normalizeClientLogReport(raw: unknown): ClientLogReport | null {
  if (!raw || typeof raw !== 'object') return null
  const body = raw as Record<string, unknown>
  const source = String(body.source ?? '').trim() as ClientLogSource
  if (!CLIENT_LOG_SOURCES[source]) return null
  const list = Array.isArray(body.entries) ? body.entries.slice(-CLIENT_LOG_MAX_ENTRIES) : []
  const now = new Date().toISOString()
  const entries: ClientLogEntry[] = []
  for (const item of list) {
    const entry = normalizeEntry(item, now)
    if (entry) entries.push(entry)
  }
  if (!entries.length) return null
  return {
    source,
    deviceName: safeText(body.deviceName, 60),
    appVersion: safeText(body.appVersion, 40),
    platform: safeText(body.platform, 40),
    entries
  }
}

/** 落盘用的单行格式：时间 [来源] 级别 主题 内容 {附加字段} */
export function formatClientLogLine(entry: StoredClientLog): string {
  const head = `${entry.at} [${entry.sourceLabel}${entry.deviceName ? ` ${entry.deviceName}` : ''}] ${entry.level.toUpperCase()} ${entry.topic}`
  const extra = entry.extra ? ` ${JSON.stringify(entry.extra)}` : ''
  return `${head} ${entry.message}${extra}`
}