import { createHash, createHmac } from 'node:crypto'

/**
 * 腾讯云两套签名的纯函数实现，全部可单测、不联网：
 * - TC3-HMAC-SHA256：一句话识别（asr.tencentcloudapi.com）、
 *   语音合成（tts.tencentcloudapi.com）、文本内容安全（tms）等云 API 3.0 接口；
 * - HmacSHA1 + Base64 + URL 编码：实时语音识别 V2、流式 TTS、智聆 SOE 这类
 *   「GET 带参数签名」的 WebSocket 接口。
 *
 * 只做算法，不读环境变量、不碰密钥存储：调用方负责把 SecretKey 传进来。
 */

export interface Tc3Params {
  secretId: string
  secretKey: string
  /** 产品名，例如 asr / tts / tms */
  service: string
  /** 接口域名，例如 asr.tencentcloudapi.com */
  host: string
  /** 接口动作，例如 SentenceRecognition */
  action: string
  /** 接口版本，例如 2019-06-14 */
  version: string
  /** 请求体原文（JSON 字符串） */
  payload: string
  /** 秒级时间戳；默认取当前时间 */
  timestamp?: number
}

export function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex')
}

export function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest()
}

export function hmacSha256Hex(key: Buffer | string, data: string): string {
  return createHmac('sha256', key).update(data).digest('hex')
}

/**
 * 云 API 3.0 的 Authorization 头。
 * SignedHeaders 固定为 content-type;host;x-tc-action，与请求里的头一一对应，
 * 少一个头腾讯云就直接 403，所以这几处必须成对修改。
 */
export function tc3Authorization(params: Tc3Params): string {
  const timestamp = params.timestamp ?? Math.floor(Date.now() / 1000)
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10)
  const canonicalHeaders = [
    'content-type:application/json; charset=utf-8',
    `host:${params.host}`,
    `x-tc-action:${params.action.toLowerCase()}`,
    ''
  ].join('\n')
  const canonicalRequest = [
    'POST',
    '/',
    '',
    canonicalHeaders,
    'content-type;host;x-tc-action',
    sha256Hex(params.payload)
  ].join('\n')

  const credentialScope = `${date}/${params.service}/tc3_request`
  const stringToSign = ['TC3-HMAC-SHA256', String(timestamp), credentialScope, sha256Hex(canonicalRequest)].join('\n')

  const secretDate = hmacSha256(`TC3${params.secretKey}`, date)
  const secretService = hmacSha256(secretDate, params.service)
  const secretSigning = hmacSha256(secretService, 'tc3_request')
  const signature = hmacSha256Hex(secretSigning, stringToSign)

  return `TC3-HMAC-SHA256 Credential=${params.secretId}/${credentialScope}, SignedHeaders=content-type;host;x-tc-action, Signature=${signature}`
}

/** 云 API 3.0 请求头（不含 Content-Length，交给 fetch 自己算） */
export function tc3Headers(params: Tc3Params): Record<string, string> {
  const timestamp = params.timestamp ?? Math.floor(Date.now() / 1000)
  return {
    Authorization: tc3Authorization({ ...params, timestamp }),
    'Content-Type': 'application/json; charset=utf-8',
    Host: params.host,
    'X-TC-Action': params.action,
    'X-TC-Version': params.version,
    'X-TC-Timestamp': String(timestamp),
    'X-TC-Region': ''
  }
}

/** HmacSHA1 → Base64 → URL 编码。`+`、`=`、`/` 必须编码，否则服务端验签失败。 */
export function hmacSha1UrlSignature(secretKey: string, rawText: string): string {
  const digest = createHmac('sha1', secretKey).update(rawText).digest('base64')
  return encodeURIComponent(digest)
}
