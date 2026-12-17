import { createReadStream } from 'node:fs'
import { PassThrough } from 'node:stream'
import log from '../logger'
import { CHUNK_BYTES, FRAME_BEGIN, FRAME_CHUNK, FRAME_END, FRAME_ERROR, decodeFrame, encodeFrame } from './frames'
import { nextBackoffBase, withJitter } from './backoff'
import { downloadTransferId } from './transfer'
import type { SyncResult } from '../sync/handlers'
import type { UploadedMedia } from '../sync/media'

const logger = log.scope('cloudsync')

type NodeWebSocketConstructor = new (
  url: string,
  options?: { headers?: Record<string, string> }
) => {
  readyState: number
  onopen: (() => void) | null
  onmessage: ((event: { data: unknown }) => void) | null
  onclose: ((event?: { code?: number; reason?: string }) => void) | null
  onerror: ((event?: { message?: string; error?: unknown }) => void) | null
  send: (data: string | Buffer) => void
  close: () => void
  /** ws 特有：立即销毁底层 TCP，不走关闭握手，用于强制踢掉半开连接 */
  terminate?: () => void
}

function resolveWebSocketConstructor(): NodeWebSocketConstructor | null {
  try {
    // Electron / Node 主进程固定使用独立 ws 实现；浏览器 WebSocket 构造器在主进程里不一定支持自定义握手头。
    return require('ws').WebSocket as NodeWebSocketConstructor
  } catch {
    return null
  }
}

const WebSocketImpl = resolveWebSocketConstructor()

type ConnStatus = 'connecting' | 'connected' | 'disconnected' | 'error'

export interface TunnelOptions {
  serverUrl: string
  token: string
  deviceId: string
  /** 本机应用版本与平台，随 WebSocket 握手一起上报，供管理后台展示 */
  appVersion: string
  platform: string
  onStatus: (status: ConnStatus, error?: string) => void
  onRequest: (method: string, payload: Record<string, unknown>) => Promise<SyncResult>
  onUpload: (stream: AsyncIterable<Buffer>, meta: { name: string; mime: string; size?: number }) => Promise<UploadedMedia>
  onResolveMedia: (name: string, variant: 'thumb' | 'full') => Promise<{ path: string; mime: string; size: number } | null>
  onDevices: (devices: Array<{ id: string; name: string; kind: string; tokenHash: string }>) => void
}

interface UploadTransfer {
  stream: PassThrough
  promise: Promise<UploadedMedia>
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** 服务端每 20s 发一次 ping；连续 45s 收不到任何报文就认为链路已死（中间设备静默断链时 TCP 仍是 ESTABLISHED） */
const INBOUND_TIMEOUT_MS = 45_000
/** 看门狗自身检查间隔 */
const WATCHDOG_INTERVAL_MS = 15_000
/** 握手超时：连接一直停在 CONNECTING 时也必须能重试，否则 connecting 标志会把后续重连全挡掉 */
const OPEN_TIMEOUT_MS = 20_000
/** 服务端吊销设备时使用的关闭码，收到后不要自动重连，提示重新登录 */
const DEVICE_REVOKED_CLOSE_CODE = 4004

export class CloudTunnel {
  private readonly options: TunnelOptions
  private socket: any = null
  private stopped = true
  private backoff = 1000
  private reconnectTimer: NodeJS.Timeout | null = null
  private readonly uploads = new Map<number, UploadTransfer>()
  private connecting = false
  /** 连接代次：旧 socket 的回调一律作废，避免强制重连后出现两条连接 */
  private generation = 0
  /** 最近一次收到服务端任何报文（含 ping）的时间，用于判断链路是否还活着 */
  private lastInboundAt = 0
  private watchdog: NodeJS.Timeout | null = null
  private openTimer: NodeJS.Timeout | null = null

  constructor(options: TunnelOptions) {
    this.options = options
  }

  start(): void {
    if (!WebSocketImpl) {
      logger.error('当前环境不支持 WebSocket，云端隧道无法启动')
      this.options.onStatus('error', '当前环境不支持 WebSocket')
      return
    }
    this.stopped = false
    logger.info('云端隧道开始启动', { serverUrl: this.options.serverUrl, deviceId: this.options.deviceId })
    this.connect()
  }

