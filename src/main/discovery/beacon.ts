import { createSocket, type RemoteInfo, type Socket } from 'node:dgram'
import {
  LAN_DISCOVERY_PORT,
  broadcastTargets,
  buildLanPayload,
  parseLanQuery,
  type LanBeaconInput
} from './protocol'

/**
 * 18771 端口的唯一持有者：通用局域网发现的服务端。
 *
 * 一个 socket 同时干三件事，避免手机端发现服务和电视端发现服务各自抢同一个端口：
 * 1. 每 5 秒广播一次 v2 报文（我是哪台电脑、在哪些地址、提供哪些服务）；
 * 2. 回应设备主动发来的「你在哪」（gb:query），立即单播回一次；
 * 3. 顺带兼容手机端的老问法（GROWBUDDY_PROBE），由 lanlink 注册处理函数。
 */

const SEND_INTERVAL_MS = 5000

export type ProbeResponder = (
  message: string,
  remote: RemoteInfo,
  send: (payload: Buffer) => void
) => boolean
export type LanPayloadProvider = () => string | null

let socket: Socket | null = null
let timer: NodeJS.Timeout | null = null
let provider: LanPayloadProvider | null = null
let probe: ProbeResponder | null = null
let lastSentAt = 0
let sentCount = 0
let answeredCount = 0

function payload(): Buffer | null {
  const body = provider?.()
  if (!body) return null
  return Buffer.from(body, 'utf8')
}

function send(): void {
  const body = payload()
  if (!body) return
  for (const target of broadcastTargets()) {
    socket?.send(body, LAN_DISCOVERY_PORT, target, () => undefined)
  }
  lastSentAt = Date.now()
  sentCount++
}

/** v2 广播内容由调用方提供：哪里取地址、带哪些服务由它决定 */
export function buildBeaconBody(input: LanBeaconInput): string {
  return JSON.stringify(buildLanPayload(input))
}

function ensureSocket(): Socket | null {
  if (socket) return socket
  let next: Socket
  try {
    next = createSocket({ type: 'udp4', reuseAddr: true })
  } catch {
    return null
  }
  socket = next
  // 没有网卡、被防火墙拦截都静默重试，不影响主流程
  next.on('error', () => undefined)
  next.on('message', (buffer: Buffer, rinfo: RemoteInfo) => {
    const text = buffer.toString('utf8')
    const reply = (payload: Buffer): void => {
      next.send(payload, rinfo.port, rinfo.address, () => undefined)
    }
    if (probe?.(text, rinfo, reply)) {
      answeredCount++
      return
    }
    if (!parseLanQuery(text)) return
    const body = payload()
    if (!body) return
    answeredCount++
    reply(body)
  })
  next.bind(LAN_DISCOVERY_PORT, () => {
    try {
      socket?.setBroadcast(true)
    } catch {
      // 个别系统不允许设置广播，send 时会失败，交给回调吞掉
    }
    send()
    timer = setInterval(send, SEND_INTERVAL_MS)
    timer.unref?.()
  })
  return next
}

function releaseIfIdle(): void {
  if (provider || probe) return
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  if (socket) {
    try {
      socket.close()
    } catch {
      // 已关闭时忽略
    }
    socket = null
  }
}

/** 开始周期广播；重复调用无副作用 */
export function startLanBeacon(read: LanPayloadProvider): void {
  provider = read
  ensureSocket()
}

export function stopLanBeacon(): void {
  provider = null
  releaseIfIdle()
}

/**
 * 注册老问法处理函数（手机端 GROWBUDDY_PROBE）。
 * 返回注销函数；注销后若没有其它使用者，端口随之释放。
 */
export function registerProbeResponder(responder: ProbeResponder): () => void {
  probe = responder
  ensureSocket()
  return () => {
    if (probe === responder) probe = null
    releaseIfIdle()
  }
}

export function lanBeaconSnapshot(): {
  running: boolean
  port: number
  lastSentAt: number
  sentCount: number
  answeredCount: number
} {
  return {
    running: Boolean(socket),
    port: LAN_DISCOVERY_PORT,
    lastSentAt,
    sentCount,
    answeredCount
  }
}