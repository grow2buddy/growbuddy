import { randomUUID } from 'node:crypto'
import { PassThrough } from 'node:stream'
import { CHUNK_BYTES, FRAME_BEGIN, FRAME_CHUNK, FRAME_END, FRAME_ERROR, MAX_MEDIA_BYTES, decodeFrame, encodeFrame } from './protocol.js'
import { RelayStats } from '../observability/relay-stats.js'

export interface RelayResult {
  status: number
  headers?: Record<string, string>
  body?: unknown
  code?: string
  message?: string
}

export class DesktopOfflineError extends Error {
  constructor() {
    super('desktop_offline')
  }
}

interface SocketLike {
  send(data: string | Buffer, callback?: (error?: Error) => void): void
  close(code?: number, reason?: string): void
  on(event: string, listener: (...args: any[]) => void): void
  readyState: number
  bufferedAmount: number
}

interface PendingRequest {
  resolve: (result: RelayResult) => void
  timer: NodeJS.Timeout
}

interface UploadTransfer {
  resolve: (value: { name: string; size: number }) => void
  reject: (error: Error) => void
}

interface DownloadTransfer {
  resolve: (value: { mime: string; size: number; stream: PassThrough }) => void
  reject: (error: Error) => void
  stream: PassThrough
  timer: NodeJS.Timeout
  started: boolean
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export interface OnlineInfo {
  familyId: string
  deviceId: string
  connectedAt: string
  appVersion: string | null
  platform: string | null
  ip: string | null
  lastPongAt: string
}

export class DesktopConnection {
  readonly familyId: string
  readonly deviceId: string
  readonly connectedAt: string
  readonly appVersion: string | null
  readonly platform: string | null
  readonly ip: string | null
  private readonly socket: SocketLike
  private readonly pending = new Map<string, PendingRequest>()
  private readonly uploads = new Map<number, UploadTransfer>()
  private readonly downloads = new Map<number, DownloadTransfer>()
  private transferSeq = 1
  private lastPong = Date.now()
  private heartbeat: NodeJS.Timeout | null = null
  private disposed = false
  private readonly onClose: () => void
  private readonly stats: RelayStats

  constructor(
    familyId: string,
    deviceId: string,
    socket: SocketLike,
    onClose: () => void,
    info: { appVersion?: string | null; platform?: string | null; ip?: string | null } = {},
    stats: RelayStats = new RelayStats()
  ) {
    this.familyId = familyId
    this.deviceId = deviceId
    this.connectedAt = new Date().toISOString()
    this.appVersion = info.appVersion ?? null
    this.platform = info.platform ?? null
    this.ip = info.ip ?? null
    this.socket = socket
    this.onClose = onClose
    this.stats = stats
    socket.on('message', (data: Buffer | string, isBinary?: boolean) => {
      const buffer = Buffer.isBuffer(data) ? data : Buffer.from(String(data))
      if (isBinary) {
        this.handleBinary(buffer)
      } else {
        this.stats.noteMessage('received')
        this.handleText(buffer.toString('utf8'))
      }
    })
    socket.on('close', () => this.dispose())
    socket.on('error', () => this.dispose())
    this.heartbeat = setInterval(() => {
      this.sendJson({ type: 'ping' })
      if (Date.now() - this.lastPong > 60_000) this.socket.close(4000, 'heartbeat timeout')
    }, 20_000)
  }

  isOpen(): boolean {
    return this.socket.readyState === 1
  }

  describe(): OnlineInfo {
    return {
      familyId: this.familyId,
      deviceId: this.deviceId,
      connectedAt: this.connectedAt,
      appVersion: this.appVersion,
      platform: this.platform,
      ip: this.ip,
      lastPongAt: new Date(this.lastPong).toISOString()
    }
  }

  close(code = 4000, reason = 'closed'): void {
    try {
      this.socket.close(code, reason)
    } catch {
      // already closed
    }
  }

  private sendJson(payload: unknown): void {
    if (!this.isOpen()) return
    this.stats.noteMessage('sent')
    this.socket.send(JSON.stringify(payload))
  }

  sendDevices(devices: unknown[]): void {
    this.sendJson({ type: 'devices', devices })
  }