  stop(): void {
    this.stopped = true
    this.generation += 1
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.clearTimers()
    try {
      this.socket?.close()
    } catch {
      // ignore
    }
    this.socket = null
    this.options.onStatus('disconnected')
  }

  /**
   * 立即重建连接（系统唤醒、网络切换、用户点「立即同步」）。
   *
   * 与 forceClose 的区别：不排重连定时器，直接连。
   * 旧连接的回调靠 generation 作废，不会和新连接打架。
   */
  reconnect(reason: string): void {
    if (this.stopped) {
      this.start()
      return
    }
    logger.info('主动重建云端中继', { reason })
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    this.clearTimers()
    this.backoff = 1_000
    const socket = this.socket
    this.socket = null
    this.connecting = false
    this.generation += 1
    try {
      if (socket) {
        if (typeof socket.terminate === 'function') socket.terminate()
        else socket.close()
      }
    } catch (error) {
      logger.warn('关闭旧云端中继失败', error)
    }
    this.connect()
  }

  /** 清掉看门狗与握手定时器，所有关闭路径都要走到 */
  private clearTimers(): void {
    if (this.watchdog) clearInterval(this.watchdog)
    if (this.openTimer) clearTimeout(this.openTimer)
    this.watchdog = null
    this.openTimer = null
  }

  /**
   * 强制丢弃当前连接并交给 onclose 走重连。
   * close() 在链路已死时会卡在关闭握手（根本发不出去），所以优先 terminate 直接销毁 TCP。
   */
  private forceClose(reason: string): void {
    logger.warn('云端中继强制断开', { reason, socket: this.socket ? 'present' : 'none' })
    this.clearTimers()
    // 握手阶段的 socket 不会走正常关闭流程，这里必须自己把 connecting 复位，否则后续 connect 全被挡掉
    this.connecting = false
    // 作废旧 socket 的回调：重连已经由本方法安排，不让 onclose 再算一次退避
    this.generation += 1
    const socket = this.socket
    this.socket = null
    try {
      if (socket) {
        if (typeof socket.terminate === 'function') socket.terminate()
        else socket.close()
      }
    } catch (error) {
      logger.warn('强制断开云端中继失败', error)
    }
    // 兜底：terminate 后正常会触发 onclose，但半开链路上回调未必及时，
    // 这里先把重连排上；旧 socket 的回调已被 generation 作废，不会重复调度。
    this.scheduleReconnect()
  }

  /**
   * 看门狗：服务端每 20s ping 一次，只要 45s 内一条报文都没收到，
   * 就说明这条连接已经不中用了（中间设备静默丢包时 TCP 仍显示 ESTABLISHED，
   * onclose/onerror 永远不会触发，进程会一直以为在线，手机端则一直「电脑未连接」）。
   */
  private startWatchdog(): void {
    if (this.watchdog) clearInterval(this.watchdog)
    this.watchdog = setInterval(() => {
      if (this.stopped || !this.socket || this.socket.readyState !== 1) return
      const silentMs = Date.now() - this.lastInboundAt
      if (silentMs <= INBOUND_TIMEOUT_MS) return
      logger.warn('云端中继心跳超时', { silentMs, timeoutMs: INBOUND_TIMEOUT_MS })
      this.forceClose('heartbeat timeout')
    }, WATCHDOG_INTERVAL_MS)
    this.watchdog.unref?.()
  }

