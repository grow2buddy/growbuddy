/**
 * 腾讯云 RUM（Aegis Web SDK）统一配置。
 * 这里只放公开上报 ID；家庭账号、孩子资料、令牌、提示词等业务数据不进入监控上报。
 */
import Aegis from 'aegis-web-sdk'

export type RumChannel = 'desktop' | 'mobile' | 'tv'

export interface RumInitOptions {
  /** 控制台生成的上报 ID（不是应用数字 ID） */
  reportId: string
  /** 端渠道：desktop / mobile / tv */
  channel: RumChannel
  /** 当前平台标签，例如 windows、macos、android、tv-web、web-preview */
  platform: string
  /** 应用版本 */
  version?: string
  /** 运行环境：production / development / local */
  env?: 'production' | 'development' | 'local'
}

/** 三端控制台上报 ID；未配置的端不会初始化 SDK。 */
export const RUM_REPORT_IDS: Record<RumChannel, string> = {
  desktop: 'O59n8tQ98bznjp38Lj',
  mobile: 'p0LJeskmaQGJoqXX4V',
  tv: 'p0LJWFkmaQGxPr8yJZ'
}

const SENSITIVE_KEYS = [
  'authorization',
  'cookie',
  'token',
  'password',
  'secret',
  'apikey',
  'api-key',
  'access-token',
  'refresh-token'
]

function scrubUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl, window.location.origin)
    const params = url.searchParams
    for (const key of Array.from(params.keys())) {
      if (SENSITIVE_KEYS.some((item) => key.toLowerCase().includes(item))) {
        params.delete(key)
      }
    }
    url.search = params.toString()
    return url.toString()
  } catch {
    return rawUrl.split('?')[0] ?? rawUrl
  }
}

function shouldDisableRum(): boolean {
  // 本地调试、演示录制或用户明确关闭时，不发送监控数据。
  if (typeof import.meta !== 'undefined' && import.meta.env?.VITE_RUM_ENABLED === 'false') {
    return true
  }
  return false
}

/** 进程内唯一的 Aegis 实例；initRum 成功后赋值，供业务手动上报复用 */
let rumInstance: Aegis | null = null

/**
 * 初始化 RUM。失败时不阻塞应用启动；监控只是辅助诊断，不能影响离线功能。
 */
export function initRum(options: RumInitOptions): Aegis | null {
  if (shouldDisableRum()) return null
  if (!options.reportId) return null

  const env = options.env ?? (import.meta.env?.DEV ? 'development' : 'production')

  try {
    rumInstance = new Aegis({
      id: options.reportId,
      env,
      version: options.version,
      hostUrl: 'https://rumt-zh.com',
      reportApiSpeed: true,
      reportAssetSpeed: true,
      spa: true,
      // 只采集接口路径、耗时、状态码；不上报请求参数、返回体和请求头。
      api: {
        apiDetail: false,
        reportRequest: false,
        resHeaders: [],
        reqHeaders: []
      },
      // 固定业务标签，控制台可按渠道、平台、版本过滤。
      ext1: options.channel,
      ext2: options.platform,
      ext3: env,
      beforeRequest(data: unknown): unknown | false {
        const payload = data as {
          logs?: Array<Record<string, unknown>>
          logType?: string
        } | undefined

        if (!payload?.logs) return data

        for (const log of payload.logs) {
          if (typeof log.url === 'string') log.url = scrubUrl(log.url)
          if (typeof log.from === 'string') log.from = scrubUrl(log.from)
          delete log.reqHeaders
          delete log.resHeaders
          delete log.reqParam
          delete log.resBody
          delete log.payload
        }
        return payload
      },
      beforeReportSpeed(msg: Record<string, unknown>): Record<string, unknown> | false {
        if (typeof msg.url === 'string') msg.url = scrubUrl(msg.url)
        return msg
      }
    })
    return rumInstance
  } catch (error) {
    console.warn('RUM 初始化失败，已跳过监控上报', error)
    rumInstance = null
    return null
  }
}

/** 资源加载失败上报条目：只带资源类型、状态与脱敏后的地址，不带业务数据 */
export interface ResourceFailureReport {
  /** 资源类型：image / model / audio / style / script / resource */
  kind: string
  url: string
  /** HTTP 状态码或协议侧错误码，未知时留空 */
  status?: string | number
  /** 失败原因摘要，控制在短文本 */
  reason?: string
}

/**
 * 手动上报一条业务事件到腾讯云可观测平台（Aegis RUM 自定义事件）。
 *
 * 约定：ext 只放枚举名、短码和数字明细，**不放台词、识别文本、孩子姓名**这类内容；
 * SDK 未初始化或上报本身失败时静默跳过。
 */
export function reportRumEvent(event: {
  name: string
  ext1?: string
  ext2?: string
  ext3?: string
}): void {
  if (!rumInstance || !event?.name) return
  try {
    rumInstance.reportEvent({
      name: event.name,
      ext1: event.ext1?.slice(0, 100),
      ext2: event.ext2?.slice(0, 100),
      ext3: event.ext3?.slice(0, 200)
    })
  } catch {
    // 监控通道异常不能反向影响业务
  }
}

/**
 * 手动上报一次资源加载失败到腾讯云可观测平台（Aegis RUM 自定义事件）。
 * SDK 未初始化或上报本身失败时静默跳过，绝不影响应用离线功能。
 */
export function reportRumResourceFailure(detail: ResourceFailureReport): void {
  if (!rumInstance || !detail.url) return
  try {
    rumInstance.reportEvent({
      name: 'resource_load_failure',
      ext1: detail.kind.slice(0, 20),
      ext2: String(detail.status ?? 'unknown').slice(0, 40),
      ext3: (detail.reason ?? '').slice(0, 120),
      from: scrubUrl(detail.url)
    })
  } catch {
    // 监控通道异常不能反向影响业务
  }
}
