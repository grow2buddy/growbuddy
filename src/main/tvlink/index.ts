import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { hostname } from 'node:os'
import { ipcMain } from 'electron'
import type { AppData, TvEpicConfirmResult } from '../../shared/types'
import type { TvEpicCard, TvEpicPendingPayload } from '../../shared/tv'
import { buildBoardPayload } from './board'
import { buildEpicPendingPayload, pendingTellRecords } from './epic'
import { buildGalleryPayload } from './gallery'
import { buildGrowthPayload, type TvMediaUrl } from './growth'
import { buildStudyPayload } from './study'
import { serveMediaInDir, serveTvWeb, tvWebDir } from './media'
import { recordClientLog } from '../clientLogs'
import { resolveApkInfo } from '../tvsetup/apk'
import { consumeTicket, isPrivateAddress, serverIdOf } from '../discovery'

const BODY_LIMIT = 16 * 1024
const CONFIRM_TIMEOUT_MS = 8000

export interface TvHelloInfo {
  deviceName: string
  model: string
  androidVersion: string
  appVersion: string
  address: string
}

export interface TvLinkOptions {
  getData: () => AppData | null
  /** 渲染层已算好的史诗摘要（投屏与电视共用，不落库） */
  getEpicSummary?: () => Record<string, TvEpicCard[]> | undefined
  /** 返回 false 表示渲染层窗口不可用（应用在托盘但主窗口已销毁） */
  sendToRenderer: (channel: string, payload: unknown) => boolean
  worksDir: () => string
  recordingsDir: () => string
}

interface Waiter {
  resolve: (result: TvEpicConfirmResult) => void
  timer: NodeJS.Timeout
}

let options: TvLinkOptions | null = null
let sessionToken = ''
let helloHandler: ((info: TvHelloInfo) => void) | null = null
let lastSeenAt: string | null = null
let lastHelloAt: string | null = null
let lastClientName = ''
let lastClientAddress = ''
let lastClientAppVersion = ''
let helloCount = 0
/** 电视连续 90 秒没发任何请求就算离线：心跳 30 秒一次，留三次的余量 */
const ONLINE_WINDOW_MS = 90_000
let ipcRegistered = false
const waiters = new Map<string, Waiter>()

/** 当前使用的局域网令牌：向导会话优先，其次保存到设置里的令牌 */
function activeToken(): string {
  return sessionToken || options?.getData()?.settings.tvClient?.token || ''
}

function tokenValid(token: string): boolean {
  const expected = activeToken()
  return Boolean(expected) && token === expected
}

/**
 * 局域网广播用：家长没在向导里配过令牌时，现场生成一个随进程存活的令牌。
 * 这样电脑一开机广播出去，电视收到就能直接连，不需要在电脑上点任何确认。
 */
export function ensureTvToken(): string {
  if (sessionToken) return sessionToken
  const saved = options?.getData()?.settings.tvClient?.token
  if (saved) return saved
  sessionToken = randomBytes(16).toString('hex')
  return sessionToken
}

function requirePinOf(data: AppData | null): boolean {
  return data?.settings.tvClient?.epicRequirePin !== false
}

function json(response: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store'
  })
  response.end(body)
}

function addressOf(request: IncomingMessage): string {
  return (request.socket.remoteAddress ?? '').replace(/^::ffff:/, '')
}

async function readJson(request: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > BODY_LIMIT) throw new Error('request body too large')
    chunks.push(buffer)
  }
  if (size === 0) return {}
  const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
}

function touch(request: IncomingMessage): void {
  lastSeenAt = new Date().toISOString()
  lastClientAddress = addressOf(request)
}

/** 向导完成安装后调用：写入会话令牌并等待电视上报 hello */
export function configureTvLink(config: {
  token: string
  onHello?: (info: TvHelloInfo) => void
}): void {
  sessionToken = config.token
  helloHandler = config.onHello ?? null
}

