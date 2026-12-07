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

/**
 * 初始化 RUM。失败时不阻塞应用启动；监控只是辅助诊断，不能影响离线功能。
 */
export function initRum(options: RumInitOptions): Aegis | null {
  if (shouldDisableRum()) return null
  if (!options.reportId) return null

  const env = options.env ?? (import.meta.env?.DEV ? 'development' : 'production')

  try {
    return new Aegis({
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
  } catch (error) {
    console.warn('RUM 初始化失败，已跳过监控上报', error)
    return null
  }
}