  private handleText(text: string): void {
    let message: Record<string, unknown>
    try {
      message = JSON.parse(text) as Record<string, unknown>
    } catch {
      return
    }
    const type = message.type
    if (type === 'pong') {
      this.lastPong = Date.now()
      return
    }
    if (type === 'response') {
      const id = typeof message.id === 'string' ? message.id : ''
      const entry = this.pending.get(id)
      if (!entry) return
      this.pending.delete(id)
      clearTimeout(entry.timer)
      entry.resolve({
        status: Number(message.status) || 200,
        headers:
          message.headers && typeof message.headers === 'object'
            ? (message.headers as Record<string, string>)
            : undefined,
        body: message.body
      })
      return
    }
    if (type === 'error') {
      const id = typeof message.id === 'string' ? message.id : ''
      const entry = this.pending.get(id)
      if (!entry) return
      this.pending.delete(id)
      clearTimeout(entry.timer)
      entry.resolve({
        status: Number(message.status) || 500,
        code: typeof message.code === 'string' ? message.code : undefined,
        message: typeof message.message === 'string' ? message.message : undefined
      })
      return
    }
    if (type === 'media:result') {
      const transferId = Number(message.transferId)
      const transfer = this.uploads.get(transferId)
      if (!transfer) return
      this.uploads.delete(transferId)
      if (message.ok) {
        transfer.resolve({
          name: typeof message.name === 'string' ? message.name : '',
          size: Number(message.size) || 0
        })
      } else {
        transfer.reject(
          new Error(typeof message.error === 'string' ? message.error : '电脑端保存图片失败')
        )
      }
    }
  }

  private handleBinary(data: Buffer): void {
    const frame = decodeFrame(data)
    if (!frame) return
    this.stats.noteMedia('download', frame.payload.length)
    const transfer = this.downloads.get(frame.transferId)
    if (!transfer) return
    if (frame.kind === FRAME_BEGIN) {
      let meta: { name?: string; mime?: string; size?: number } = {}
      try {
        meta = JSON.parse(frame.payload.toString('utf8')) as typeof meta
      } catch {
        // ignore
      }
      clearTimeout(transfer.timer)
      transfer.started = true
      transfer.resolve({
        mime: meta.mime || 'application/octet-stream',
        size: Number(meta.size) || 0,
        stream: transfer.stream
      })
      return
    }
    if (frame.kind === FRAME_CHUNK) {
      if (!transfer.stream.destroyed) transfer.stream.write(frame.payload)
      return
    }
    if (frame.kind === FRAME_END) {
      this.downloads.delete(frame.transferId)
      if (!transfer.stream.destroyed) transfer.stream.end()
      return
    }
    if (frame.kind === FRAME_ERROR) {
      this.downloads.delete(frame.transferId)
      let message = '图片读取失败'
      try {
        message = (JSON.parse(frame.payload.toString('utf8')) as { message?: string }).message || message
      } catch {
        // ignore
      }
      const error = new Error(message)
      if (!transfer.started) transfer.reject(error)
      transfer.stream.destroy(error)
    }
  }

  request(method: string, payload: Record<string, unknown>, timeoutMs = 15_000): Promise<RelayResult> {
    if (!this.isOpen()) return Promise.reject(new DesktopOfflineError())
    const id = `r_${randomUUID()}`
    return new Promise<RelayResult>((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        resolve({ status: 504, code: 'desktop_timeout', message: '电脑端响应超时' })
      }, timeoutMs)
      this.pending.set(id, { resolve, timer })
      this.sendJson({ type: 'request', id, method, ...payload })
    })
  }

  async uploadMedia(
    stream: AsyncIterable<Buffer>,
    meta: { name: string; mime: string; size?: number }
  ): Promise<{ name: string; size: number }> {
    if (!this.isOpen()) throw new DesktopOfflineError()
    const transferId = this.transferSeq++
    const resultPromise = new Promise<{ name: string; size: number }>((resolve, reject) => {
      this.uploads.set(transferId, { resolve, reject })
    })

    const sendFrame = (kind: number, seq: number, payload: Buffer): void => {
      if (!this.isOpen()) return
      this.socket.send(encodeFrame({ transferId, kind, seq, payload }))
    }

    sendFrame(
      FRAME_BEGIN,
      0,
      Buffer.from(JSON.stringify({ direction: 'upload', name: meta.name, mime: meta.mime, size: meta.size }))
    )

    let seq = 0
    let total = 0
    try {
      for await (const chunk of stream) {
        total += chunk.length
        if (total > MAX_MEDIA_BYTES) {
          sendFrame(FRAME_ERROR, 0, Buffer.from(JSON.stringify({ message: '图片太大，最多 10MB' })))
          throw new Error('图片太大，最多 10MB')
        }
        for (let offset = 0; offset < chunk.length; offset += CHUNK_BYTES) {
          const slice = chunk.subarray(offset, offset + CHUNK_BYTES)
          sendFrame(FRAME_CHUNK, seq++, slice)
          while (this.socket.bufferedAmount > 4 * 1024 * 1024) await delay(10)
        }
      }
      sendFrame(FRAME_END, 0, Buffer.alloc(0))
      return await resultPromise
    } catch (error) {
      this.uploads.delete(transferId)
      throw error
    } finally {
      this.stats.noteMedia('upload', total)
    }
  }

  downloadMedia(name: string): Promise<{ mime: string; size: number; stream: PassThrough }> {
    if (!this.isOpen()) return Promise.reject(new DesktopOfflineError())
    const transferId = this.transferSeq++
    return new Promise((resolve, reject) => {
      const stream = new PassThrough()
      // 桌面端回「图片不存在」时会用 destroy(error) 结束这个流；PassThrough 没挂 error 监听
      // 就会把 'error' 抛成进程级未捕获异常，整台中继直接退出（手机端随之「电脑未连接」）。
      // 这里兜一个空监听，真正的错误由 reject 与路由层转成 404/502 回应。
      stream.on('error', () => {})
      const timer = setTimeout(() => {
        this.downloads.delete(transferId)
        reject(new Error('电脑端读取图片超时'))
        stream.destroy()
      }, 15_000)
      this.downloads.set(transferId, { resolve, reject, stream, timer, started: false })
      this.sendJson({ type: 'request', id: `m_${transferId}`, method: 'media:download', name })
    })
  }

  private dispose(): void {
    if (this.disposed) return
    this.disposed = true
    if (this.heartbeat) clearInterval(this.heartbeat)
    this.heartbeat = null
    for (const entry of this.pending.values()) {
      clearTimeout(entry.timer)
      entry.resolve({ status: 503, code: 'desktop_offline', message: '电脑已离线' })
    }
    this.pending.clear()
    for (const transfer of this.uploads.values()) {
      transfer.reject(new DesktopOfflineError())
    }
    this.uploads.clear()
    for (const transfer of this.downloads.values()) {
      clearTimeout(transfer.timer)
      transfer.reject(new DesktopOfflineError())
      transfer.stream.destroy()
    }
    this.downloads.clear()
    this.onClose()
  }
}