export function tvLinkSnapshot(): {
  token: string
  lastSeenAt: string | null
  lastHelloAt: string | null
  clientName: string
  clientAddress: string
  clientAppVersion: string
  helloCount: number
  online: boolean
  apkVersionName: string
  apkVersionCode: number
  webReady: boolean
} {
  const apk = resolveApkInfo()
  return {
    token: activeToken(),
    lastSeenAt,
    lastHelloAt,
    clientName: lastClientName,
    clientAddress: lastClientAddress,
    clientAppVersion: lastClientAppVersion,
    helloCount,
    online: Boolean(lastSeenAt) && Date.now() - Date.parse(lastSeenAt as string) < ONLINE_WINDOW_MS,
    apkVersionName: apk.versionName ?? '',
    apkVersionCode: apk.versionCode ?? 0,
    webReady: Boolean(tvWebDir())
  }
}

function requestEpicConfirm(recordId: string): Promise<TvEpicConfirmResult> {
  if (!options) {
    return Promise.resolve({ ok: false, error: '电脑端未就绪，请在电脑上打开宝贝快长大' })
  }
  const requestId = randomBytes(8).toString('hex')
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      waiters.delete(requestId)
      resolve({ ok: false, error: '电脑端没有响应，请确认电脑上的宝贝快长大正在运行' })
    }, CONFIRM_TIMEOUT_MS)
    waiters.set(requestId, { resolve, timer })
    const sent = options?.sendToRenderer('tvlink:epic-confirm', { requestId, recordId }) ?? false
    if (!sent) {
      clearTimeout(timer)
      waiters.delete(requestId)
      resolve({ ok: false, error: '电脑端未就绪，请在电脑上打开宝贝快长大' })
    }
  })
}

/** 渲染层完成点亮后回传结果；未知请求（已超时）直接丢弃 */
export function handleTvEpicConfirmResult(
  requestId: string,
  result: TvEpicConfirmResult
): void {
  const waiter = waiters.get(requestId)
  if (!waiter) return
  waiters.delete(requestId)
  clearTimeout(waiter.timer)
  waiter.resolve(result)
}

async function handleHello(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL
): Promise<void> {
  const body = await readJson(request).catch(() => ({}) as Record<string, unknown>)
  const token = String(body.token ?? url.searchParams.get('token') ?? '')
  if (!tokenValid(token)) {
    json(response, 403, { ok: false, error: '电视端未授权，请重新连接电视' })
    return
  }
  touch(request)
  const info: TvHelloInfo = {
    deviceName: String(body.deviceName ?? '').trim(),
    model: String(body.model ?? '').trim(),
    androidVersion: String(body.androidVersion ?? '').trim(),
    appVersion: String(body.appVersion ?? '').trim(),
    address: addressOf(request)
  }
  lastHelloAt = new Date().toISOString()
  lastClientName = info.deviceName || info.model
  lastClientAppVersion = info.appVersion
  helloCount += 1
  helloHandler?.(info)
  const data = options?.getData() ?? null
  const apk = resolveApkInfo()
  json(response, 200, {
    ok: true,
    requirePin: requirePinOf(data),
    serverTime: new Date().toISOString(),
    tvAppVersionName: apk.versionName ?? '',
    tvAppVersionCode: apk.versionCode ?? 0
  })
}

async function handleConfirm(
  request: IncomingMessage,
  response: ServerResponse
): Promise<void> {
  const data = options?.getData() ?? null
  if (!data) {
    json(response, 503, { ok: false, error: '电脑端未就绪，请在电脑上打开宝贝快长大' })
    return
  }
  const body = await readJson(request).catch(() => null)
  if (!body) {
    json(response, 400, { ok: false, error: '请求内容无效' })
    return
  }
  if (!tokenValid(String(body.token ?? ''))) {
    json(response, 403, { ok: false, error: '电视端未授权，请重新连接电视' })
    return
  }
  touch(request)
  const recordId = String(body.recordId ?? '')
  const record = pendingTellRecords(data).find((item) => item.id === recordId)
  if (!record) {
    json(response, 409, { ok: false, error: '这一关已经点亮，或者不存在' })
    return
  }
  if (requirePinOf(data)) {
    const pin = typeof body.pin === 'string' ? body.pin : ''
    if (!data.settings.parentPin || pin !== data.settings.parentPin) {
      json(response, 403, { ok: false, error: '家长密码不正确' })
      return
    }
  }
  const result = await requestEpicConfirm(recordId)
  json(response, 200, result)
}

