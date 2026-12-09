import { nowISO } from './format'

export type LogLevel = 'info' | 'warn' | 'error'

export interface LogEntry {
  at: string
  level: LogLevel
  topic: string
  message: string
  extra?: Record<string, unknown>
}

/** 临时诊断日志：只留在内存环形缓冲里，上报成功后清空，不做持久化 */
const CAPACITY = 300
const MAX_MESSAGE = 300
const MAX_TOPIC = 40

const buffer: LogEntry[] = []

function push(level: LogLevel, topic: string, message: string, extra?: Record<string, unknown>): void {
  const entry: LogEntry = {
    at: nowISO(),
    level,
    topic: topic.trim().slice(0, MAX_TOPIC) || 'app',
    message: message.trim().slice(0, MAX_MESSAGE),
    extra: extra ? sanitizeExtra(extra) : undefined
  }
  buffer.push(entry)
  if (buffer.length > CAPACITY) buffer.shift()
}

function sanitizeExtra(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [key, raw] of Object.entries(value)) {
    if (raw === undefined || raw === null) continue
    if (typeof raw === 'string' || typeof raw === 'number' || typeof raw === 'boolean') {
      out[key] = typeof raw === 'string' ? raw.slice(0, 200) : raw
    } else {
      out[key] = JSON.stringify(raw).slice(0, 200)
    }
  }
  return out
}

export const logger = {
  info(topic: string, message: string, extra?: Record<string, unknown>): void {
    push('info', topic, message, extra)
  },
  warn(topic: string, message: string, extra?: Record<string, unknown>): void {
    push('warn', topic, message, extra)
  },
  error(topic: string, message: string, extra?: Record<string, unknown>): void {
    push('error', topic, message, extra)
  },
  entries(): LogEntry[] {
    return [...buffer]
  },
  count(): number {
    return buffer.length
  },
  clear(): void {
    buffer.length = 0
  }
}
