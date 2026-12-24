import { app, BrowserWindow, ipcMain } from 'electron'
import { randomBytes } from 'node:crypto'
import { createReadStream, existsSync, promises as fs, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import type { AppData, TvCastDevice, TvCastState } from '../../shared/types'
import type { TvPushSlotKind } from '../../shared/types'
import { isPrivateIPv4, type TvActiveEpic, type TvEpicCard } from '../../shared/tv'
import {
  castImage,
  castVideo,
  discoverTvCastDevices,
  probeCachedDevice,
  stopCast
} from './dlna'
import { encodeDashboardVideo } from './encoder'
import { buildTvFrameHtml, frameSignature, type TvFrameData } from './frame'
import { buildFrameChildren, buildFrameTimers } from './board'
import { childrenForChannel } from '../../shared/childChannels'
import { handleTvLinkRequest } from '../tvlink'
import { authorizeTvCastFirewall, getTvCastFirewallStatus } from './firewall'
import { runMiScene, turnOffTv, turnOnTv } from '../mi/tv'
import { isMiDeviceUnreachable, miErrorCodeOf, miErrorText } from '../mi/codes'
import {
  autoRetryDelayMs,
  canAttachSessionTimers,
  clampDurationMinutes,
  dueCastSlot,
  duePushSlot,
  isWeekend,
  localDateKey,
  presenceGate,
  sessionEndsAt,
  shouldStartEpicCast,
  shouldStartTimerCast,
  shouldStopCastAfterFailures,
  shouldStopEpicCast,
  shouldStopTimerCast,
  videoRefreshSeconds,
  videoSegmentSeconds
} from './schedule'
import log from '../logger'

const logger = log.scope('tvcast')

const FRAME_WIDTH = 1920
const FRAME_HEIGHT = 1080
/** 看板截图放大倍数：2 即输出 3840×2160，避免电视端放大后发虚 */
const FRAME_SCALE = 2
const CAPTURE_TIMEOUT_MS = 12_000
const PORT_START = 18760
const PORT_END = 18769
const AUTO_RETRY_MS = 30_000
const SCHEDULER_MS = 15_000
/** 电视开机后等待 DLNA 服务上线的最长时间 */
const POWER_ON_WAIT_MS = 45_000
const POWER_ON_RETRY_MS = 5_000
/** 保留最近几段视频，供电视端正在读取的旧视频继续流式播放 */
const SEGMENT_KEEP = 3

interface TvCastOptions {
  getData: () => AppData | null
  /** 渲染层算好的史诗摘要（按孩子 id），主进程只缓存不入库 */
  getEpicSummary?: () => Record<string, TvEpicCard[]>
  notify: (channel: string, payload: unknown) => void
}

interface CastSession {
  device: TvCastDevice
  auto: boolean
  /** 由计时开始自动触发的投屏，所有计时结束后自动停止 */
  timerTriggered: boolean
  /** 由史诗闯关自动触发的投屏，关闭关卡后自动停止 */
  epicTriggered: boolean
  token: string
  refreshSeconds: number
  videoSeconds: number
  interval: NodeJS.Timeout | null
  endTimer: NodeJS.Timeout | null
  pushing: boolean
  pending: boolean
  lastAttemptAt: number
  /** 上一次推流的画面签名，内容没变时跳过重新推流 */
  lastSignature: string
  lastCastAt: number
  /** 电视是否支持单段循环，不支持时按视频时长定期补推 */
  repeatSupported: boolean
  /** 不支持循环时的补推间隔（毫秒） */
  safetyMs: number
  /** 连续推流失败次数，达到阈值后自动停止，避免电视离线时反复渲染/编码 */
  failStreak: number
}

interface ServedMedia {
  token: string
  png: Buffer
  videos: Map<string, string>
  videoOrder: string[]
}

let options: TvCastOptions | null = null
let scheduler: NodeJS.Timeout | null = null
let server: Server | null = null
let serverPort = 0
let serverStarting: Promise<number> | null = null
let frameWindow: BrowserWindow | null = null
let renderChain: Promise<unknown> = Promise.resolve()
let served: ServedMedia | null = null
let segmentDir = ''
let session: CastSession | null = null
let starting = false
let dataDebounce: NodeJS.Timeout | null = null
let lastAutoAttemptAt = 0
let lastTimerCastAttemptAt = 0
let lastEpicCastAttemptAt = 0
/** 到点/分时段自动投屏的连续失败次数，用于退避重试；投屏成功即清零 */
let autoCastFailStreak = 0
const firedSlots = new Set<string>()
/** 家长手动停止计时投屏后，本轮计时不再自动重开 */
const dismissedTimerCastIds = new Set<string>()
/** 渲染层推送的当前闯关上下文（不落库）；null 表示没有进行中的关卡 */
let activeEpic: TvActiveEpic | null = null
/** 家长手动停止闯关投屏后，本轮关卡会话不再自动重开 */
let dismissedEpicCast = false
/** 当前由分时段引导推送触发的时段；普通到点/计时/闯关投屏为空 */
let activeSegment: TvPushSlotKind | null = null

let state: TvCastState = {
  phase: 'idle',
  mode: null,
  auto: false,
  deviceName: '',
  startedAt: null,
  endsAt: null,
  lastPushAt: null,
  lastError: null,
  frameCount: 0
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function emitState(): void {
  options?.notify('tvcast:state', state)
}

function ensureFrameWindow(): BrowserWindow {
  if (frameWindow && !frameWindow.isDestroyed()) return frameWindow
  // 用「屏幕外 + 全透明」的真实窗口渲染，CDP 才能稳定截到 4K 画面；
  // 隐藏窗口的截图会一直挂起，所以这里必须显示出来再放到屏幕外。
  // 先 show:false 建窗、再 showInactive()：由定时器触发的投屏刷新绝不会激活应用或抢焦点。
  frameWindow = new BrowserWindow({
    show: false,
    x: -20000,
    y: -20000,
    width: 1280,
    height: 720,
    useContentSize: true,
    opacity: 0,
    focusable: false,
    skipTaskbar: true,
    frame: false,
    hasShadow: false,
    webPreferences: {
      backgroundThrottling: false,
      sandbox: true,
      contextIsolation: true
    }
  })
  frameWindow.webContents.setAudioMuted(true)
  frameWindow.showInactive()
  return frameWindow
}

function withTimeout<T>(task: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}超时`)), ms)
    task.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

async function captureWithCdp(win: BrowserWindow): Promise<Buffer> {
  const dbg = win.webContents.debugger
  if (!dbg.isAttached()) dbg.attach('1.3')
  await dbg.sendCommand('Emulation.setDeviceMetricsOverride', {
    width: FRAME_WIDTH,
    height: FRAME_HEIGHT,
    deviceScaleFactor: FRAME_SCALE,
    mobile: false
  })
  await new Promise((resolve) => setTimeout(resolve, 160))
  const result = (await withTimeout(
    dbg.sendCommand('Page.captureScreenshot', {
      format: 'png',
      fromSurface: true,
      captureBeyondViewport: true
    }),
    CAPTURE_TIMEOUT_MS,
    '电视看板截图'
  )) as { data: string }
  return Buffer.from(result.data, 'base64')
}

/** 看板 HTML 落盘后再加载，避免长 data URL 在 Chromium 中偶发加载失败 */
async function writeFrameHtml(html: string): Promise<string> {
  const dir = join(app.getPath('userData'), 'tvcast')
  await fs.mkdir(dir, { recursive: true })
  const file = join(dir, 'frame.html')
  await fs.writeFile(file, html, 'utf8')
  return file
}

interface RenderedFrame {
  png: Buffer
  signature: string
}

/** 上一次编码好的分段：同一签名直接复用，避免同样的画面反复编码 4K 视频 */
interface CachedSegment {
  signature: string
  gen: string
  path: string
}

let cachedSegment: CachedSegment | null = null

/** 组装一帧看板数据；签名与渲染共用同一份快照，避免两次取数不一致 */
function buildFrameData(now: Date): TvFrameData {
  const current = options?.getData() ?? null
  const epicSummary = options?.getEpicSummary?.() ?? {}
  return {
    now,
    children: buildFrameChildren(current, 2, (childId) => epicSummary[childId], 'cast'),
    timers: buildFrameTimers(current, now, 'cast'),
    activeEpic: activeEpic ?? undefined,
    totalChildren: current ? childrenForChannel(current.children, 'cast').length : 0,
    segment: activeSegment ?? undefined
  }
}

/** 把一帧数据渲染成 4K 截图：写 HTML、离屏加载、等布局稳定后截图 */
async function renderFrameData(data: TvFrameData): Promise<Buffer> {
  const html = buildTvFrameHtml(data)
  const file = await writeFrameHtml(html)
  const win = ensureFrameWindow()
  await win.loadFile(file)
  // 等字体与布局稳定后再截图，避免首帧空白
  await new Promise((resolve) => setTimeout(resolve, 320))
  try {
    return await captureWithCdp(win)
  } catch (error) {
    logger.warn('4K 看板截图失败，回退到普通截图', error)
    try {
      if (win.webContents.debugger.isAttached()) {
        await win.webContents.debugger.sendCommand('Emulation.clearDeviceMetricsOverride')
      }
    } catch {
      // 忽略清理失败，继续尝试普通截图
    }
    const image = await win.webContents.capturePage()
    return image.toPNG()
  }
}

async function captureFrame(): Promise<RenderedFrame> {
  const data = buildFrameData(new Date())
  const png = await renderFrameData(data)
  return { png, signature: frameSignature(data) }
}

/** 串行渲染，防止多次刷新同时截图 */
function renderFrame(): Promise<RenderedFrame> {
  const task = renderChain.then(() => captureFrame())
  renderChain = task.catch(() => undefined)
  return task
}

/** 串行渲染指定快照（签名已在渲染前算好） */
function renderFrameDataQueued(data: TvFrameData): Promise<Buffer> {
  const task = renderChain.then(() => renderFrameData(data))
  renderChain = task.catch(() => undefined)
  return task
}

type HttpRequest = import('node:http').IncomingMessage
type HttpResponse = import('node:http').ServerResponse

/** 记录电视端的请求来源，便于排查“为什么还是图片/为什么变模糊” */
function clientInfo(request: HttpRequest): string {
  const ip = request.socket.remoteAddress ?? '-'
  const ua = String(request.headers['user-agent'] ?? '-')
  const range = String(request.headers.range ?? '-')
  return `ip=${ip} ua="${ua}" range="${range}"`
}

function parseRange(header: string, total: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim())
  if (!match) return null
  const [, rawStart, rawEnd] = match
  if (!rawStart && !rawEnd) return null
  let start = 0
  let end = total - 1
  if (!rawStart) {
    // bytes=-N 表示最后 N 字节
    const length = Number(rawEnd)
    if (!Number.isFinite(length) || length <= 0) return null
    start = Math.max(0, total - length)
  } else {
    start = Number(rawStart)
    if (rawEnd) end = Number(rawEnd)
  }
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  start = Math.max(0, Math.min(start, total - 1))
  end = Math.max(start, Math.min(end, total - 1))
  return { start, end }
}

/** 支持 Range 的 MP4 输出；电视播放器只会按需拉取片段 */
function serveVideo(request: HttpRequest, response: HttpResponse, filePath: string): void {
  let size = 0
  try {
    size = statSync(filePath).size
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' })
    response.end('not found')
    return
  }
  const range = request.headers.range
  const parsed = range ? parseRange(range, size) : null
  if (parsed) {
    response.writeHead(206, {
      'Content-Type': 'video/mp4',
      'Content-Length': parsed.end - parsed.start + 1,
      'Content-Range': `bytes ${parsed.start}-${parsed.end}/${size}`,
      'Accept-Ranges': 'bytes'
    })
    if (request.method === 'HEAD') {
      response.end()
      return
    }
    createReadStream(filePath, { start: parsed.start, end: parsed.end })
      .on('error', () => response.destroy())
      .pipe(response)
    return
  }
  response.writeHead(200, {
    'Content-Type': 'video/mp4',
    'Content-Length': size,
    'Accept-Ranges': 'bytes'
  })
  if (request.method === 'HEAD') {
    response.end()
    return
  }
  createReadStream(filePath)
    .on('error', () => response.destroy())
    .pipe(response)
}

function handleRequest(request: HttpRequest, response: HttpResponse): void {
  try {
    const url = new URL(request.url ?? '/', 'http://localhost')
    if (
      url.pathname === '/tv-ui' ||
      url.pathname.startsWith('/tv-ui/') ||
      url.pathname.startsWith('/tv-link/')
    ) {
      void handleTvLinkRequest(request, response, url).catch((error) => {
        logger.warn('电视端请求处理失败', error)
        try {
          response.writeHead(500, { 'Content-Type': 'text/plain' })
          response.end('server error')
        } catch {
          // 响应可能已经结束
        }
      })
      return
    }
    if (url.pathname === '/health') {
      response.writeHead(200, { 'Content-Type': 'text/plain' })
      response.end('ok')
      return
    }
    const imageMatch = /^\/tv\/([0-9a-f]{16})\/frame\.png$/.exec(url.pathname)
    const videoMatch = /^\/tv\/([0-9a-f]{16})\/([a-z0-9]+)\.mp4$/.exec(url.pathname)
    const token = imageMatch?.[1] ?? videoMatch?.[1] ?? ''
    if (!token || !served || token !== served.token) {
      response.writeHead(404, { 'Content-Type': 'text/plain' })
      response.end('not found')
      return
    }
    if (videoMatch) {
      const filePath = served.videos.get(videoMatch[2])
      logger.info(`电视请求视频 ${videoMatch[2]}.mp4 ${clientInfo(request)}`)
      if (!filePath) {
        response.writeHead(404, { 'Content-Type': 'text/plain' })
        response.end('not found')
        return
      }
      serveVideo(request, response, filePath)
      return
    }
    logger.info(`电视请求图片 ${clientInfo(request)}`)
    response.writeHead(200, {
      'Content-Type': 'image/png',
      'Content-Length': served.png.length,
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      Pragma: 'no-cache'
    })
    response.end(served.png)
  } catch (error) {
    logger.warn('投屏请求处理失败', error)
    response.writeHead(500)
    response.end()
  }
}

function listenOn(port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const next = createServer((request, response) => handleRequest(request, response))
    const onError = (error: Error): void => {
      next.close()
      reject(error)
    }
    next.once('error', onError)
    next.listen(port, '0.0.0.0', () => {
      next.off('error', onError)
      server = next
      serverPort = port
      logger.info(`电视投屏服务已启动：0.0.0.0:${port}`)
      resolve(port)
    })
  })
}

async function ensureServer(): Promise<number> {
  if (serverPort) return serverPort
  if (serverStarting) return serverStarting
  serverStarting = (async () => {
    let lastError: unknown = null
    for (let port = PORT_START; port <= PORT_END; port += 1) {
      try {
        return await listenOn(port)
      } catch (error) {
        lastError = error
      }
    }
    throw new Error(
      `本机 ${PORT_START}-${PORT_END} 端口都被占用，无法启动投屏服务`
    )
  })()
  try {
    return await serverStarting
  } catch (error) {
    throw new Error(errorText(error, '启动投屏服务失败'))
  } finally {
    serverStarting = null
  }
}

/** 选择与电视同网段的电脑 IP，避免多网卡时电视访问不到 */
function localAddressFor(host: string): string {
  const prefix = /^\d+\.\d+\.\d+\./.exec(host)?.[0] ?? ''
  let fallback = ''
  for (const list of Object.values(networkInterfaces())) {
    for (const info of list ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue
      // 跳过 VPN / APIPA 等非局域网地址，否则电视拿到 28.0.0.1 这类地址会直接播不了
      if (!isPrivateIPv4(info.address)) continue
      if (!fallback) fallback = info.address
      if (prefix && info.address.startsWith(prefix)) return info.address
    }
  }
  return fallback
}

function mediaBase(host: string): string {
  const local = localAddressFor(host)
  if (!local) throw new Error('电脑没有可用的局域网地址，请检查网络连接')
  return `http://${local}:${serverPort}/tv`
}

function frameUrl(host: string, token: string): string {
  return `${mediaBase(host)}/${token}/frame.png?t=${Date.now()}`
}

function segmentUrl(host: string, token: string, gen: string): string {
  return `${mediaBase(host)}/${token}/${gen}.mp4`
}

function ensureSegmentDir(): string {
  if (!segmentDir) segmentDir = join(app.getPath('userData'), 'tvcast', 'segments')
  return segmentDir
}

/** 清空历史分段，避免上次异常退出留下的文件占空间 */
async function resetSegments(): Promise<void> {
  // 分段目录一清，之前缓存的编码结果就失效了
  cachedSegment = null
  const dir = ensureSegmentDir()
  await fs.mkdir(dir, { recursive: true }).catch(() => undefined)
  try {
    const files = await fs.readdir(dir)
    await Promise.all(files.map((file) => fs.unlink(join(dir, file)).catch(() => undefined)))
  } catch {
    // 目录还不存在时忽略
  }
}

/** 释放当前服务的媒体文件；图片只在内存里，无需处理 */
function disposeServed(): void {
  const current = served
  served = null
  if (!current) return
  for (const filePath of current.videos.values()) {
    void fs.unlink(filePath).catch(() => undefined)
  }
}

function mediaFor(token: string, png: Buffer): ServedMedia {
  if (served && served.token === token) return served
  return { token, png, videos: new Map(), videoOrder: [] }
}

function sameRenderer(device: TvCastDevice, id: string, name: string): boolean {
  if (id && device.id === id) return true
  return Boolean(name) && device.name === name
}

async function resolveDevice(preferred?: TvCastDevice): Promise<TvCastDevice> {
  if (preferred) return preferred
  const config = options?.getData()?.settings?.tvCast
  if (!config || (!config.rendererId && !config.rendererName) || !config.rendererControlUrl) {
    throw new Error('请先在设置里选择投屏电视')
  }
  if (config.rendererLocation) {
    const cached = await probeCachedDevice(config.rendererLocation)
    if (cached && sameRenderer(cached, config.rendererId, config.rendererName)) return cached
  }
  const devices = await discoverTvCastDevices()
  const matched = devices.find((device) =>
    sameRenderer(device, config.rendererId, config.rendererName)
  )
  if (!matched) {
    throw new Error('没有找到投屏电视，请确认电视已开机，并和电脑连接同一个 Wi-Fi')
  }
  return matched
}

function miTvOf(): { id: string; name: string } {
  const timer = options?.getData()?.settings?.timer
  return { id: timer?.tvDeviceId ?? '', name: timer?.tvDeviceName ?? '' }
}

interface TvPowerResult {
  /** 是否执行了开机动作 */
  attempted: boolean
  /** 开机动作是否成功 */
  ok: boolean
  error?: string
}

/**
 * 直连开机被判定为「电视未响应」后，在这段时间内直接改走米家场景。
 * 米家电视待机时本来就不接远程开机指令（12-14 的三次 -704040005 都属此类），
 * 每次都先发一次必然失败的请求只会拉长投屏准备时间并刷告警。
 */
const POWER_ON_SKIP_MS = 30 * 60_000
let powerOnUnreachableAt = 0

/** 投屏前打开电视：优先米家电视直连，失败后回退到家长配置的米家场景 */
async function powerOnTv(): Promise<TvPowerResult> {
  const config = options?.getData()?.settings?.tvCast
  const mode = config?.powerOn ?? 'auto'
  if (mode === 'none') return { attempted: false, ok: false }
  const sceneId = config?.powerOnSceneId ?? ''
  const tv = miTvOf()

  const runScene = async (): Promise<TvPowerResult | null> => {
    if (!sceneId) return null
    try {
      await runMiScene(sceneId)
      logger.info('已执行米家场景打开电视')
      return { attempted: true, ok: true }
    } catch (error) {
      const message = miErrorText(error, '执行米家场景失败')
      logger.warn(`执行开机场景失败：${message}`)
      return { attempted: true, ok: false, error: message }
    }
  }

  if (mode === 'scene') {
    return (
      (await runScene()) ?? {
        attempted: true,
        ok: false,
        error: '请先选择用于打开电视的米家场景'
      }
    )
  }

  if (tv.id) {
    if (Date.now() - powerOnUnreachableAt < POWER_ON_SKIP_MS) {
      const fromScene = await runScene()
      if (fromScene) return fromScene
    }
    try {
      await turnOnTv(tv.id)
      powerOnUnreachableAt = 0
      logger.info(`已通过米家电视指令打开电视：${tv.name || tv.id}`)
      return { attempted: true, ok: true }
    } catch (error) {
      const message = miErrorText(error, '打开电视失败')
      if (isMiDeviceUnreachable(miErrorCodeOf(error))) powerOnUnreachableAt = Date.now()
      logger.warn(`米家电视直连开机失败，改用米家场景：${message}`)
      return (await runScene()) ?? { attempted: true, ok: false, error: message }
    }
  }

  const fallback = await runScene()
  if (fallback) return fallback
  logger.warn('没有配置自动开机方式，直接尝试投屏')
  return { attempted: false, ok: false }
}

/** 投屏结束后关闭电视；失败只记录日志，不影响下一次投屏 */
async function powerOffTv(): Promise<void> {
  const config = options?.getData()?.settings?.tvCast
  const mode = config?.powerOff ?? 'auto'
  if (mode === 'none') return
  const sceneId = config?.powerOffSceneId ?? ''

  if (mode === 'scene') {
    if (!sceneId) {
      logger.warn('没有选择用于关闭电视的米家场景')
      return
    }
    try {
      await runMiScene(sceneId)
      logger.info('已执行米家场景关闭电视')
    } catch (error) {
      logger.warn('执行关机场景失败', error)
    }
    return
  }

  const tv = miTvOf()
  if (!tv.id) {
    if (sceneId) {
      try {
        await runMiScene(sceneId)
        logger.info('未选择米家电视，已执行米家场景关闭电视')
        return
      } catch (error) {
        logger.warn('执行关机场景失败', error)
      }
    }
    logger.warn('没有选择米家电视，跳过自动关电视')
    return
  }
  try {
    await turnOffTv(tv.id)
    logger.info(`投屏结束，已关闭电视：${tv.name || tv.id}`)
  } catch (error) {
    if (sceneId) {
      try {
        await runMiScene(sceneId)
        logger.info('直连关电视失败，已执行米家场景关闭电视')
        return
      } catch {
        // 保留原始错误用于日志
      }
    }
    logger.warn(`投屏结束自动关电视失败：${miErrorText(error, '关闭电视失败')}`)
  }
}

/** 电视刚开机时 DLNA 还没就绪，短时间内反复探测，避免到点投屏直接失败 */
async function resolveDeviceAfterPowerOn(): Promise<TvCastDevice> {
  const deadline = Date.now() + POWER_ON_WAIT_MS
  let lastError: unknown = null
  while (true) {
    try {
      return await resolveDevice()
    } catch (error) {
      lastError = error
      if (Date.now() >= deadline) break
      await new Promise((resolve) => setTimeout(resolve, POWER_ON_RETRY_MS))
    }
  }
  throw lastError instanceof Error ? lastError : new Error('没有找到投屏电视')
}

/** 把看板画面推给电视：优先 4K 视频通道，编码或播放失败时回退图片通道 */
async function publishDashboard(
  device: TvCastDevice,
  token: string,
  frame: { png: Buffer; signature: string },
  videoSeconds: number,
  title: string
): Promise<{ mode: 'video' | 'image'; repeat: boolean; reused: boolean }> {
  const { png, signature } = frame
  const media = mediaFor(token, png)
  media.png = png
  // 同一签名在同一会话里只编码一次：安全补推、数据重复保存都直接复用已有 mp4
  const reusable =
    cachedSegment && cachedSegment.signature === signature && existsSync(cachedSegment.path)
      ? cachedSegment
      : null
  const reused = Boolean(reusable)
  const gen = reusable ? reusable.gen : Date.now().toString(36)
  let mp4Path = reusable ? reusable.path : ''
  try {
    if (reusable) {
      logger.info(`画面未变化，复用已生成的 4K 视频：seg-${gen}.mp4`)
    } else {
      const dir = ensureSegmentDir()
      await fs.mkdir(dir, { recursive: true })
      const pngPath = join(dir, `seg-${gen}.png`)
      mp4Path = join(dir, `seg-${gen}.mp4`)
      await fs.writeFile(pngPath, png)
      const encodeStarted = Date.now()
      try {
        await encodeDashboardVideo(pngPath, mp4Path, videoSeconds)
      } finally {
        await fs.unlink(pngPath).catch(() => undefined)
      }
      const size = statSync(mp4Path).size
      logger.info(
        `4K 看板视频生成完成：${videoSeconds}s ${(size / 1024 / 1024).toFixed(1)}MB，耗时 ${Date.now() - encodeStarted}ms`
      )
      cachedSegment = { signature, gen, path: mp4Path }
    }

    if (!media.videos.has(gen)) media.videos.set(gen, mp4Path)
    if (!media.videoOrder.includes(gen)) media.videoOrder.push(gen)
    while (media.videoOrder.length > SEGMENT_KEEP) {
      const old = media.videoOrder.shift()
      if (!old) break
      const oldPath = media.videos.get(old)
      media.videos.delete(old)
      // 复用的那一段可能还排在队首，不能把它删掉
      if (oldPath && oldPath !== mp4Path) await fs.unlink(oldPath).catch(() => undefined)
    }
    served = media
    const cast = await castVideo(
      device,
      segmentUrl(device.host, token, gen),
      title,
      videoSeconds
    )
    return { mode: 'video', repeat: cast.repeat, reused }
  } catch (error) {
    logger.warn(
      `4K 视频通道不可用，已自动降级为图片通道（画面继续刷新，清晰度略低）：${errorText(error, '编码或播放失败')}`
    )
    const fallback = mediaFor(token, png)
    fallback.png = png
    served = fallback
    await castImage(device, frameUrl(device.host, token), title)
    // 图片会常驻，不需要周期性补推
    return { mode: 'image', repeat: true, reused: false }
  }
}

async function pushFrame(force = false): Promise<void> {
  const current = session
  if (!current) return
  if (current.pushing) {
    current.pending = true
    return
  }
  // 数据频繁保存时抑制过密的推送
  if (!force && Date.now() - current.lastAttemptAt < 4000) return

  current.pushing = true
  current.lastAttemptAt = Date.now()
  const startedAt = Date.now()
  try {
    // 先按数据算签名，内容没变就不必再走一遍 4K 截图（截图本身就要 2s 上下）
    const data = buildFrameData(new Date())
    const signature = frameSignature(data)
    const contentChanged = !current.lastSignature || signature !== current.lastSignature
    const needSafety =
      Number.isFinite(current.safetyMs) &&
      Date.now() - current.lastCastAt >= current.safetyMs
    if (!contentChanged && !needSafety && state.lastPushAt) {
      // 画面没有任何变化，继续播放电视上已有的视频，避免重新推流造成黑屏
      logger.debug('看板内容未变化，跳过重复推流')
      return
    }
    const canReuseFrame = !contentChanged && Boolean(served?.png)
    let png: Buffer
    if (canReuseFrame) {
      // 内容没变、只是到点补推：复用上次截图与已编码的 mp4，既不截图也不重新编码
      png = served!.png
      logger.info('看板内容未变化，复用上次截图与已生成的 4K 视频')
    } else {
      png = await renderFrameDataQueued(data)
      logger.info(
        `看板截图完成：${FRAME_WIDTH * FRAME_SCALE}×${FRAME_HEIGHT * FRAME_SCALE} ${(png.length / 1024).toFixed(0)}KB，耗时 ${Date.now() - startedAt}ms`
      )
    }
    await ensureServer()
    const published = await publishDashboard(
      current.device,
      current.token,
      { png, signature },
      current.videoSeconds,
      '宝贝快长大 · 今日打卡'
    )
    current.lastSignature = signature
    current.lastCastAt = Date.now()
    current.failStreak = 0
    current.repeatSupported = published.repeat
    // 电视不支持单段循环时，在视频结束前补推一次，避免播完变黑
    current.safetyMs =
      published.mode === 'video' && !published.repeat
        ? Math.max(30_000, current.videoSeconds * 1000 - 15_000)
        : Number.POSITIVE_INFINITY
    state = {
      ...state,
      phase: 'casting',
      mode: published.mode,
      deviceName: current.device.name,
      lastPushAt: new Date().toISOString(),
      lastError: null,
      frameCount: state.frameCount + 1
    }
    emitState()
    logger.info(
      `电视投屏刷新完成：通道=${published.mode === 'video' ? '4K 视频' : '图片兜底'}${
        published.reused ? '（复用已有视频，未重新编码）' : ''
      }，总耗时 ${Date.now() - startedAt}ms`
    )
  } catch (error) {
    const message = errorText(error, '投屏刷新失败')
    current.failStreak += 1
    state = { ...state, lastError: message }
    emitState()
    logger.warn('电视投屏刷新失败', error)
    // 电视长时间离线（如被关机）时停止本轮投屏，避免每 30 秒重复渲染并编码 4K 视频
    if (shouldStopCastAfterFailures(current.failStreak)) {
      logger.warn(`电视连续 ${current.failStreak} 次无响应，已停止投屏`)
      await stopSession(false)
      state = { ...state, phase: 'error', lastError: message }
      emitState()
    }
  } finally {
    current.pushing = false
    if (current.pending) {
      current.pending = false
      setTimeout(() => {
        if (session === current) void pushFrame(true)
      }, 800)
    }
  }
}

async function stopSession(notifyTv: boolean, powerOff = false): Promise<void> {
  const current = session
  session = null
  activeSegment = null
  if (dataDebounce) {
    clearTimeout(dataDebounce)
    dataDebounce = null
  }
  if (!current) return
  if (current.interval) clearInterval(current.interval)
  if (current.endTimer) clearTimeout(current.endTimer)
  // 分段文件随会话释放，缓存也要一起作废
  cachedSegment = null
  disposeServed()
  if (notifyTv) {
    try {
      await stopCast(current.device)
    } catch (error) {
      logger.warn('停止电视投屏失败', error)
    }
  }
  // 只有到点触发的投屏才自动关机，手动投屏保持电视原有状态
  if (powerOff && current.auto) void powerOffTv()
  state = {
    phase: 'idle',
    mode: null,
    auto: false,
    deviceName: current.device.name,
    startedAt: null,
    endsAt: null,
    lastPushAt: null,
    lastError: null,
    frameCount: 0
  }
  emitState()
}

export async function startTvCast(
  auto: boolean,
  preferred?: TvCastDevice,
  trigger: 'auto' | 'timer' | 'epic' = 'auto'
): Promise<{ ok: boolean; error?: string }> {
  if (session) return { ok: false, error: '正在投屏中，请先停止当前投屏' }
  if (starting) return { ok: false, error: '正在准备投屏，请稍候' }
  const config = options?.getData()?.settings?.tvCast
  if (!preferred && !config?.rendererId && !config?.rendererName) {
    return { ok: false, error: '请先选择要投屏的电视' }
  }

  starting = true
  try {
    // 只有到点投屏才自动开机，手动「立即投屏」不改变电视电源状态
    const power = auto ? await powerOnTv() : { attempted: false, ok: false }
    const device = power.ok && !preferred
      ? await resolveDeviceAfterPowerOn()
      : await resolveDevice(preferred)
    await ensureServer()
    await resetSegments()
    const token = randomBytes(8).toString('hex')
    const startedAt = Date.now()
    const refreshSeconds = videoRefreshSeconds(config?.refreshSeconds)
    const videoSeconds = videoSegmentSeconds(config?.refreshSeconds)
    // 计时/闯关投屏跟随各自活动本身，不受「每次投屏时长」限制
    const endsAt =
      trigger === 'timer' || trigger === 'epic'
        ? null
        : sessionEndsAt(startedAt, clampDurationMinutes(config?.durationMinutes))

    const current: CastSession = {
      device,
      auto,
      timerTriggered: trigger === 'timer',
      epicTriggered: trigger === 'epic',
      token,
      refreshSeconds,
      videoSeconds,
      interval: null,
      endTimer: null,
      pushing: false,
      pending: false,
      lastAttemptAt: 0,
      lastSignature: '',
      lastCastAt: 0,
      repeatSupported: false,
      safetyMs: Number.POSITIVE_INFINITY,
      failStreak: 0
    }
    session = current
    state = {
      phase: 'casting',
      mode: null,
      auto,
      deviceName: device.name,
      startedAt: new Date(startedAt).toISOString(),
      endsAt: endsAt ? new Date(endsAt).toISOString() : null,
      lastPushAt: null,
      lastError: null,
      frameCount: 0
    }
    emitState()
    logger.info(`开始电视投屏：${device.name}，刷新 ${refreshSeconds}s，视频 ${videoSeconds}s`)

    await pushFrame(true)
    // 首次推流期间电视可能连续无响应并已被 stopSession 中止（关电视、切台、人不在）
    // 此时 session 已被置空，不能再按全局 session 设置定时器，否则抛 null 属性错误
    if (!canAttachSessionTimers(current, session)) {
      logger.warn(`投屏在准备阶段被中止（${device.name}）`)
      return { ok: false, error: state.lastError ?? '投屏在准备阶段被中止' }
    }
    if (!state.lastPushAt) throw new Error(state.lastError ?? '投屏失败')

    current.interval = setInterval(() => {
      void pushFrame()
    }, refreshSeconds * 1000)
    if (endsAt) {
      current.endTimer = setTimeout(
        () => void stopTvCast(),
        Math.max(1000, endsAt - Date.now())
      )
    }
    return { ok: true }
  } catch (error) {
    const message = errorText(error, '投屏失败')
    await stopSession(false)
    state = { ...state, phase: 'error', lastError: message }
    emitState()
    return { ok: false, error: message }
  } finally {
    starting = false
  }
}

export async function stopTvCast(): Promise<void> {
  // 家长手动停止后，让当前这批计时保持不投屏，避免下一次保存数据又自动打开
  if (session?.timerTriggered) {
    for (const id of runningTimerIds(options?.getData() ?? null)) dismissedTimerCastIds.add(id)
  }
  // 闯关投屏同理：本轮关卡会话内不再自动重开，等退出关卡后重置
  if (session?.epicTriggered) dismissedEpicCast = true
  await stopSession(true, true)
}

async function previewTvCast(): Promise<{ ok: boolean; image?: string; error?: string }> {
  try {
    const { png } = await renderFrame()
    return { ok: true, image: `data:image/png;base64,${png.toString('base64')}` }
  } catch (error) {
    const message = errorText(error, '生成投屏预览失败')
    logger.warn('生成投屏预览失败', error)
    return { ok: false, error: message }
  }
}

async function testTvCast(preferred?: TvCastDevice): Promise<{ ok: boolean; error?: string }> {
  if (session) {
    await pushFrame(true)
    return { ok: true }
  }
  try {
    const device = await resolveDevice(preferred)
    await ensureServer()
    await resetSegments()
    const token = randomBytes(8).toString('hex')
    const { png, signature } = await renderFrame()
    const published = await publishDashboard(
      device,
      token,
      { png, signature },
      videoSegmentSeconds(options?.getData()?.settings?.tvCast?.refreshSeconds),
      '宝贝快长大 · 投屏测试'
    )
    state = { ...state, mode: published.mode, lastError: null }
    emitState()
    return { ok: true }
  } catch (error) {
    const message = errorText(error, '测试投屏失败')
    state = { ...state, lastError: message }
    emitState()
    return { ok: false, error: message }
  }
}

function tickScheduler(): void {
  try {
    const data = options?.getData()
    const config = data?.settings?.tvCast
    const today = localDateKey(new Date())
    for (const key of Array.from(firedSlots)) {
      if (!key.startsWith(today)) firedSlots.delete(key)
    }
    if (!config?.enabled) {
      // 计时/闯关投屏独立于「到点投屏」开关，不在这里停掉
      if (session?.auto && !session.timerTriggered && !session.epicTriggered) {
        void stopSession(true, true)
      }
      return
    }
    if (!config.rendererId && !config.rendererName) return
    if (session || starting) return

    // 普通到点投屏：命中一个时间点就直接返回，本轮不再叠加分时段推送
    if (Array.isArray(config.times) && config.times.length > 0) {
      const due = dueCastSlot(new Date(), config.times, firedSlots)
      if (due) {
        if (Date.now() - lastAutoAttemptAt < autoRetryDelayMs(autoCastFailStreak)) return
        lastAutoAttemptAt = Date.now()
        void startTvCast(true).then((result) => {
          if (result.ok) {
            autoCastFailStreak = 0
            activeSegment = null
            firedSlots.add(due.key)
            logger.info(`到点投屏已开始：${due.time}`)
          } else {
            autoCastFailStreak += 1
            logger.warn(
              `到点投屏失败：${due.time} ${result.error ?? ''}；${autoRetryDelayMs(autoCastFailStreak) / 1000}s 后重试`
            )
          }
        })
        return
      }
    }

    // 周末（可选每天）分时段成长引导推送
    const wp = config.weekendPush
    if (!wp?.enabled) return
    if (wp.weekendsOnly && !isWeekend(new Date())) return
    if (wp.requirePresent) {
      // TODO: 接入米家人体传感器/摄像头在场判断后，把 null 换成真实在场布尔；
      // 信号源未接入前传 null，闸门视为在家，不拦截到点推送。
      if (!presenceGate(true, null)) {
        logger.info('检测到家中无人，本次分时段引导推送已跳过')
        return
      }
    }
    const duePush = duePushSlot(new Date(), wp.slots, firedSlots)
    if (!duePush) return
    if (Date.now() - lastAutoAttemptAt < autoRetryDelayMs(autoCastFailStreak)) return
    lastAutoAttemptAt = Date.now()
    void startTvCast(true).then((result) => {
      if (result.ok) {
        autoCastFailStreak = 0
        activeSegment = duePush.slot.kind
        firedSlots.add(duePush.key)
        logger.info(`分时段引导投屏已开始：${duePush.slot.kind} ${duePush.slot.time}`)
      } else {
        autoCastFailStreak += 1
        logger.warn(
          `分时段引导推送失败：${duePush.slot.time} ${result.error ?? ''}；${autoRetryDelayMs(autoCastFailStreak) / 1000}s 后重试`
        )
      }
    })
  } catch (error) {
    logger.error('电视投屏调度失败', error)
  }
}

function runningTimerIds(data: AppData | null): string[] {
  if (!data) return []
  const now = Date.now()
  return (data.timers ?? [])
    .filter((timer) => timer.status === 'running' && Date.parse(timer.endsAt) > now)
    .map((timer) => timer.id)
}

/** 计时开始/结束时自动开关投屏，与到点投屏互不抢占 */
function syncTimerCast(data: AppData | null): void {
  // 初始化完成前的数据加载不触发投屏，避免选项还没就绪就判定失败
  if (!options) return
  const ids = runningTimerIds(data)
  for (const id of Array.from(dismissedTimerCastIds)) {
    if (!ids.includes(id)) dismissedTimerCastIds.delete(id)
  }
  const settings = data?.settings
  if (session) {
    const ended = shouldStopTimerCast({ timerTriggered: session.timerTriggered, runningTimerIds: ids })
    const disabled = session.timerTriggered && !settings?.timer?.autoCast
    if (ended || disabled) void stopSession(true, true)
    return
  }
  if (starting) return
  const start = shouldStartTimerCast({
    autoCast: Boolean(settings?.timer?.autoCast),
    hasRenderer: Boolean(settings?.tvCast?.rendererControlUrl),
    casting: false,
    runningTimerIds: ids,
    dismissed: dismissedTimerCastIds
  })
  if (!start) {
    if (ids.length === 0) lastTimerCastAttemptAt = 0
    return
  }
  if (Date.now() - lastTimerCastAttemptAt < AUTO_RETRY_MS) return
  lastTimerCastAttemptAt = Date.now()
  void startTvCast(true, undefined, 'timer').then((result) => {
    if (!result.ok) {
      logger.warn(`计时自动投屏失败：${result.error ?? ''}`)
      return
    }
    // 投屏准备期间计时可能已经结束，启动后补一次检查
    const latest = options?.getData() ?? null
    if (!latest?.settings.timer?.autoCast || runningTimerIds(latest).length === 0) {
      void stopSession(true, true)
    }
  })
}

/** 闯关开始/关闭时自动开关投屏，与计时、到点投屏互不抢占 */
function syncEpicCast(data: AppData | null): void {
  if (!options) return
  const settings = data?.settings
  const autoCast = settings?.epic?.autoCast !== false
  if (session) {
    const ended = shouldStopEpicCast({
      epicTriggered: session.epicTriggered,
      activeEpic: Boolean(activeEpic)
    })
    const disabled = session.epicTriggered && !autoCast
    if (ended || disabled) void stopSession(true, true)
    return
  }
  if (starting) return
  const start = shouldStartEpicCast({
    autoCast,
    hasRenderer: Boolean(settings?.tvCast?.rendererControlUrl),
    casting: false,
    activeEpic: Boolean(activeEpic),
    dismissed: dismissedEpicCast
  })
  if (!start) {
    if (!activeEpic) lastEpicCastAttemptAt = 0
    return
  }
  if (Date.now() - lastEpicCastAttemptAt < AUTO_RETRY_MS) return
  lastEpicCastAttemptAt = Date.now()
  void startTvCast(true, undefined, 'epic').then((result) => {
    if (!result.ok) {
      logger.warn(`闯关自动投屏失败：${result.error ?? ''}`)
      return
    }
    // 投屏准备期间关卡可能已经关闭，启动后补一次检查
    const latest = options?.getData() ?? null
    if (!latest?.settings.epic || latest.settings.epic.autoCast === false || !activeEpic) {
      void stopSession(true, true)
    }
  })
}

/** 渲染层每次保存数据后调用：投屏中会尽快刷新画面 */
export function notifyTvCastDataChanged(data: AppData | null): void {
  syncTimerCast(data)
  syncEpicCast(data)
  if (!session) return
  const config = data?.settings?.tvCast
  if (session.auto && !session.timerTriggered && !session.epicTriggered && !config?.enabled) {
    void stopSession(true, true)
    return
  }
  const nextRefresh = videoRefreshSeconds(config?.refreshSeconds)
  if (nextRefresh !== session.refreshSeconds) {
    session.refreshSeconds = nextRefresh
    session.videoSeconds = videoSegmentSeconds(config?.refreshSeconds)
    if (session.interval) clearInterval(session.interval)
    session.interval = setInterval(() => {
      void pushFrame()
    }, nextRefresh * 1000)
  }
  if (dataDebounce) clearTimeout(dataDebounce)
  dataDebounce = setTimeout(() => {
    dataDebounce = null
    void pushFrame(true)
  }, 1800)
}

/** 渲染层上报当前闯关上下文（进入关卡 / 退出关卡），主进程据此自动开关投屏 */
export function setActiveEpic(active: TvActiveEpic | null): void {
  activeEpic = active
  // 退出关卡后重置手动关闭标记，下一次闯关可以再次自动投屏
  if (!active) dismissedEpicCast = false
  notifyTvCastDataChanged(options?.getData() ?? null)
}

function registerIpc(): void {
  ipcMain.handle('tvcast:get-state', () => state)
  ipcMain.handle('tvcast:scan', async () => {
    try {
      return await discoverTvCastDevices()
    } catch (error) {
      logger.warn('扫描投屏设备失败', error)
      return []
    }
  })
  ipcMain.handle('tvcast:start', (_event, device?: TvCastDevice) =>
    startTvCast(false, device)
  )
  ipcMain.handle('tvcast:stop', () => stopTvCast())
  ipcMain.handle('tvcast:test', (_event, device?: TvCastDevice) => testTvCast(device))
  ipcMain.handle('tvcast:preview', () => previewTvCast())
  ipcMain.handle('tvcast:firewall-status', () => getTvCastFirewallStatus())
  ipcMain.handle('tvcast:firewall-authorize', () => authorizeTvCastFirewall())
  ipcMain.on('tvcast:epic-active', (_event, active: unknown) => {
    setActiveEpic(active as TvActiveEpic | null)
  })
}

/** 供电视端安装向导复用投屏 HTTP 服务，不新增端口与防火墙规则 */
export async function ensureCastServer(): Promise<number> {
  return ensureServer()
}

export function castServerPort(): number {
  return serverPort
}

export function localAddressForHost(host: string): string {
  return localAddressFor(host)
}

/** 所有可用的局域网 IPv4（多网卡时电视需要挨个试） */
export function localAddresses(): string[] {
  const list: string[] = []
  for (const items of Object.values(networkInterfaces())) {
    for (const info of items ?? []) {
      if (info.family !== 'IPv4' || info.internal) continue
      if (!isPrivateIPv4(info.address)) continue
      if (!list.includes(info.address)) list.push(info.address)
    }
  }
  return list
}

export function initTvCast(next: TvCastOptions): void {
  options = next
  registerIpc()
  void resetSegments()
  if (scheduler) clearInterval(scheduler)
  scheduler = setInterval(tickScheduler, SCHEDULER_MS)
  setTimeout(tickScheduler, 5000)
}

export function shutdownTvCast(): void {
  if (scheduler) {
    clearInterval(scheduler)
    scheduler = null
  }
  if (dataDebounce) {
    clearTimeout(dataDebounce)
    dataDebounce = null
  }
  void stopSession(false)
  disposeServed()
  if (server) {
    try {
      server.close()
    } catch {
      // 服务可能尚未完全启动
    }
    server = null
    serverPort = 0
  }
  if (frameWindow && !frameWindow.isDestroyed()) frameWindow.destroy()
  frameWindow = null
}
