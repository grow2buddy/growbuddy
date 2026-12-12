import { appendFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import log from './logger'
import {
  clientLogSourceLabel,
  formatClientLogLine,
  normalizeClientLogReport,
  type ClientLogReport,
  type StoredClientLog
} from '../shared/clientLogs'

const RING_CAPACITY = 200
const logger = log.scope('clientlog')

let logsDir = ''
let notify: ((list: StoredClientLog[]) => void) | null = null
let ring: StoredClientLog[] = []

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/** 各端回传日志按天分文件：clients-2026-12-10.log */
export function clientLogFileName(date: Date): string {
  return `clients-${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}.log`
}

export function initRemoteClientLogs(options: {
  logsDir: string
  notify?: (list: StoredClientLog[]) => void
}): void {
  logsDir = options.logsDir
  notify = options.notify ?? null
  logger.info('各端日志回传已就绪', { dir: logsDir })
}

export function clientLogFilePath(date = new Date()): string {
  return logsDir ? join(logsDir, clientLogFileName(date)) : ''
}

/**
 * 接收一条端上报：写入当天文件 + 更新内存环形缓冲 + 推给界面。
 * 返回值是实际落库的条数（0 表示内容不合法或目录未就绪）。
 */
export function recordClientLog(raw: unknown, remote = ''): number {
  const report: ClientLogReport | null = normalizeClientLogReport(raw)
  if (!report) return 0

  const receivedAt = new Date().toISOString()
  const stored: StoredClientLog[] = report.entries.map((entry) => ({
    id: randomBytes(6).toString('hex'),
    receivedAt,
    at: entry.at ?? receivedAt,
    source: report.source,
    sourceLabel: clientLogSourceLabel(report.source),
    level: entry.level ?? 'error',
    topic: entry.topic ?? 'app',
    message: entry.message,
    deviceName: report.deviceName ?? '',
    appVersion: report.appVersion ?? '',
    remote,
    extra: entry.extra
  }))

  if (logsDir) {
    try {
      mkdirSync(logsDir, { recursive: true })
      const lines = stored.map((entry) => `${formatClientLogLine(entry)}\n`).join('')
      appendFileSync(clientLogFilePath(), lines, 'utf8')
    } catch (error) {
      logger.warn('写入各端日志失败', error)
    }
  }

  ring = [...ring, ...stored].slice(-RING_CAPACITY)
  for (const entry of stored) {
    const line = `[${entry.sourceLabel}${entry.deviceName ? ` ${entry.deviceName}` : ''}] ${entry.topic} ${entry.message}`
    if (entry.level === 'error') logger.warn(line, entry.extra)
    else logger.info(line, entry.extra)
  }
  notify?.(listClientLogs())
  return stored.length
}

export function listClientLogs(): StoredClientLog[] {
  return [...ring].reverse()
}

export function clearClientLogsMemory(): void {
  ring = []
}