  private connect(): void {
    if (this.stopped || this.connecting) return
    this.connecting = true
    this.options.onStatus('connecting')
    const params = new URLSearchParams({
      version: this.options.appVersion,
      platform: this.options.platform
    })
    const url = `${this.options.serverUrl.replace(/^http/i, 'ws')}/v1/desktop/ws?${params.toString()}`
    logger.info('正在连接云端中继', { url, platform: this.options.platform, appVersion: this.options.appVersion })
    const generation = ++this.generation
    try {
      const socket = new WebSocketImpl!(url, {
        headers: { Authorization: `Bearer ${this.options.token}` }
      })
      this.socket = socket
      this.lastInboundAt = Date.now()
      this.openTimer = setTimeout(() => {
        this.openTimer = null
        if (generation !== this.generation) return
        if (!this.socket || this.socket.readyState === 1) return
        logger.warn('云端中继握手超时', { timeoutMs: OPEN_TIMEOUT_MS })
        this.options.onStatus('error', '连接云端中继超时')
        this.forceClose('open timeout')
      }, OPEN_TIMEOUT_MS)
      this.openTimer.unref?.()
      socket.onopen = () => {
        if (generation !== this.generation) return
        this.connecting = false
        this.backoff = 1000
        this.lastInboundAt = Date.now()
        if (this.openTimer) clearTimeout(this.openTimer)
        this.openTimer = null
        logger.info('云端中继连接成功')
        this.options.onStatus('connected')
        this.startWatchdog()
      }
      socket.onmessage = (event: { data: unknown }) => {
        if (generation !== this.generation) return
        // 任何从服务端下来的报文（ping / response / 二进制帧）都算链路存活
        this.lastInboundAt = Date.now()
        void this.handleMessage(event.data)
      }
      socket.onclose = (event?: { code?: number; reason?: string }) => {
        if (generation !== this.generation) return
        this.connecting = false
        this.clearTimers()
        this.socket = null
        if (this.stopped) {
          logger.info('云端隧道已主动停止')
          return
        }
        logger.warn('云端中继连接关闭', { code: event?.code, reason: event?.reason })
        if (event?.code === DEVICE_REVOKED_CLOSE_CODE) {
          // 设备已被管理员吊销：令牌已失效，继续重连只会反复 401
          this.stopped = true
          this.options.onStatus('error', '设备已被管理员吊销，请重新登录')
          return
        }
        this.options.onStatus('disconnected')
        this.scheduleReconnect()
      }
      socket.onerror = (event?: { message?: string; error?: unknown }) => {
        if (generation !== this.generation) return
        this.connecting = false
        if (this.stopped) return
        const message = event?.message || (event?.error instanceof Error ? event.error.message : '') || '云端连接失败'
        logger.error('云端中继连接错误', event?.error ?? new Error(message))
        this.options.onStatus('error', message)
      }
    } catch (error) {
      this.connecting = false
      const message = error instanceof Error ? error.message : '云端连接失败'
      logger.error('创建云端 WebSocket 失败', error)
      this.options.onStatus('error', message)
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect(): void {
    if (this.stopped) return
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.backoff = nextBackoffBase(this.backoff)
    const delay = withJitter(this.backoff)
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      logger.info('准备重连云端中继', { retryInMs: delay })
      this.connect()
    }, delay)
  }

  private sendJson(payload: unknown): void {
    if (!this.socket || this.socket.readyState !== 1) return
    this.socket.send(JSON.stringify(payload))
  }

  private sendBinary(payload: Buffer): void {
    if (!this.socket || this.socket.readyState !== 1) return
    this.socket.send(payload)
  }

  private async handleMessage(raw: unknown): Promise<void> {
    if (typeof raw === 'string') {
      this.handleText(raw)
      return
    }
    if (raw instanceof ArrayBuffer) {
      this.handleBinary(Buffer.from(raw))
      return
    }
    if (typeof Blob !== 'undefined' && raw instanceof Blob) {
      this.handleBinary(Buffer.from(await raw.arrayBuffer()))
      return
    }
    if (Buffer.isBuffer(raw)) this.handleBinary(raw)
  }

  private handleText(text: string): void {
    let message: Record<string, unknown>
    try {
      message = JSON.parse(text) as Record<string, unknown>
    } catch {
      return
    }
    const type = message.type
    if (type === 'ping') {
      this.sendJson({ type: 'pong' })
      return
    }
    if (type === 'devices') {
      const devices = Array.isArray(message.devices) ? message.devices : []
      this.options.onDevices(
        devices
          .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
          .map((item) => ({
            id: String(item.id ?? ''),
            name: String(item.name ?? ''),
            kind: String(item.kind ?? ''),
            tokenHash: String(item.tokenHash ?? '')
          }))
          .filter((item) => item.id && item.tokenHash)
      )
      return
    }
    if (type === 'request') {
      const id = typeof message.id === 'string' ? message.id : ''
      const method = typeof message.method === 'string' ? message.method : ''
      if (!id || !method) return
      void this.handleRequest(id, method, message)
    }
  }

