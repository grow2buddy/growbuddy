import { app, Notification } from 'electron'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  GPU_FALLBACK_FILE,
  isFallbackActive,
  recordGpuCrash,
  shouldEnableFallback,
  type GpuFallbackFlag
} from './gpuGuard'

/** 只用到三个级别，方便测试传入假 logger */
export interface GuardLogger {
  info: (...args: unknown[]) => void
  warn: (...args: unknown[]) => void
  error: (...args: unknown[]) => void
}

function flagPath(userDataDir: string): string {
  return join(userDataDir, GPU_FALLBACK_FILE)
}

/**
 * 启动前读取降级标记：命中就关闭硬件加速。
 * 必须在 app ready 之前调用，否则 disableHardwareAcceleration 不生效。
 */
export function applyGpuFallbackFromDisk(userDataDir: string, logger: GuardLogger): boolean {
  const path = flagPath(userDataDir)
  if (!existsSync(path)) return false
  try {
    const flag = JSON.parse(readFileSync(path, 'utf8')) as GpuFallbackFlag
    if (!isFallbackActive(flag)) {
      rmSync(path, { force: true })
      logger.info('[gpu] 硬件加速降级标记已过期，本次恢复硬件加速')
      return false
    }
    app.disableHardwareAcceleration()
    app.commandLine.appendSwitch('disable-gpu-compositing')
    logger.warn(
      `[gpu] 已按降级标记关闭硬件加速（标记时间 ${flag.disabledAt}，累计崩溃 ${flag.crashes} 次）`
    )
    return true
  } catch (error) {
    logger.warn('[gpu] 读取降级标记失败，按正常模式启动', error)
    return false
  }
}

/**
 * 监听 GPU 进程崩溃：一小时内到阈值就落降级标记并提示重启。
 * 已经处于降级状态时只记日志，不再重复提示。
 */
export function registerGpuCrashGuard(
  userDataDir: string,
  logger: GuardLogger,
  fallbackActive = false
): void {
  let crashTimes: number[] = []
  let notified = fallbackActive

  app.on('child-process-gone', (_event, details) => {
    if (details.type !== 'GPU') return
    if (details.reason === 'clean-exit') return
    const now = Date.now()
    crashTimes = recordGpuCrash(crashTimes, now)
    logger.error(
      `[gpu] GPU 进程异常退出：${details.reason}（exitCode ${details.exitCode}），近一小时 ${crashTimes.length} 次`
    )
    if (notified || !shouldEnableFallback(crashTimes, now)) return
    notified = true
    const flag: GpuFallbackFlag = {
      disabledAt: new Date(now).toISOString(),
      crashes: crashTimes.length,
      reason: String(details.reason)
    }
    try {
      writeFileSync(flagPath(userDataDir), JSON.stringify(flag, null, 2), 'utf8')
      logger.warn('[gpu] GPU 反复崩溃，已记录降级标记，下次启动改用软件渲染', flag)
      if (Notification.isSupported()) {
        new Notification({
          title: '已自动关闭硬件加速',
          body: '检测到显卡进程反复崩溃，重启应用后生效（可在程序目录删除 gpu-fallback.json 恢复）'
        }).show()
      }
    } catch (error) {
      logger.error('[gpu] 写入降级标记失败', error)
    }
  })
}