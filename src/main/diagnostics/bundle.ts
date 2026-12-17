/**
 * 诊断包内容组装（纯函数，便于单测）。
 * 导出前所有字符串再过一次 redactText，作为采集侧的兜底。
 */
import type { ZipEntry } from './zip'
import type { LogScanResult } from './logs'
import type { PerfMark } from '../perf'
import { redactText, type RedactOptions } from './redact'

export interface DiagnosticAppInfo {
  version: string
  electron: string
  chrome: string
  node: string
  platform: string
  arch: string
  locale: string
  packaged: boolean
  uptimeSec: number
}

export interface DiagnosticRuntimeInfo {
  memory: {
    rssBytes: number
    heapUsedBytes: number
    heapTotalBytes: number
    externalBytes: number
  }
  cpuCount: number
  totalMemMb: number
  freeMemMb: number
  systemVersion: string
  timezone: string
  displayCount: number | null
  gpuFeatureStatus?: Record<string, string> | null
  paths: {
    userData: string
    logs: string
    crashDumps: string
    database: string
  }
  files: {
    crashDumpCount: number
    crashDumpBytes: number
  }
}

export interface DiagnosticDatabaseInfo {
  available: boolean
  schemaVersion: number | null
  quickCheck: string
  journalMode: string
  pageSize: number | null
  pageCount: number | null
  freelistCount: number | null
  sizeBytes: number
  walBytes: number
  shmBytes: number
  tableNames: string[]
  error?: string
}

export interface DiagnosticInput {
  now: Date
  app: DiagnosticAppInfo
  runtime: DiagnosticRuntimeInfo
  database: DiagnosticDatabaseInfo | null
  performance: PerfMark[]
  logs: LogScanResult
}

const EXTRA_KEY_ALLOWLIST = new Set(['packaged', 'cost', 'reason'])

function roundMb(bytes: number): number {
  return Math.round((bytes / 1024 / 1024) * 10) / 10
}

function safeExtra(extra: Record<string, unknown> | undefined, options: RedactOptions): Record<string, unknown> | undefined {
  if (!extra) return undefined
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(extra)) {
    if (!EXTRA_KEY_ALLOWLIST.has(key)) continue
    if (typeof value === 'string') result[key] = redactText(value, options)
    else if (typeof value === 'number' || typeof value === 'boolean') result[key] = value
  }
  return Object.keys(result).length ? result : undefined
}

function sanitizeJson(value: unknown, options: RedactOptions): unknown {
  if (typeof value === 'string') return redactText(value, options)
  if (Array.isArray(value)) return value.map((item) => sanitizeJson(item, options))
  if (value && typeof value === 'object') {
    const result: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(value)) {
      result[key] = sanitizeJson(item, options)
    }
    return result
  }
  return value
}

function json(value: unknown, options: RedactOptions): string {
  return `${JSON.stringify(sanitizeJson(value, options), null, 2)}\n`
}

export function buildReadme(): string {
  return [
    'GrowBuddy 诊断包',
    '',
    '这个压缩包用于排查「应用为什么报错 / 启动为什么慢」，不包含孩子的打卡、作品、日记、',
    '对话、照片、录音等业务数据，也不包含账号、令牌、密码、家庭或设备标识。',
    '',
    '包含内容：',
    '- manifest.json：应用与运行环境版本、生成时间。',
    '- runtime.json：内存、CPU、系统版本、目录占位符与崩溃转储数量（不包含转储文件）。',
    '- database.json：本地数据库完整性检查、表名与文件大小，不包含任何记录内容。',
    '- performance.json：最近 200 条启动耗时标记。',
    '- logs.json：日志级别 / 模块计数，以及脱敏后的 warn / error 模板摘要；',
    '  结构化附加数据不会进入诊断包，命中业务关键词的日志行会被丢弃。',
    '',
    '脱敏规则包括：',
    '- 用户目录、应用数据目录、绝对路径替换为 <home> / <userData> / <path>；',
    '- Bearer、token、password、secret、API Key 等凭证替换为 <redacted>；',
    '- 邮箱、手机号、IP、长哈希替换为占位符；',
    '- 动态日志内容只保留模板前缀与少量大写错误码（如 ENOENT）。',
    '',
    '诊断包只保存在本机，由用户主动选择保存位置；应用不会自动上传。'
  ].join('\n')
}

export function buildDiagnosticFiles(
  input: DiagnosticInput,
  options: RedactOptions = {}
): ZipEntry[] {
  const appInfo = {
    ...input.app,
    uptimeSec: Math.round(input.app.uptimeSec)
  }
  const runtime = {
    ...input.runtime,
    memory: {
      rssMb: roundMb(input.runtime.memory.rssBytes),
      heapUsedMb: roundMb(input.runtime.memory.heapUsedBytes),
      heapTotalMb: roundMb(input.runtime.memory.heapTotalBytes),
      externalMb: roundMb(input.runtime.memory.externalBytes)
    },
    totalMemMb: Math.round(input.runtime.totalMemMb),
    freeMemMb: Math.round(input.runtime.freeMemMb),
    files: {
      crashDumpCount: input.runtime.files.crashDumpCount,
      crashDumpBytes: input.runtime.files.crashDumpBytes
    }
  }

  const manifest = {
    format: 'growbuddy-diagnostics/1',
    generatedAt: input.now.toISOString(),
    app: appInfo,
    privacy: {
      businessDataIncluded: false,
      rawLogsIncluded: false,
      credentialsIncluded: false,
      networkUpload: false,
      notes: [
        '只采集技术元数据与 warn/error 模板摘要',
        '不包含孩子姓名、作品、日记、对话、照片、录音',
        '不包含账号、令牌、密码、家庭或设备标识'
      ]
    },
    contents: [
      'manifest.json',
      'runtime.json',
      'database.json',
      'performance.json',
      'logs.json',
      'README.txt'
    ]
  }

  const performance = input.performance.map((mark) => ({
    name: mark.name,
    deltaMs: mark.deltaMs,
    at: mark.at,
    extra: safeExtra(mark.extra, options)
  }))

  const logs = {
    ...input.logs,
    events: input.logs.events.map((event) => ({
      ...event,
      message: redactText(event.message, options)
    }))
  }

  return [
    { name: 'manifest.json', data: json(manifest, options), date: input.now },
    { name: 'runtime.json', data: json(runtime, options), date: input.now },
    {
      name: 'database.json',
      data: json(input.database ?? { available: false }, options),
      date: input.now
    },
    { name: 'performance.json', data: json(performance, options), date: input.now },
    { name: 'logs.json', data: json(logs, options), date: input.now },
    { name: 'README.txt', data: `${buildReadme()}\n`, date: input.now }
  ]
}
