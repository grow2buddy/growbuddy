import { app, crashReporter } from 'electron'
import log from 'electron-log/main'
import { join } from 'path'

let logsDir = ''
let crashDumpsDir = ''

export function initLogging(userDataDir: string): void {
  logsDir = join(userDataDir, 'logs')
  crashDumpsDir = join(userDataDir, 'crashDumps')

  log.transports.file.level = 'info'
  log.transports.file.resolvePathFn = () => join(logsDir, 'main.log')
  log.transports.file.maxSize = 5 * 1024 * 1024
  log.transports.file.sync = true
  log.transports.console.level = app.isPackaged ? 'warn' : 'debug'

  app.setPath('crashDumps', crashDumpsDir)
  crashReporter.start({ companyName: 'GrowBuddy', uploadToServer: false })

  log.errorHandler.startCatching({ showDialog: false })
  log.eventLogger.startLogging()
}

export function getLogsDir(): string {
  return logsDir
}

export function getCrashDumpsDir(): string {
  return crashDumpsDir
}

export default log