function mediaUrlFactory(token: string): TvMediaUrl {
  return (scope, name) =>
    `/tv-link/media/${scope}/${encodeURIComponent(token)}/${encodeURIComponent(name)}`
}

/**
 * 票据换令牌：通用发现（v2）广播里只带一次性票据，设备拿票据来换真正的令牌。
 *
 * 这样明文广播里不再出现长期令牌——同一 Wi-Fi 下抓到包也只能换一次，
 * 且票据 60 秒过期。旧版电视（只看 18770 的 v1 广播）仍由 v1 通道带令牌，
 * 兼容期结束后移除。
 */
async function handlePair(
  request: IncomingMessage,
  response: ServerResponse
): Promise<void> {
  const from = addressOf(request)
  if (!isPrivateAddress(from)) {
    json(response, 403, { ok: false, error: '只允许局域网内配对' })
    return
  }
  const body = await readJson(request).catch(() => null)
  if (!body) {
    json(response, 400, { ok: false, error: '请求内容无效' })
    return
  }
  const ticket = String(body.ticket ?? '')
  if (!consumeTicket(ticket, 'tv')) {
    json(response, 403, {
      ok: false,
      error: '配对票据已失效，请稍等电视重新发现电脑（每 5 秒广播一次）'
    })
    return
  }
  const deviceName = String(body.deviceName ?? body.model ?? '').trim()
  lastSeenAt = new Date().toISOString()
  lastClientAddress = from
  if (deviceName) lastClientName = deviceName
  lastClientAppVersion = String(body.appVersion ?? '')
  helloCount++
  helloHandler?.({
    deviceName: deviceName || '电视',
    model: String(body.model ?? deviceName ?? '电视'),
    androidVersion: String(body.androidVersion ?? ''),
    appVersion: String(body.appVersion ?? ''),
    address: from
  })
  const token = ensureTvToken()
  json(response, 200, {
    ok: true,
    token,
    serverId: serverIdOf(),
    name: hostname(),
    serverTime: new Date().toISOString()
  })
}

