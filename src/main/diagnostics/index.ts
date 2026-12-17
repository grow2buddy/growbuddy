import { app, BrowserWindow, dialog, ipcMain, screen } from 'electron'
import { promises as fs } from 'node:fs'
import { homedir, totalmem, freemem, cpus } from 'node:os'
import { join } from 'node:path'
import log, { getCrashDumpsDir, getLogsDir } from '../logger'
import { getDatabaseDiagnostics } from '../db'
import { getPerfMarks } from '../perf'
import { scanRecentLogs } from './logs'
import { buildDiagnosticFiles, type DiagnosticRuntimeInfo } from './bundle'
import { createZip } from './zip'

const logger = log.scope('diagnostics')

export interface DiagnosticExportResult {
  ok: boolean
  path?: string
  bytes?: number
  error?: string
  cancelled?: boolean
}

async function directoryStats(dir: string): Promise<{ count: number; bytes: number }> {
  let names: string[]
  try {
    names = await fs.readdir(dir)
  } catch {
    return { count: 0, bytes: 0 }
  }
  let count = 0
  let bytes = 0
  for (const name of names) {
    try {
      const info = await fs.stat(join(dir, name))
      if (!info.isFile()) continue
      count += 1
      bytes += info.size
    } catch {
      // 文件刚好在清理时忽略
    }
  }
  return { count, bytes }
}

function timestamp(date: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function displayCount(): number | null {
  try {
    return screen.getAllDisplays().length
  } catch {
    return null
  }
}

function gpuStatus(): Record<string, string> | null {
  try {
    const status = app.getGPUFeatureStatus() as unknown as Record<string, string>
    return Object.fromEntries(Object.entries(status).slice(0, 40))
  } catch {
    return null
  }
}

async function collectRuntime(): Promise<DiagnosticRuntimeInfo> {
  const memory = process.memoryUsage()
  const crashes = await directoryStats(getCrashDumpsDir())
  const systemVersion =
    typeof (process as NodeJS.Process & { getSystemVersion?: () => string }).getSystemVersion ===
    'function'
      ? (process as NodeJS.Process & { getSystemVersion: () => string }).getSystemVersion()
      : process.platform
  return {
    memory: {
      rssBytes: memory.rss,
      heapUsedBytes: memory.heapUsed,
      heapTotalBytes: memory.heapTotal,
      externalBytes: memory.external
    },
    cpuCount: cpus().length,
    totalMemMb: totalmem() / 1024 / 1024,
    freeMemMb: freemem() / 1024 / 1024,
    systemVersion,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'unknown',
    displayCount: displayCount(),
    gpuFeatureStatus: gpuStatus(),
    paths: {
      userData: app.getPath('userData'),
      logs: getLogsDir(),
      crashDumps: getCrashDumpsDir(),
      database: join(app.getPath('userData'), 'growup.db')
    },
    files: {
      crashDumpCount: crashes.count,
      crashDumpBytes: crashes.bytes
    }
  }
}

/**
 * 导出脱敏诊断包。
 *
 * 用户在保存对话框里主动选择位置；应用不会自动上传，也不写入业务数据。
 */
export async function exportDiagnosticBundle(
  parent?: BrowserWindow | null
): Promise<DiagnosticExportResult> {
  const now = new Date()
  const defaultName = `GrowBuddy-diagnostics-${timestamp(now)}.zip`
  const options = {
    title: '导出诊断包（已脱敏）',
    defaultPath: join(app.getPath('downloads'), defaultName),
    filters: [{ name: 'ZIP 压缩包', extensions: ['zip'] }]
  }
  try {
    const picked = parent
      ? await dialog.showSaveDialog(parent, options)
      : await dialog.showSaveDialog(options)
    if (picked.canceled || !picked.filePath) return { ok: false, cancelled: true }

    const target = picked.filePath.toLowerCase().endsWith('.zip')
      ? picked.filePath
      : `${picked.filePath}.zip`

    const [database, runtime, logs] = await Promise.all([
      getDatabaseDiagnostics(),
      collectRuntime(),
      scanRecentLogs(getLogsDir(), {
        userDataDir: app.getPath('userData'),
        homeDir: homedir()
      })
    ])

    const files = buildDiagnosticFiles(
      {
        now,
        app: {
          version: app.getVersion(),
          electron: process.versions.electron ?? '',
          chrome: process.versions.chrome ?? '',
          node: process.versions.node,
          platform: process.platform,
          arch: process.arch,
          locale: app.getLocale(),
          packaged: app.isPackaged,
          uptimeSec: process.uptime()
        },
        runtime,
        database,
        performance: getPerfMarks(),
        logs
      },
      { userDataDir: app.getPath('userData'), homeDir: homedir() }
    )

    const archive = createZip(files, now)
    const temp = `${target}.tmp`
    await fs.writeFile(temp, archive)
    await fs.rename(temp, target)
    logger.info('诊断包已导出', {
      bytes: archive.length,
      files: files.length,
      events: logs.included,
      dropped: logs.dropped
    })
    return { ok: true, path: target, bytes: archive.length }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    logger.error('导出诊断包失败', error)
    return { ok: false, error: message }
  }
}

export function registerDiagnosticsIpc(): void {
  ipcMain.handle('diagnostics:export', async (event) => {
    return exportDiagnosticBundle(BrowserWindow.fromWebContents(event.sender))
  })
}
