import { createServer, type IncomingMessage, type Server } from 'node:http'
import { randomUUID } from 'node:crypto'
import { WebSocketServer, type RawData, type WebSocket } from 'ws'
import { ProtocolError, parseClientMessage, type ClientMessage, type ServerMessage } from './protocol.js'
import { VoiceSession, type SessionSocket } from './session.js'
import type { TurnDeps, TurnResult } from './pipeline.js'

/**
 * 小芽语音 WS 服务（电脑端，默认 8789）。
 *
 * 为什么单独一个端口、不并进 homebridge 的 8788：
 * - 8788 是配对/设备 HTTP 面，走 JSON + 令牌；这里要长期挂二进制音频流，
 *   心跳、背压、断线重连的语义都不一样，混在一起谁都不好调；
 * - 端口可配置，企业内网只要放通一个即可。
 *
 * 安全边界：
 * - 只接受握手时带 authorize() 通过的设备（默认要求 loopback/私网 + 已配对令牌）；
 * - 单帧 ≤ 4KB、单连接缓冲 ≤ 15 秒，防内存被灌；
 * - hello 必须在 5 秒内到达，否则断开。
 */

const HELLO_TIMEOUT_MS = 5_000
const HEARTBEAT_MS = 30_000
const MAX_PAYLOAD = 64 * 1024

export interface VoiceServerOptions {
  port: number
  host?: string
  /** 校验 hello：返回 true 才建会话；可以在这里查配对令牌、限制设备 */
  authorize(
    message: Extract<ClientMessage, { type: 'hello' }>,
    remoteAddress: string,
    token: string
  ): boolean
  /** 每台设备一份依赖（识别/回应/合成），方便按孩子切换音色与提示词 */
  depsFor(deviceId: string): TurnDeps
  log?(event: string, data?: Record<string, unknown>): void
  onStateChange?(deviceId: string, state: string): void
  /** 一轮说完（含文本与耗时）：电脑端用来上报家长端对话记录 */
  onTurn?(deviceId: string, info: TurnResult & { ms: number; audioMs: number }): void
  /** 逐条打印上下行报文（台架排查用，默认关闭：一句 2 秒的录音就是十几条帧） */
  verbose?: boolean
}

export interface VoiceServerHandle {
  port: number
  connections(): number
  close(): Promise<void>
}

