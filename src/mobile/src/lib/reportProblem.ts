import { logger } from './logger'
import { syncEngine } from './sync'

const THROTTLE_MS = 30_000
let lastReportAt = 0

/**
 * 手机/平板端出问题时调用：先记进本地缓冲，能连上家里电脑就顺手回传给电脑端存档。
 * 30 秒内只触发一次上报，避免连环报错时把网络打满。
 */
export function reportProblem(
  topic: string,
  message: string,
  extra?: Record<string, unknown>
): void {
  logger.error(topic, message, extra)
  const now = Date.now()
  if (now - lastReportAt < THROTTLE_MS) return
  lastReportAt = now
  void syncEngine.uploadDiagnostics().catch(() => {
    // 上报失败无所谓，日志还留在本地缓冲里，下次连上电脑再传
  })
}

/** 安装全局兜底：脚本异常和未处理的 Promise 都记一笔 */
export function installProblemHooks(): void {
  if (typeof window === 'undefined') return

  window.addEventListener('error', (event) => {
    reportProblem('window', event.message || '页面脚本错误', {
      source: event.filename || '',
      line: event.lineno ?? 0
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    reportProblem(
      'promise',
      reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason ?? '未知异常')
    )
  })
}