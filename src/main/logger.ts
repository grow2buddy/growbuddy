import { app, crashReporter } from 'electron'
import log from 'electron-log/main'
import { join } from 'node:path'
import { readdirSync, rmSync, statSync } from 'node:fs'
import { LOG_RETENTION_DAYS, dailyLogFileName, shouldDeleteLog } from './logFiles'

let logsDir = ''
let crashDumpsDir = ''
let cleanupTimer: NodeJS.Timeout | null = null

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

  log.transports.file.level = 'info'
  // 按天分文件：每次写入按消息日期解析路径，跨过零点会自动切到新文件
  log.transports.file.resolvePathFn = (_variables, message) => {
    const date = message?.date instanceof Date ? message.date : new Date()
    return join(logsDir, dailyLogFileName(date))
  }
  // 单日日志超过 20MB 时归档为 main-YYYY-MM-DD.old.log，避免一天写爆磁盘
  log.transports.file.maxSize = 20 * 1024 * 1024
  log.transports.file.sync = true
  log.transports.console.level = app.isPackaged ? 'warn' : 'debug'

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
