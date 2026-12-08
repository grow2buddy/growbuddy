import { createReadStream } from 'node:fs'
import { PassThrough } from 'node:stream'
import log from '../logger'
import { CHUNK_BYTES, FRAME_BEGIN, FRAME_CHUNK, FRAME_END, FRAME_ERROR, decodeFrame, encodeFrame } from './frames'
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

export class CloudTunnel {
  private readonly options: TunnelOptions
  private socket: any = null
  private stopped = true
  private backoff = 1000
  private reconnectTimer: NodeJS.Timeout | null = null
  private readonly uploads = new Map<number, UploadTransfer>()
  private connecting = false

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
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.reconnectTimer = null
    try {
      this.socket?.close()
    } catch {
      // ignore
    }
    this.socket = null
    this.options.onStatus('disconnected')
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
    try {
      const socket = new WebSocketImpl!(url, {
        headers: { Authorization: `Bearer ${this.options.token}` }
      })
      this.socket = socket
      socket.onopen = () => {
        this.connecting = false
        this.backoff = 1000
        logger.info('云端中继连接成功')
        this.options.onStatus('connected')
      }
      socket.onmessage = (event: { data: unknown }) => {
        void this.handleMessage(event.data)
      }
      socket.onclose = (event?: { code?: number; reason?: string }) => {
        this.connecting = false
        this.socket = null
        if (this.stopped) {
          logger.info('云端隧道已主动停止')
          return
        }
        logger.warn('云端中继连接关闭', { code: event?.code, reason: event?.reason })
        this.options.onStatus('disconnected')
        this.scheduleReconnect()
      }
      socket.onerror = (event?: { message?: string; error?: unknown }) => {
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
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.backoff = Math.min(this.backoff * 2, 30_000)
      logger.info('准备重连云端中继', { retryInMs: this.backoff })
      this.connect()
    }, this.backoff)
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
