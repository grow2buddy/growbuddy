import { reportRumResourceFailure } from '@shared/rum'

/**
 * 资源加载失败统一收口：
 * - 本地：经原生桥接写入主进程日志文件（audit 日志，warn 级）
 * - 云端：上报腾讯云可观测平台（Aegis RUM）的自定义事件 resource_load_failure
 *
 * 设计约束：
 * - 同一资源在节流窗口内只上报一次，避免反复刷错把监控通道打爆
 * - 上报/写日志任何一环失败都不能影响页面渲染
 * - 不带孩子资料、令牌等业务数据，只记资源类型、状态与脱敏地址
 */

export type ResourceFailureKind =
  | 'image'
  | 'model'
  | 'audio'
  | 'style'
  | 'script'
  | 'resource'

export interface ResourceFailureInput {
  kind: ResourceFailureKind
  url: string
  /** HTTP 状态码、协议侧错误码或浏览器错误名，未知时留空 */
  status?: string | number
  /** 失败原因摘要 */
  reason?: string
}

/** 同一资源重复失败的上报节流窗口：10 分钟 */
const REPORT_WINDOW_MS = 10 * 60 * 1000
const lastReported = new Map<string, number>()

function shouldReport(key: string): boolean {
  const now = Date.now()
  const prev = lastReported.get(key) ?? 0
  if (now - prev < REPORT_WINDOW_MS) return false
  lastReported.set(key, now)
  return true
}

/** 记录一次资源加载失败：先写本地日志，再上报腾讯云观测平台。 */
export function reportResourceFailure(input: ResourceFailureInput): void {
  const url = input.url?.trim()
  if (!url) return

  const key = `${input.kind}:${url}`
  if (!shouldReport(key)) return

  const statusPart = input.status !== undefined ? ` 状态=${input.status}` : ''
  const reasonPart = input.reason ? ` 原因=${String(input.reason).slice(0, 120)}` : ''
  const message = `[资源加载失败/${input.kind}] ${url}${statusPart}${reasonPart}`

  try {
    window.babyAPI?.logEvent?.('warn', message)
  } catch {
    // 桥接未就绪（纯 Web 预览）时跳过本地日志
  }

  reportRumResourceFailure({
    kind: input.kind,
    url,
    status: input.status,
    reason: input.reason
  })
}

function resolveFailureTarget(target: EventTarget | null): { url: string; kind: ResourceFailureKind } | null {
  if (!(target instanceof HTMLElement)) return null
  if (target instanceof HTMLImageElement) return { url: target.src, kind: 'image' }
  if (target instanceof HTMLMediaElement) return { url: target.src, kind: 'audio' }
  if (target instanceof HTMLLinkElement) return { url: target.href, kind: 'style' }
  if (target instanceof HTMLScriptElement) return { url: target.src, kind: 'script' }
  return null
}

/**
 * 全局捕获资源加载错误（img / media / link / script）。
 * 资源错误默认不冒泡，必须在捕获阶段监听；返回卸载函数供应用退出时清理。
 */
export function installResourceFailureMonitor(): () => void {
  const onCaptureError = (event: ErrorEvent): void => {
    const hit = resolveFailureTarget(event.target)
    if (!hit) return
    reportResourceFailure({
      kind: hit.kind,
      url: hit.url,
      reason: event.message || undefined
    })
  }

  window.addEventListener('error', onCaptureError, true)
  return () => window.removeEventListener('error', onCaptureError, true)
}
