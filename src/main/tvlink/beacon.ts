import { createSocket, type Socket } from 'node:dgram'
import { networkInterfaces } from 'node:os'

/** 电视端监听的固定端口：改这里要同步改 android/tvapp/.../Discovery.java */
export const TV_BEACON_PORT = 18770

const INTERVAL_MS = 5000

export interface TvBeaconInput {
  /** 电脑名，电视端会显示「已找到电脑：XXX」 */
  name: string
  /** 电视可访问的候选地址（多网卡时全给），电视按顺序试 */
  urls: string[]
  /** 当前有效的电视端令牌，广播出去让电视直接用 */
  token: string
  appVersion: string
}

export interface TvBeaconPayload extends TvBeaconInput {
  service: 'growbuddy-tv'
  proto: 1
}

/**
 * 广播内容：只带「我是谁、在哪、用什么令牌」。
 * 电视收到就能直接连接，不需要家长在电脑上确认任何东西。
 */
export function buildBeaconPayload(input: TvBeaconInput): TvBeaconPayload {
  return {
    service: 'growbuddy-tv',
    proto: 1,
    name: input.name,
    urls: input.urls.filter((item) => Boolean(item)),
    token: input.token,
    appVersion: input.appVersion
  }
}

/** 有线/无线/虚拟网卡都算上，避免多网卡时电视收不到 */
export function broadcastTargets(): string[] {
  const targets = new Set<string>(['255.255.255.255'])
  for (const list of Object.values(networkInterfaces())) {
    for (const item of list ?? []) {
      if (item.family !== 'IPv4' || item.internal) continue
      const address = item.address.split('.').map(Number)
      const mask = item.netmask.split('.').map(Number)
      if (address.length !== 4 || mask.length !== 4) continue
      if (address.some((part) => !Number.isFinite(part)) || mask.some((part) => !Number.isFinite(part))) {
        continue
      }
      const broadcast = address
        .map((part, index) => (part | (~mask[index] & 255)) & 255)
        .join('.')
      targets.add(broadcast)
    }
  }
  return [...targets]
}

let socket: Socket | null = null
let timer: NodeJS.Timeout | null = null

/** 开始周期广播；重复调用无副作用 */
export function startTvBeacon(read: () => TvBeaconInput | null): void {
  if (socket) return
  const next = createSocket({ type: 'udp4', reuseAddr: true })
  socket = next
  // 广播失败（没有网卡、被防火墙拦）不该影响主流程，静默重试即可
  next.on('error', () => undefined)
  next.bind(() => {
    try {
      socket?.setBroadcast(true)
    } catch {
      // 个别系统不允许设置广播，send 时会失败，交给下面的回调吞掉
    }
    send()
    timer = setInterval(send, INTERVAL_MS)
    timer.unref?.()
  })

  function send(): void {
    const input = read()
    if (!input || input.urls.length === 0 || !input.token) return
    const payload = Buffer.from(JSON.stringify(buildBeaconPayload(input)), 'utf8')
    for (const target of broadcastTargets()) {
      socket?.send(payload, TV_BEACON_PORT, target, () => undefined)
    }
  }
}

export function stopTvBeacon(): void {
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