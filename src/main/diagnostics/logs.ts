/**
 * 扫描最近的按天主日志，生成「脱敏后的告警摘要」。
 *
 * 注意：这里不会把原始日志复制进诊断包。
 * 只有 warn / error 的模板前缀会留下，结构化附加数据（可能含孩子对话、作品标题）
 * 不会被读取，命中业务关键词的整行也会被丢弃。
 */
import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { sanitizeLogMessage, type RedactOptions } from './redact'

export interface LogEventSummary {
  at: string
  level: 'warn' | 'error'
  scope: string
  /** 已脱敏的模板摘要 */
  message: string
  /** 同一摘要出现的次数 */
  count: number
}

export interface LogScanResult {
  scannedAt: string
  files: number
  fileNames: string[]
  lines: number
  truncated: boolean
  byLevel: Record<string, number>
  byScope: Record<string, number>
  events: LogEventSummary[]
  included: number
  dropped: number
}

export interface LogScanOptions extends RedactOptions {
  /** 最多读几个按天文件（从新到旧），默认 2 */
  maxFiles?: number
  /** 每个文件最多读尾部多少字节，默认 256KB */
  maxBytesPerFile?: number
  /** 最多保留多少条不同摘要，默认 200 */
  maxEvents?: number
}

const DAILY_LOG_PATTERN = /^main-\d{4}-\d{2}-\d{2}(?:\.old)?\.log$/i
// electron-log 默认格式：[2026-12-17 10:00:00.000] [error] (app) 正文
const LINE_PATTERN =
  /^\[([^\]]+)\]\s+\[(info|warn|error|debug|verbose|silly)\]\s+(?:\[([^\]]+)\]\s*)?(?:\(([^)]+)\)\s*)?(.*)$/i

async function readTail(filePath: string, maxBytes: number): Promise<string> {
  const handle = await open(filePath, 'r')
  try {
    const info = await handle.stat()
    const start = Math.max(0, info.size - maxBytes)
    const length = info.size - start
    if (length <= 0) return ''
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, start)
    const text = buffer.toString('utf8')
    // 从字节中间截断时丢掉第一行残片
    if (start > 0) {
      const newline = text.indexOf('\n')
      return newline >= 0 ? text.slice(newline + 1) : ''
    }
    return text
  } finally {
    await handle.close()
  }
}

interface LogFile {
  name: string
  path: string
  mtimeMs: number
}

async function listLogFiles(logsDir: string, maxFiles: number): Promise<LogFile[]> {
  let names: string[]
  try {
    names = await readdir(logsDir)
  } catch {
    return []
  }
  const files: LogFile[] = []
  for (const name of names) {
    if (!DAILY_LOG_PATTERN.test(name)) continue
    const path = join(logsDir, name)
    try {
      const info = await stat(path)
      if (info.isFile()) files.push({ name, path, mtimeMs: info.mtimeMs })
    } catch {
      // 文件刚好被轮转 / 删除时忽略
    }
  }
  files.sort((a, b) => b.mtimeMs - a.mtimeMs)
  return files.slice(0, Math.max(1, maxFiles))
}

export async function scanRecentLogs(
  logsDir: string,
  options: LogScanOptions = {}
): Promise<LogScanResult> {
  const maxFiles = Math.max(1, Math.floor(options.maxFiles ?? 2))
  const maxBytes = Math.max(16 * 1024, Math.floor(options.maxBytesPerFile ?? 256 * 1024))
  const maxEvents = Math.max(1, Math.floor(options.maxEvents ?? 200))
  const result: LogScanResult = {
    scannedAt: new Date().toISOString(),
    files: 0,
    fileNames: [],
    lines: 0,
    truncated: false,
    byLevel: {},
    byScope: {},
    events: [],
    included: 0,
    dropped: 0
  }
  if (!logsDir) return result

  const files = await listLogFiles(logsDir, maxFiles)
  result.files = files.length
  result.fileNames = files.map((file) => file.name)

  const seen = new Map<string, LogEventSummary>()
  outer: for (const file of files) {
    let text = ''
    try {
      text = await readTail(file.path, maxBytes)
    } catch {
      continue
    }
    for (const rawLine of text.split(/\r?\n/)) {
      const match = LINE_PATTERN.exec(rawLine.trim())
      if (!match) continue
      const [, at, rawLevel, bracketScope, parenScope, rawMessage] = match
      const level = rawLevel.toLowerCase()
      const scope = (bracketScope || parenScope || 'app').trim().slice(0, 40)
      result.lines += 1
      result.byLevel[level] = (result.byLevel[level] ?? 0) + 1
      result.byScope[scope] = (result.byScope[scope] ?? 0) + 1
      if (level !== 'warn' && level !== 'error') continue

      const message = sanitizeLogMessage(rawMessage, options)
      if (!message) {
        result.dropped += 1
        continue
      }
      const key = `${level}|${scope}|${message}`
      const existing = seen.get(key)
      if (existing) {
        existing.count += 1
        continue
      }
      if (seen.size >= maxEvents) {
        result.truncated = true
        break outer
      }
      seen.set(key, {
        at: at.slice(0, 40),
        level,
        scope,
        message,
        count: 1
      })
    }
  }

  result.events = [...seen.values()]
  result.included = result.events.length
  return result
}