  private async handleRequest(
    id: string,
    method: string,
    message: Record<string, unknown>
  ): Promise<void> {
    try {
      if (method === 'media:download') {
        const name = typeof message.name === 'string' ? message.name : ''
        const variant = message.variant === 'thumb' ? 'thumb' : 'full'
        // 服务端用 transferId 关联二进制帧，并在请求 id 里带了同一个序号（m_<id>）。
        // 早期这里随机生成 transferId，服务端匹配不到，所有云端图片都会超时。
        const transferId = downloadTransferId(id, message.transferId) ?? undefined
        await this.streamDownload(name, variant, transferId)
        return
      }
      const result = await this.options.onRequest(method, message)
      if (result.status === 304) {
        this.sendJson({ type: 'response', id, status: 304, headers: result.headers ?? {} })
        return
      }
      if (result.status >= 400) {
        this.sendJson({
          type: 'error',
          id,
          status: result.status,
          code: result.code ?? 'request_failed',
          message: result.message ?? '处理失败'
        })
        return
      }
      this.sendJson({
        type: 'response',
        id,
        status: result.status,
        headers: result.headers ?? {},
        body: result.body ?? { ok: true }
      })
    } catch (error) {
      logger.warn('处理云端请求失败', error)
      this.sendJson({
        type: 'error',
        id,
        status: 503,
        code: 'renderer_unavailable',
        message: error instanceof Error ? error.message : '电脑端处理失败'
      })
    }
  }

  private handleBinary(data: Buffer): void {
    const frame = decodeFrame(data)
    if (!frame) return
    if (frame.kind === FRAME_BEGIN) {
      let meta: { name?: string; mime?: string; size?: number } = {}
      try {
        meta = JSON.parse(frame.payload.toString('utf8')) as typeof meta
      } catch {
        // ignore
      }
      const stream = new PassThrough()
      const promise = this.options.onUpload(stream, {
        name: meta.name ?? '',
        mime: meta.mime ?? '',
        size: Number(meta.size) || undefined
      })
      this.uploads.set(frame.transferId, { stream, promise })
      void promise.then(
        (result) => {
          this.uploads.delete(frame.transferId)
          this.sendJson({
            type: 'media:result',
            transferId: frame.transferId,
            ok: true,
            name: result.name,
            size: result.size
          })
        },
        (error: unknown) => {
          this.uploads.delete(frame.transferId)
          this.sendJson({
            type: 'media:result',
            transferId: frame.transferId,
            ok: false,
            error: error instanceof Error ? error.message : '保存图片失败'
          })
        }
      )
      return
    }
    const transfer = this.uploads.get(frame.transferId)
    if (!transfer) return
    if (frame.kind === FRAME_CHUNK) {
      transfer.stream.write(frame.payload)
      return
    }
    if (frame.kind === FRAME_END) {
      transfer.stream.end()
      return
    }
    if (frame.kind === FRAME_ERROR) {
      transfer.stream.destroy(new Error('手机上传被中断'))
    }
  }

  private async streamDownload(
    name: string,
    variant: 'thumb' | 'full',
    transferId = Math.floor(Math.random() * 0xffffffff)
  ): Promise<void> {
    const media = await this.options.onResolveMedia(name, variant)
    if (!media) {
      this.sendBinary(
        encodeFrame({
          transferId,
          kind: FRAME_ERROR,
          seq: 0,
          payload: Buffer.from(JSON.stringify({ message: '图片不存在' }))
        })
      )
      return
    }
    const begin = Buffer.from(
      JSON.stringify({ direction: 'download', name, mime: media.mime, size: media.size })
    )
    this.sendBinary(encodeFrame({ transferId, kind: FRAME_BEGIN, seq: 0, payload: begin }))
    let seq = 0
    const stream = createReadStream(media.path, { highWaterMark: CHUNK_BYTES })
    try {
      for await (const chunk of stream) {
        this.sendBinary(
          encodeFrame({
            transferId,
            kind: FRAME_CHUNK,
            seq: seq++,
            payload: Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
          })
        )
        while (this.socket?.bufferedAmount > 4 * 1024 * 1024) await delay(10)
      }
      this.sendBinary(encodeFrame({ transferId, kind: FRAME_END, seq: 0, payload: Buffer.alloc(0) }))
    } catch (error) {
      this.sendBinary(
        encodeFrame({
          transferId,
          kind: FRAME_ERROR,
          seq: 0,
          payload: Buffer.from(
            JSON.stringify({ message: error instanceof Error ? error.message : '读取失败' })
          )
        })
      )
    }
  }
}