export function startVoiceServer(options: VoiceServerOptions): Promise<VoiceServerHandle> {
  const sockets = new Set<WebSocket>()
  const sessions = new Map<WebSocket, VoiceSession>()
  /** 每条连接一个活性标记：心跳靠它判断对端是真断还是假活 */
  const alive = new Map<WebSocket, { value: boolean }>()
  const server: Server = createServer((_req, res) => {
    // 只提供 WS；HTTP 探活给一个固定回执，方便运维 curl
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify({ ok: true, service: 'growbuddy-voicebridge' }))
  })
  const wss = new WebSocketServer({ server, maxPayload: MAX_PAYLOAD })

  wss.on('connection', (socket: WebSocket, request: IncomingMessage) => {
    const remote = (request.socket.remoteAddress ?? '').replace(/^::ffff:/, '')
    // 设备令牌走 URL query：固件侧不用额外写握手头，也方便抓包排查
    let token = ''
    try {
      token = new URL(request.url ?? '/', 'http://localhost').searchParams.get('token') ?? ''
    } catch {
      token = ''
    }
    sockets.add(socket)
    /* 现场排查用：终端到底有没有连上来。连上来但没握手、握手了但鉴权不过，
     * 都从这一行往后看；一行都没有，就是终端压根没发连接。 */
    options.log?.('server.connect', { remote, path: (request.url ?? '').split('?')[0] })
    const liveness = { value: true }
    alive.set(socket, liveness)
    let session: VoiceSession | null = null

    const hello = setTimeout(() => {
      if (!session) {
        send(socket, { type: 'error', code: 'HandshakeTimeout', message: '5 秒内没有收到 hello' })
        socket.close()
      }
    }, HELLO_TIMEOUT_MS)

    socket.on('message', (data: RawData, isBinary: boolean) => {
      liveness.value = true
      if (isBinary) {
        const bytes = Buffer.isBuffer(data) ? data.length : (data as ArrayBuffer).byteLength
        if (options.verbose) options.log?.('session.frame', { bytes, state: session?.currentState })
        if (!session) {
          send(socket, { type: 'error', code: 'NoHandshake', message: '先发 hello 再送音频' })
          return
        }
        session.handleBinary(Buffer.isBuffer(data) ? data : Buffer.from(data as ArrayBuffer))
        return
      }
      const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data)
      let message: ClientMessage
      try {
        message = parseClientMessage(text)
      } catch (error) {
        const code = error instanceof ProtocolError ? error.code : 'BadMessage'
        send(socket, { type: 'error', code, message: error instanceof Error ? error.message : '报文不合法' })
        return
      }

      if (options.verbose) {
        options.log?.('session.text', {
          type: message.type,
          state: (message as { state?: string }).state,
          bytes: text.length
        })
      }

      if (message.type === 'hello') {
        if (session) return
        if (message.version < 1) {
          send(socket, { type: 'error', code: 'OldProtocol', message: '协议版本太旧，请升级固件' })
          socket.close()
          return
        }
        if (!options.authorize(message, remote, token)) {
          options.log?.('server.unauthorized', { device: message.deviceId, remote })
          send(socket, { type: 'error', code: 'Unauthorized', message: '这台终端还没有和电脑端配对' })
          socket.close()
          return
        }
        clearTimeout(hello)
        const sessionId = randomUUID()
        const deviceSocket: SessionSocket = {
          send: (payload) => send(socket, JSON.parse(payload) as ServerMessage),
          sendBinary: (payload) => {
            // 1 = OPEN；用数字避免 ws 实例/类常量在不同版本上的取值差异
            if (socket.readyState === 1) socket.send(payload, { binary: true })
          },
          close: () => socket.close()
        }
        session = new VoiceSession({
          sessionId,
          deviceId: message.deviceId,
          socket: deviceSocket,
          deps: options.depsFor(message.deviceId),
          onState: (state) => options.onStateChange?.(message.deviceId, state),
          onTurn: (info) => options.onTurn?.(message.deviceId, info),
          log: options.log
        })
        sessions.set(socket, session)
        options.log?.('server.session', { device: message.deviceId, deviceCode: message.deviceCode, remote })
        return
      }

      if (!session) {
        send(socket, { type: 'error', code: 'NoHandshake', message: '先发 hello' })
        return
      }
      if (message.type === 'ping') {
        send(socket, { type: 'pong', ts: message.ts })
        return
      }
      session.handleMessage(message)
    })

    socket.on('pong', () => {
      liveness.value = true
    })
    socket.on('error', (error: Error) => {
      options.log?.('server.socket-error', { remote, error: error.message })
    })
    socket.on('close', () => {
      clearTimeout(hello)
      session?.close()
      sessions.delete(socket)
      alive.delete(socket)
      sockets.delete(socket)
      options.log?.('server.closed', { remote })
    })
  })

  // 心跳：终端断网后 TCP 可能假活，30 秒没有 pong 就清掉，免得占着会话
  const heartbeat = setInterval(() => {
    for (const socket of sockets) {
      const liveness = alive.get(socket)
      if (!liveness) continue
      if (!liveness.value) {
        socket.terminate()
        continue
      }
      liveness.value = false
      try {
        socket.ping()
      } catch {
        socket.terminate()
      }
    }
  }, HEARTBEAT_MS)

  return new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(options.port, options.host ?? '0.0.0.0', () => {
      const address = server.address()
      const port = typeof address === 'object' && address ? address.port : options.port
      options.log?.('server.listen', { port })
      resolve({
        port,
        connections: () => sockets.size,
        close: async () => {
          clearInterval(heartbeat)
          for (const socket of sockets) socket.terminate()
          await new Promise<void>((done) => wss.close(() => done()))
          await new Promise<void>((done) => server.close(() => done()))
        }
      })
    })
  })
}

function send(socket: WebSocket, message: ServerMessage): void {
  if (socket.readyState !== 1) return
  socket.send(JSON.stringify(message))
}