export class RelayHub {
  private readonly connections = new Map<string, DesktopConnection>()
  /** 进程内运行计数：连接、消息、媒体字节；重启清零 */
  readonly stats: RelayStats

  constructor(options: { stats?: RelayStats } = {}) {
    this.stats = options.stats ?? new RelayStats()
  }

  attach(
    familyId: string,
    deviceId: string,
    socket: SocketLike,
    info: { appVersion?: string | null; platform?: string | null; ip?: string | null } = {}
  ): DesktopConnection {
    const existing = this.connections.get(familyId)
    if (existing) existing.close(4001, 'replaced')
    let connection: DesktopConnection
    connection = new DesktopConnection(familyId, deviceId, socket, () => {
      if (this.connections.get(familyId) === connection) this.connections.delete(familyId)
      this.stats.noteConnection('close', familyId, deviceId)
      this.syncOnline()
    }, info, this.stats)
    this.connections.set(familyId, connection)
    this.stats.noteConnection('open', familyId, deviceId)
    this.syncOnline()
    return connection
  }

  private syncOnline(): void {
    const online = this.listOnline()
    this.stats.noteOnline(new Set(online.map((entry) => entry.familyId)).size, online.length)
  }

  get(familyId: string): DesktopConnection | null {
    const connection = this.connections.get(familyId) ?? null
    return connection && connection.isOpen() ? connection : null
  }

  has(familyId: string): boolean {
    return Boolean(this.get(familyId))
  }

  listOnline(): OnlineInfo[] {
    const result: OnlineInfo[] = []
    for (const connection of this.connections.values()) {
      if (connection.isOpen()) result.push(connection.describe())
    }
    return result
  }

  /** 在线家庭对应的连接详情，deviceId 维度便于后台定位具体设备 */
  onlineByDevice(): Map<string, OnlineInfo> {
    const map = new Map<string, OnlineInfo>()
    for (const info of this.listOnline()) map.set(info.deviceId, info)
    return map
  }

  closeFamily(familyId: string): boolean {
    const connection = this.connections.get(familyId)
    if (!connection) return false
    connection.close(4003, 'admin kicked')
    this.connections.delete(familyId)
    return true
  }

  /**
   * 后台吊销设备后断开该设备当前的电脑连接。
   * 4004 与心跳超时 4000、被顶替 4001、服务停机 4002 区分开，客户端可提示「设备已被移除」。
   */
  closeDevice(deviceId: string, code = 4004, reason = 'device revoked'): boolean {
    for (const [familyId, connection] of this.connections) {
      if (connection.deviceId !== deviceId) continue
      connection.close(code, reason)
      this.connections.delete(familyId)
      return true
    }
    return false
  }

  closeAll(): void {
    for (const connection of this.connections.values()) {
      connection.close(4002, 'shutdown')
    }
    this.connections.clear()
  }
}
