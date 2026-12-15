import { app, crashReporter } from 'electron'
import log from 'electron-log/main'
import { join } from 'node:path'
import { readdirSync, rmSync, statSync } from 'node:fs'
import { LOG_RETENTION_DAYS, dailyLogFileName, shouldDeleteLog } from './logFiles'
import { attachStreamErrorGuard, createRepeatLimiter, isBrokenPipeError } from './logSafety'

let logsDir = ''
let crashDumpsDir = ''
let cleanupTimer: NodeJS.Timeout | null = null
/** 控制台输出是否已因断管关闭，避免 EPIPE 回环反复写日志 */
let consoleBroken = false
/** 同一个日志管道只安装一次限速钩子，防止重复 init 时叠加 */
let repeatHookInstalled = false

/** 取消息正文做签名：同一类报错（尤其 EPIPE 回环）靠它归并 */
function messageSignature(message: { level?: string; scope?: string; data?: unknown[] }): string {
  const parts = (message.data ?? []).map((item) => {
    if (typeof item === 'string') return item
    if (item instanceof Error) return `${item.name}: ${item.message}`
    try {
      return JSON.stringify(item)
    } catch {
      return String(item)
    }
  })
  return `${message.level ?? ''}|${message.scope ?? ''}|${parts.join(' ')}`.slice(0, 240)
}

/**
 * GB-002：标准输出断管（父终端退出、管道被关闭）时只处理一次——
 * 关掉控制台传输，让日志继续安全地落到文件，不再触发新的 EPIPE。
 */
function installStreamGuards(): void {
  const onBroken = (error: NodeJS.ErrnoException): void => {
    if (consoleBroken) return
    consoleBroken = true
    log.transports.console.level = false
    const code = error?.code ?? 'EPIPE'
    log.warn(`[logger] 标准输出管道已断开（${code}），已关闭控制台输出，日志只写文件`)
  }
  attachStreamErrorGuard(process.stdout, (error) => {
    if (isBrokenPipeError(error)) onBroken(error)
  })
  attachStreamErrorGuard(process.stderr, (error) => {
    if (isBrokenPipeError(error)) onBroken(error)
  })
}

/** 文件日志限速：同一条消息 60 秒内最多 20 条，其余省略并定期补汇总 */
function installRepeatGuard(): void {
  if (repeatHookInstalled) return
  repeatHookInstalled = true
  const limiter = createRepeatLimiter({ limit: 20, windowMs: 60_000, summaryEvery: 200 })
  log.hooks.push((message, transport) => {
    // 只限文件传输：控制台在开发期需要完整输出
    if (transport !== log.transports.file) return message
    const decision = limiter.shouldWrite(messageSignature(message))
    if (!decision.write) return false
    if (decision.summary) {
      message.data = [
        ...message.data,
        `（同类日志 60 秒内已省略 ${decision.suppressed} 条）`
      ]
    }
    return message
  })
}

/** 清理超过保留天数的按天日志；老版本遗留的 main.log 按修改时间判断 */
function pruneOldLogs(keepDays = LOG_RETENTION_DAYS): void {
  if (!logsDir) return
  let names: string[]
  try {
    names = readdirSync(logsDir)
  } catch {
    return
  }
  const now = new Date()
  for (const name of names) {
    if (!name.toLowerCase().endsWith('.log')) continue
    const filePath = join(logsDir, name)
    let mtimeMs = Date.now()
    try {
      mtimeMs = statSync(filePath).mtimeMs
    } catch {
      continue
    }
    if (!shouldDeleteLog(name, mtimeMs, now, keepDays)) continue
    try {
      rmSync(filePath, { force: true })
    } catch {
      // Windows 下文件被占用时忽略，下次启动或下轮清理再删
    }
  }
}

function startLogCleanup(): void {
  if (cleanupTimer) {
    clearInterval(cleanupTimer)
    cleanupTimer = null
  }
  // 应用常驻托盘可能连续运行很多天，隔几小时清理一次；unref 不阻止进程退出
  cleanupTimer = setInterval(() => pruneOldLogs(), 6 * 60 * 60 * 1000)
  cleanupTimer.unref?.()
}

export function initLogging(userDataDir: string): void {
  logsDir = join(userDataDir, 'logs')
  crashDumpsDir = join(userDataDir, 'crashDumps')

  // 先挂断管监听，再配置传输通道，保证第一条 EPIPE 就能被拦住
  installStreamGuards()
  consoleBroken = false

  log.transports.file.level = 'info'
  // 按天分文件：每次写入按消息日期解析路径，跨过零点会自动切到新文件
  log.transports.file.resolvePathFn = (_variables, message) => {
    const date = message?.date instanceof Date ? message.date : new Date()
    return join(logsDir, dailyLogFileName(date))
  }
  // 单日日志超过 20MB 时归档为 main-YYYY-MM-DD.old.log，新文件只保留后续（尾部）内容，
  // 配合 installRepeatGuard 的同消息限速，单条报错回环不会再顶满上限
  log.transports.file.maxSize = 20 * 1024 * 1024
  log.transports.file.sync = true
  log.transports.console.level = app.isPackaged ? 'warn' : 'debug'
  installRepeatGuard()

  app.setPath('crashDumps', crashDumpsDir)
  crashReporter.start({ companyName: 'GrowBuddy', uploadToServer: false })

  log.errorHandler.startCatching({ showDialog: false })
  log.eventLogger.startLogging()

  pruneOldLogs()

  log.info('[logger] 日志按天写入', {
    dir: logsDir,
    file: dailyLogFileName(new Date()),
    keepDays: LOG_RETENTION_DAYS,
    maxSizeMb: 20
  })

  startLogCleanup()
}

export function getLogsDir(): string {
  return logsDir
}

export function getCrashDumpsDir(): string {
  return crashDumpsDir
}

export default log
