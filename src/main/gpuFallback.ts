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

/** 读取磁盘上的降级标记（无效/过期返回 null，顺手清掉过期文件） */
export function readGpuFallbackFlag(userDataDir: string): GpuFallbackFlag | null {
  const path = flagPath(userDataDir)
  if (!existsSync(path)) return null
  try {
    const flag = JSON.parse(readFileSync(path, 'utf8')) as GpuFallbackFlag
    return isFallbackActive(flag) ? flag : null
  } catch {
    return null
  }
}

/** 写入降级标记：下次启动改用软件渲染 */
export function writeGpuFallbackFlag(
  userDataDir: string,
  logger: GuardLogger,
  reason: string,
  detail?: string
): GpuFallbackFlag {
  const flag: GpuFallbackFlag = {
    disabledAt: new Date().toISOString(),
    crashes: 0,
    reason,
    ...(detail ? { detail } : {})
  }
  try {
    writeFileSync(flagPath(userDataDir), JSON.stringify(flag, null, 2), 'utf8')
    logger.warn('[gpu] 已写入降级标记，下次启动改用软件渲染', flag)
  } catch (error) {
    logger.error('[gpu] 写入降级标记失败', error)
  }
  return flag
}

/** 清掉降级标记：下次启动恢复硬件加速 */
export function clearGpuFallbackFlag(userDataDir: string, logger: GuardLogger): void {
  try {
    rmSync(flagPath(userDataDir), { force: true })
    logger.info('[gpu] 降级标记已清除，下次启动恢复硬件加速')
  } catch (error) {
    logger.warn('[gpu] 清除降级标记失败', error)
  }
}

/**
 * 启动前读取降级标记：命中就关闭硬件加速。
 * 必须在 app ready 之前调用，否则 disableHardwareAcceleration 不生效。
 *
 * `forceOn` 对应设置页里用户手动选的「用显卡渲染」：忽略标记，试一次硬件加速。
 * `forceOff` 对应「用软件渲染」：不看标记，直接关。
 */
export function applyGpuFallbackFromDisk(
  userDataDir: string,
  logger: GuardLogger,
  options: { forceOn?: boolean; forceOff?: boolean } = {}
): boolean {
  if (options.forceOff) {
    disableHardwareAcceleration()
    logger.warn('[gpu] 设置里选了「用软件渲染」，本次关闭硬件加速')
    return true
  }
  if (options.forceOn) {
    if (existsSync(flagPath(userDataDir))) {
      logger.info('[gpu] 设置里选了「用显卡渲染」，忽略降级标记')
    }
    return false
  }
  const path = flagPath(userDataDir)
  if (!existsSync(path)) return false
  try {
    const flag = JSON.parse(readFileSync(path, 'utf8')) as GpuFallbackFlag
    if (!isFallbackActive(flag)) {
      rmSync(path, { force: true })
      logger.info('[gpu] 硬件加速降级标记已过期，本次恢复硬件加速')
      return false
    }
    disableHardwareAcceleration()
    logger.warn(
      `[gpu] 已按降级标记关闭硬件加速（原因 ${flag.reason}，标记时间 ${flag.disabledAt}）`
    )
    return true
  } catch (error) {
    logger.warn('[gpu] 读取降级标记失败，按正常模式启动', error)
    return false
  }
}

/**
 * 真正关掉硬件加速。
 * `disable-gpu-compositing` 一起加上：只关 GPU 进程时，Windows 上仍可能走 GPU 合成，
 * 动画会一顿一顿；两个开关一起才是完整的软件渲染。
 */
function disableHardwareAcceleration(): void {
  app.disableHardwareAcceleration()
  app.commandLine.appendSwitch('disable-gpu-compositing')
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
    writeGpuFallbackFlag(userDataDir, logger, String(details.reason), `近一小时崩溃 ${crashTimes.length} 次`)
    if (Notification.isSupported()) {
      new Notification({
        title: '已自动关闭硬件加速',
        body: '检测到显卡进程反复崩溃，重启应用后生效（可在设置里改回「用显卡渲染」）'
      }).show()
    }
  })
}