async function routeTvLink(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL
): Promise<void> {
  const pathname = url.pathname
  if (pathname === '/tv-link/pair' && request.method === 'POST') {
    await handlePair(request, response)
    return
  }

  if (pathname === '/tv-link/hello' && request.method === 'POST') {
    await handleHello(request, response, url)
    return
  }

  // 电视端（网页或壳）出问题时把现场信息回传，电脑端按天存档
  if (pathname === '/tv-link/log' && request.method === 'POST') {
    const body = await readJson(request).catch(() => null)
    const token = String(body?.token ?? url.searchParams.get('token') ?? '')
    if (!tokenValid(token)) {
      json(response, 403, { ok: false, error: '电视端未授权' })
      return
    }
    touch(request)
    const count = recordClientLog(body, addressOf(request))
    json(response, count ? 200 : 400, { ok: count > 0, count })
    return
  }

  const mediaMatch = /^\/tv-link\/media\/(works|recordings)\/([^/]+)\/(.+)$/.exec(pathname)
  if (mediaMatch) {
    const [, scope, token, rawName] = mediaMatch
    if (!tokenValid(token)) {
      json(response, 403, { ok: false, error: '电视端未授权' })
      return
    }
    let name = ''
    try {
      name = decodeURIComponent(rawName)
    } catch {
      name = ''
    }
    touch(request)
    const dir =
      scope === 'works' ? options?.worksDir() : options?.recordingsDir()
    if (!dir) {
      json(response, 503, { ok: false, error: '电脑端未就绪' })
      return
    }
    serveMediaInDir(request, response, dir, name)
    return
  }

  const token = url.searchParams.get('token') ?? ''
  if (!tokenValid(token)) {
    json(response, 403, { ok: false, error: '电视端未授权，请重新连接电视' })
    return
  }
  touch(request)
  const data = options?.getData() ?? null

  if (pathname === '/tv-link/ping') {
    const apk = resolveApkInfo()
    json(response, 200, {
      ok: true,
      ready: Boolean(data),
      requirePin: requirePinOf(data),
      serverTime: new Date().toISOString(),
      // 心跳顺便带回内置电视端版本，电视据此判断自己是否落后
      tvAppVersionName: apk.versionName ?? '',
      tvAppVersionCode: apk.versionCode ?? 0
    })
    return
  }

  if (pathname === '/tv-link/app') {
    // 电视端「检查更新」用：只报电脑端内置 APK 的版本，升级动作仍由电脑端走 adb 推送
    const apk = resolveApkInfo()
    json(response, 200, {
      ok: true,
      available: apk.available,
      versionName: apk.versionName ?? '',
      versionCode: apk.versionCode ?? 0,
      size: apk.size ?? 0,
      sha256: apk.sha256 ?? '',
      builtAt: apk.builtAt ?? '',
      error: apk.error ?? ''
    })
    return
  }

  if (pathname === '/tv-link/epic/confirm' && request.method === 'POST') {
    await handleConfirm(request, response)
    return
  }

  if (!data) {
    json(response, 503, { ok: false, error: '电脑端未就绪，请在电脑上打开宝贝快长大' })
    return
  }

  const childId = url.searchParams.get('childId')
  if (pathname === '/tv-link/board') {
    json(response, 200, buildBoardPayload(data, new Date(), 'tv', options?.getEpicSummary?.()))
    return
  }
  const mediaUrl = mediaUrlFactory(token)
  if (pathname === '/tv-link/study') {
    const payload = buildStudyPayload(data, childId)
    if (!payload) {
      json(response, 404, { ok: false, error: '还没有孩子档案' })
      return
    }
    json(response, 200, payload)
    return
  }
  if (pathname === '/tv-link/growth') {
    const payload = buildGrowthPayload(data, childId, mediaUrl)
    if (!payload) {
      json(response, 404, { ok: false, error: '还没有孩子档案' })
      return
    }
    json(response, 200, payload)
    return
  }
  if (pathname === '/tv-link/gallery') {
    const payload = buildGalleryPayload(data, childId, mediaUrl)
    if (!payload) {
      json(response, 404, { ok: false, error: '还没有孩子档案' })
      return
    }
    json(response, 200, payload)
    return
  }
  if (pathname === '/tv-link/epic/pending') {
    const payload: TvEpicPendingPayload = buildEpicPendingPayload(data, childId)
    json(response, 200, payload)
    return
  }

  json(response, 404, { ok: false, error: '接口不存在' })
}

/** 处理电视端请求；返回 false 表示不是电视端路由 */
export async function handleTvLinkRequest(
  request: IncomingMessage,
  response: ServerResponse,
  url: URL
): Promise<boolean> {
  if (url.pathname === '/tv-ui' || url.pathname.startsWith('/tv-ui/')) {
    await serveTvWeb(request, response, url.pathname)
    return true
  }
  if (!url.pathname.startsWith('/tv-link/')) return false
  await routeTvLink(request, response, url)
  return true
}

export function initTvLink(next: TvLinkOptions): void {
  options = next
  if (ipcRegistered) return
  ipcRegistered = true
  ipcMain.on(
    'tvlink:epic-confirm-result',
    (_event, payload: { requestId?: string; result?: TvEpicConfirmResult }) => {
      if (!payload?.requestId || !payload.result) return
      handleTvEpicConfirmResult(payload.requestId, payload.result)
    }
  )
}

export function shutdownTvLink(): void {
  for (const [requestId, waiter] of waiters) {
    waiters.delete(requestId)
    clearTimeout(waiter.timer)
    waiter.resolve({ ok: false, error: '电脑端正在关闭' })
  }
  options = null
  helloHandler = null
}
