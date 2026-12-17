import { createHash, randomBytes, randomInt } from 'node:crypto'
import { createSocket, type RemoteInfo, type Socket as UdpSocket } from 'node:dgram'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AppData } from '../../shared/types'
import {
  normalizeTerminalSettings,
  TERMINAL_LIMITS,
  type HardwareBridgeState,
  type HardwareDevice,
  type HardwareEvent,
  type HardwareTerminalSettings,
  type TerminalReminder
} from '../../shared/hardware'
import { habitMedalBalance } from '../../shared/habits'
import { childrenForChannel } from '../../shared/childChannels'
import { surfaceQuote } from '../../shared/quotes'
import { parseHardwareEvent, publicDevice } from './events'
import { paginateReading, plainText, readingsForChild } from './readings'
import type { MainDataStore } from './store'
import { hashToken, normalizeDeviceId, tokenMatches } from '../hardwareToken'
import { fetchWeather } from '../weather'
import { synthesizeWav } from '../voice/tts'

const BODY_LIMIT = 1024
const VOICE_TEXT_LIMIT = 4096
const RATE_LIMIT = 30
const PAIR_TTL_MS = 120_000
const DISCOVERY_PORT = 8788
const TIMER_DEVICE_PREFIX = 'gb-'
/** 这些活动也带 minutes，但不算「写作业的时长」，屏上「今日 N 分钟」要把它们排除 */
const NON_TIMER_ACTIVITIES = new Set(['act_read'])
const LOCK_MS = 10 * 60_000
const MAX_FAILURES = 5
/** 「敲门没接上」的提示只保留十分钟、最多二十秒推一次最新状态 */
const KNOCK_VISIBLE_MS = 10 * 60_000
const KNOCK_NOTIFY_MS = 20_000
const CAPS = new Set([
  'light',
  'sensor',
  'display',
  'actuator',
  'mixed',
  'climate',
  'checkin',
  'door_motion',
  'focus',
  'plant',
  'button',
  'story',
  'voice',
  'reminder',
  'camera'
])

interface PairSession {
  code: string
  expiresAt: number
}

interface FailureState {
  count: number
  lockedUntil: number
}

export interface HomeBridgeServerOptions {
  store: MainDataStore
  getData: () => AppData | null
  notify: (channel: string, payload: unknown) => void
  onEvent?: (event: HardwareEvent) => void | Promise<void>
  /** 终端请求语音但路由为「只走小爱 / 关闭」时的降级播报 */
  onTerminalVoiceFallback?: (text: string) => void
  /**
   * 统一 TTS 路由：返回指定采样率的 WAV（设备固定要 24k）。
   * 不传时退回旧的 SAPI 直出，方便单测与最小注入。
   */
  speakVoice?: (text: string, sampleRate: number) => Promise<Buffer>
  /** 测试或多实例时改发现端口；设备固件默认 8788 */
  discoveryPort?: number
  now?: () => number
  log?: (event: string, payload?: Record<string, unknown>) => void
}

class HttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

function json(res: ServerResponse, status: number, body: unknown): void {
  if (res.writableEnded) return
  const text = JSON.stringify(body)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(text),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  })
  res.end(text)
}

function addressOf(req: IncomingMessage): string {
  return (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '').toLowerCase()
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^::ffff:/, '').toLowerCase().split('%')[0]
  if (ip === '::1' || ip === 'localhost') return true
  if (ip.includes(':')) {
    return ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb') ||
      ip.startsWith('fc') || ip.startsWith('fd')
  }
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return false
  }
  const [a, b] = parts
  return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 169 && b === 254)
}

async function readJson(req: IncomingMessage, limit = BODY_LIMIT): Promise<unknown> {
  const length = Number(req.headers['content-length'] ?? 0)
  if (Number.isFinite(length) && length > limit) {
    req.resume()
    throw new HttpError(413, `请求体超过 ${Math.round(limit / 1024)}KB`)
  }
  const contentType = req.headers['content-type'] ?? ''
  if (!/^application\/json(?:\s*;|$)/i.test(contentType)) throw new HttpError(415, '只接受 JSON')
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buffer.length
    if (size > limit) throw new HttpError(413, `请求体超过 ${Math.round(limit / 1024)}KB`)
    chunks.push(buffer)
  }
  if (size === 0) throw new HttpError(400, '请求体为空')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'JSON 格式不正确')
  }
}

function exactPair(input: unknown): { code: string; deviceId: string; name: string; caps: string[] } {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, '配对格式不正确')
  const body = input as Record<string, unknown>
  const allowed = new Set(['code', 'deviceId', 'name', 'caps'])
  const keys = Object.keys(body)
  if (keys.length !== 4 || keys.some((key) => !allowed.has(key))) {
    throw new HttpError(400, '配对字段不正确')
  }
  if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) throw new HttpError(400, '配对码不正确')
  if (typeof body.deviceId !== 'string' || !/^[A-Za-z0-9_.:-]{1,64}$/.test(body.deviceId)) {
    throw new HttpError(400, '设备 ID 不正确')
  }
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 40) {
    throw new HttpError(400, '设备名称不正确')
  }
  if (!Array.isArray(body.caps) || body.caps.length > 16 ||
      body.caps.some((cap) => typeof cap !== 'string' || !CAPS.has(cap))) {
    throw new HttpError(400, '设备能力不正确')
  }
  return {
    code: body.code,
    deviceId: body.deviceId,
    name: body.name.trim(),
    caps: [...new Set(body.caps as string[])]
  }
}

function deviceKind(caps: string[]): HardwareDevice['kind'] {
  const kinds = ['light', 'sensor', 'display', 'actuator'].filter((kind) => caps.includes(kind))
  return kinds.length === 1 ? (kinds[0] as HardwareDevice['kind']) : 'mixed'
}

function dateKeyOf(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function remindersVersionOf(terminal: HardwareTerminalSettings): string {
  const items = terminal.reminders
    .filter((item) => item.enabled)
    .map((item) => [
      item.id,
      item.time,
      item.weekdays.join(','),
      item.date,
      item.text,
      item.clip,
      item.voice ? 1 : 0
    ])
  const hash = createHash('sha256').update(JSON.stringify(items)).digest('hex')
  return `r${hash.slice(0, 10)}`
}

function sortedReminders(reminders: TerminalReminder[]): TerminalReminder[] {
  return reminders.slice().sort((a, b) => {
    if (a.time !== b.time) return a.time.localeCompare(b.time)
    return a.id.localeCompare(b.id)
  })
}

export class HomeBridgeServer {
  private server: Server | null = null
  private discovery: UdpSocket | null = null
  private pairSession: PairSession | null = null
  private lastError: string | undefined
  private actualPort = 0
  private readonly failures = new Map<string, FailureState>()
  private readonly requests = new Map<string, number[]>()
  private readonly seenEventIds = new Set<string>()
  /**
   * 「敲门但没接上」的终端：设备每 6 秒喊一次 hello，不记下来界面就只剩一句「按了没反应」。
   * 只留内存、十分钟自然过期，不写库（每 6 秒一次写库没必要）。
   */
  private readonly knocks = new Map<
    string,
    { deviceId: string; ip: string; at: number; reason: 'token' | 'unknown'; notifiedAt: number }
  >()
  private eventQueue: Promise<unknown> = Promise.resolve()
  private readonly now: () => number
  private readonly discoveryPort: number

  constructor(private readonly options: HomeBridgeServerOptions) {
    this.now = options.now ?? Date.now
    this.discoveryPort = options.discoveryPort ?? DISCOVERY_PORT
  }

  private getData(): AppData | null {
    return this.options.getData()
  }

  state(): HardwareBridgeState {
    const hardware = this.getData()?.settings.hardware
    const pair = this.pairSession && this.pairSession.expiresAt > this.now()
      ? { code: this.pairSession.code, expiresAt: new Date(this.pairSession.expiresAt).toISOString() }
      : undefined
    const fresh = this.now() - KNOCK_VISIBLE_MS
    const knocks = [...this.knocks.values()]
      .filter((item) => item.at >= fresh)
      .sort((a, b) => b.at - a.at)
      .slice(0, 3)
      .map((item) => ({
        deviceId: item.deviceId,
        ip: item.ip,
        at: new Date(item.at).toISOString(),
        reason: item.reason
      }))
    return {
      enabled: hardware?.bridgeEnabled ?? false,
      running: Boolean(this.server?.listening),
      port: this.actualPort || hardware?.port || 8787,
      error: this.lastError,
      devices: (hardware?.devices ?? []).map(publicDevice),
      pair,
      ...(knocks.length ? { knocks } : {})
    }
  }

  /**
   * 记一笔「这台终端来敲过门但没接上」。
   * 设备每 6 秒喊一次，界面不能跟着每 6 秒刷一次，所以同一台最多 20 秒推一次状态。
   */
  private noteKnock(key: string, deviceId: string, ip: string, reason: 'token' | 'unknown'): void {
    const at = this.now()
    const previous = this.knocks.get(key)
    this.knocks.set(key, {
      deviceId,
      ip,
      at,
      reason,
      notifiedAt: previous?.notifiedAt ?? 0
    })
    if (previous && at - previous.notifiedAt < KNOCK_NOTIFY_MS) return
    this.knocks.get(key)!.notifiedAt = at
    this.options.log?.('hardware.knock', { device: deviceId, ip, reason })
    this.emitState()
  }

  private clearKnock(deviceId: string, ip?: string): void {
    let changed = false
    for (const [key, item] of this.knocks) {
      if (item.deviceId === deviceId || (ip && item.ip === ip)) {
        this.knocks.delete(key)
        changed = true
      }
    }
    if (changed) this.emitState()
  }

  private emitState(): void {
    this.options.notify('hardware:state', this.state())
  }

  async start(port: number): Promise<HardwareBridgeState> {
    if (this.server?.listening) return this.state()
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('家庭桥端口不正确')
    const server = createServer((req, res) => void this.handle(req, res))
    this.server = server
    try {
      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error): void => reject(error)
        server.once('error', onError)
        server.listen(port, () => {
          server.off('error', onError)
          resolve()
        })
      })
      const address = server.address()
      this.actualPort = typeof address === 'object' && address ? address.port : port
      this.lastError = undefined
      await this.startDiscovery()
    } catch (error) {
      this.server = null
      this.lastError = error instanceof Error ? error.message : '家庭桥启动失败'
    }
    this.emitState()
    return this.state()
  }

  async stop(): Promise<void> {
    this.pairSession = null
    this.stopDiscovery()
    const server = this.server
    this.server = null
    this.actualPort = 0
    if (server) {
      await new Promise<void>((resolve) => {
        if (!server.listening) return resolve()
        server.close(() => resolve())
        server.closeAllConnections()
      })
    }
    this.emitState()
  }

  async setEnabled(enabled: boolean): Promise<HardwareBridgeState> {
    await this.options.store.mutate((data) => {
      data.settings.hardware.bridgeEnabled = enabled
    })
    if (enabled) {
      const port = this.getData()?.settings.hardware.port ?? 8787
      return this.start(port)
    }
    await this.stop()
    return this.state()
  }

  beginPair(): HardwareBridgeState {
    if (!this.server?.listening) {
      this.lastError = '请先开启家庭桥'
      this.emitState()
      return this.state()
    }
    this.pairSession = {
      code: String(randomInt(0, 1_000_000)).padStart(6, '0'),
      expiresAt: this.now() + PAIR_TTL_MS
    }
    this.lastError = undefined
    this.emitState()
    return this.state()
  }

  cancelPair(): HardwareBridgeState {
    this.pairSession = null
    this.emitState()
    return this.state()
  }

  async setDeviceEnabled(id: string, enabled: boolean): Promise<HardwareBridgeState> {
    await this.options.store.mutate((data) => {
      const device = data.settings.hardware.devices.find((item) => item.id === id)
      if (device) device.enabled = enabled
    })
    this.emitState()
    return this.state()
  }

  async deleteDevice(id: string): Promise<HardwareBridgeState> {
    await this.options.store.mutate((data) => {
      data.settings.hardware.devices = data.settings.hardware.devices.filter((item) => item.id !== id)
    })
    this.emitState()
    return this.state()
  }

  devices() {
    return this.state().devices
  }

  /* ---------------- 作业钟：UDP 发现 + 今日快照 ---------------- */

  private async startDiscovery(): Promise<void> {
    if (this.discovery) return
    const socket = createSocket({ type: 'udp4', reuseAddr: true })
    this.discovery = socket
    socket.on('error', (error: Error) => {
      this.lastError = `发现服务不可用：${error.message}`
      this.emitState()
    })
    socket.on('message', (msg: Buffer, rinfo: RemoteInfo) => this.onHello(msg, rinfo))
    await new Promise<void>((resolve) => {
      socket.once('error', () => resolve())
      socket.bind(this.discoveryPort, () => {
        try {
          socket.setBroadcast(true)
        } catch {
          // 少数网络栈不允许开广播，设备仍可通过直连 IP 工作
        }
        resolve()
      })
    })
  }

  private stopDiscovery(): void {
    const socket = this.discovery
    this.discovery = null
    if (!socket) return
    try {
      socket.close()
    } catch {
      // 已经关闭
    }
  }

  private onHello(msg: Buffer, rinfo: RemoteInfo): void {
    if (!isPrivateAddress(rinfo.address)) return
    let body: Record<string, unknown>
    try {
      const parsed: unknown = JSON.parse(msg.toString('utf8'))
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return
      body = parsed as Record<string, unknown>
    } catch {
      return
    }
    if (body.gb !== 'hello') return
    const dev = typeof body.dev === 'string' ? body.dev : ''
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(dev)) return

    // 老固件上报裸码（A669F4），现在的固件上报带前缀的整串（gb-A669F4）。
    // 两种都得认：只认一种，设备在发现这一步就被静默丢掉，现场表现就是「按了按钮一句话没有」。
    const deviceId = normalizeDeviceId(dev, TIMER_DEVICE_PREFIX)
    if (!deviceId || deviceId === TIMER_DEVICE_PREFIX) return
    const devices = this.getData()?.settings.hardware.devices ?? []
    const known = devices.find((item) => item.id === deviceId || item.id === dev)
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    const matched = Boolean(known && token && tokenMatches(token, known.tokenHash))
    // 现场排查用：设备有没有找过来、配对表里有没有它、带的令牌对不对
    this.options.log?.('hardware.hello', {
      dev,
      remote: rinfo.address,
      known: Boolean(known),
      token: token.length > 0,
      tokenLen: token.length,
      matched
    })
    if (known) {
      if (!known.enabled) return
      if (matched) {
        // 已配对：设备重启后只会带着旧令牌喊一声，把端口和孩子名再告诉它一次
        this.clearKnock(known.id, rinfo.address)
        this.replyBridge(rinfo, known, token)
        return
      }
      // 认得出这台设备，但它手里的令牌对不上（换过机、清过 NVS、重装过电脑端都可能）。
      // 端口不是秘密，先让它知道该连哪儿；修令牌得人点头——电脑端开一次配对窗口就换发新令牌。
      // 这件事必须让家长在界面上看见，否则现场只有「按了没反应」。
      const session = this.pairSession
      if (session && session.expiresAt > this.now()) {
        this.options.log?.('hardware.repair', { dev, remote: rinfo.address })
        this.clearKnock(known.id, rinfo.address)
        void this.pairTimerDevice(known.id, rinfo)
        return
      }
      this.noteKnock(`dev:${known.id}`, known.id, rinfo.address, 'token')
      this.replyBridge(rinfo, known, '')
      return
    }

    const session = this.pairSession
    if (!session || session.expiresAt <= this.now()) {
      // 电脑端压根没配过它：也要留一条，别让家长对着一台一直喊的终端猜
      this.noteKnock(`unknown:${rinfo.address}`, deviceId, rinfo.address, 'unknown')
      return
    }
    // 作业钟没法让人输入 6 位码：配对窗口开着就收；设备主动带了码就必须对上
    const code = typeof body.code === 'string' ? body.code : ''
    if (code && code !== session.code) return
    void this.pairTimerDevice(deviceId, rinfo)
  }

  private childForDevice(device: HardwareDevice, prefer = ''): { childId: string; name: string } {
    const data = this.getData()
    const bindings = data?.settings.hardware.rfidBindings ?? {}
    const terminal = normalizeTerminalSettings(data?.settings.hardware.terminal)
    // 孩子档案里关掉「书桌端」的不再出现在桌面上，本机也切不到
    const available = childrenForChannel(data?.children ?? [], 'desk')
    const has = (id: string): boolean => available.some((item) => item.id === id)
    const claimed = prefer && has(prefer) ? prefer : ''
    const bound = bindings[device.id] && has(bindings[device.id]) ? bindings[device.id] : ''
    const fallback = terminal.defaultChildId && has(terminal.defaultChildId)
      ? terminal.defaultChildId
      : ''
    // 注意用 || 不用 ??：claimed 是空字符串时必须继续回退，?? 会把它当成有效值
    const childId = claimed || bound || fallback || available[0]?.id || ''
    const child = available.find((item) => item.id === childId)
    return { childId, name: child?.name ?? '' }
  }

  /** 设备切孩子用：把可选的孩子列出来（只列书桌端勾选的孩子） */
  private childrenList() {
    const data = this.getData()
    return childrenForChannel(data?.children ?? [], 'desk').map((child) => ({
      id: child.id,
      name: child.name
    }))
  }

  /**
   * 把「连哪儿」告诉设备。
   * token 为空时只回端口和孩子名：认得出的设备照样能连回来，又不会拿一个对不上的
   * 令牌去覆盖它手里那个真的。
   */
  private replyBridge(rinfo: RemoteInfo, device: HardwareDevice, token: string): void {
    const socket = this.discovery
    if (!socket) return
    const text = JSON.stringify({
      gb: 'bridge',
      port: this.actualPort,
      ...(token ? { token } : {}),
      child: this.childForDevice(device).name
    })
    socket.send(Buffer.from(text, 'utf8'), rinfo.port, rinfo.address, () => undefined)
  }

  private async pairTimerDevice(deviceId: string, rinfo: RemoteInfo): Promise<void> {
    const token = randomBytes(32).toString('base64url')
    const tokenHash = hashToken(token).toString('hex')
    const at = new Date(this.now()).toISOString()
    const caps = ['display', 'voice', 'reminder', 'button']
    const saved = await this.options.store.mutate((data) => {
      const devices = data.settings.hardware.devices
      const existing = devices.find((item) => item.id === deviceId)
      // 老设备换令牌（repair）时只换令牌和地址，别把它自己改过的名字、能力覆盖掉
      if (existing) {
        existing.tokenHash = tokenHash
        existing.ip = rinfo.address
        existing.lastSeen = at
        existing.enabled = true
        return
      }
      devices.push({
        id: deviceId,
        name: `书桌终端 ${deviceId.slice(TIMER_DEVICE_PREFIX.length)}`,
        kind: deviceKind(caps),
        ip: rinfo.address,
        tokenHash,
        caps,
        lastSeen: at,
        enabled: true
      })
    })
    if (!saved) return
    this.pairSession = null
    this.clearKnock(deviceId, rinfo.address)
    this.emitState()
    const device = this.getData()?.settings.hardware.devices.find((item) => item.id === deviceId)
    if (device) this.replyBridge(rinfo, device, token)
  }

  /**
   * 第一阶段书桌终端 /state：只给展示字段。
   * 不返回 done/total/minutes/streak/reading，避免设备误做成作业钟。
   */
  private async terminalState(device: HardwareDevice, preferChild = '') {
    const nowMs = this.now()
    const now = new Date(nowMs)
    const date = dateKeyOf(now)
    const serverTime = Math.floor(nowMs / 1000)
    const data = this.getData()
    const terminal = normalizeTerminalSettings(data?.settings.hardware.terminal)
    if (!data) {
      return {
        child: '',
        childId: '',
        date,
        serverTime,
        money: { balanceFen: 0 },
        medals: 0,
        quote: { id: '', text: '', source: '' },
        weather: { ok: false },
        remindersVersion: remindersVersionOf(terminal)
      }
    }

    const { childId, name } = this.childForDevice(device, preferChild)
    const balanceFen = (data.ledger ?? []).reduce((sum, entry) => {
      if (entry.childId !== childId) return sum
      return sum + (entry.direction === 'income' ? entry.amount : -entry.amount)
    }, 0)
    const medals = Math.max(0, habitMedalBalance(data, childId))
    const quote = surfaceQuote(childId || 'guest', date, 'device')
    const city = (terminal.city || data.settings.assistant?.schoolReminder?.city || '').trim()
    let weather: Record<string, unknown> = { ok: false }
    if (terminal.weatherEnabled && city) {
      const result = await fetchWeather(city)
      weather = result.ok
        ? {
            ok: true,
            city: result.city,
            tempC: result.tempC,
            text: result.text,
            at: result.at
          }
        : { ok: false, city, error: result.error }
    }

    return {
      child: name,
      childId,
      date,
      serverTime,
      money: { balanceFen },
      medals,
      quote: {
        id: quote.id,
        text: quote.text,
        source: [quote.author, quote.source].filter(Boolean).join(' · ')
      },
      weather,
      remindersVersion: remindersVersionOf(terminal)
    }
  }

  private remindersPayload() {
    const terminal = normalizeTerminalSettings(this.getData()?.settings.hardware.terminal)
    return {
      version: remindersVersionOf(terminal),
      items: sortedReminders(terminal.reminders)
        .filter((item) => item.enabled)
        .map((item) => ({
          id: item.id,
          time: item.time,
          weekdays: item.weekdays,
          ...(item.date ? { date: item.date } : {}),
          text: item.text,
          clip: item.clip,
          voice: item.voice,
          enabled: true
        }))
    }
  }

  private async terminalVoice(req: IncomingMessage, res: ServerResponse, device: HardwareDevice): Promise<void> {
    const terminal = normalizeTerminalSettings(this.getData()?.settings.hardware.terminal)
    const input = await readJson(req, VOICE_TEXT_LIMIT)
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new HttpError(400, '语音请求格式不正确')
    }
    const text = typeof (input as { text?: unknown }).text === 'string'
      ? (input as { text: string }).text.trim().slice(0, TERMINAL_LIMITS.voiceText)
      : ''
    if (!text) throw new HttpError(400, '语音文案为空')

    // 只走小爱/关闭：设备不响，交给电脑侧降级；auto/device 都由设备播
    if (!terminal.voice.enabled || terminal.voice.route === 'mi' || terminal.voice.route === 'off') {
      if (terminal.voice.route === 'mi' && this.options.onTerminalVoiceFallback) {
        void Promise.resolve()
          .then(() => this.options.onTerminalVoiceFallback?.(text))
          .catch(() => undefined)
      }
      res.writeHead(204, { 'Cache-Control': 'no-store' })
      res.end()
      return
    }

    let wav: Buffer
    try {
      // 设备只认 24kHz/16bit/mono：采样率由 TTS 路由保证，不靠各 provider 自觉
      wav = this.options.speakVoice
        ? await this.options.speakVoice(text, 24_000)
        : await synthesizeWav(text)
    } catch (error) {
      throw new HttpError(503, error instanceof Error ? error.message : '电脑语音合成失败')
    }
    res.writeHead(200, {
      'Content-Type': 'audio/wav',
      'Content-Length': wav.length,
      'Cache-Control': 'no-store',
      'X-Voice-Id': `${device.id}-${createHash('sha1').update(text).digest('hex').slice(0, 10)}`
    })
    res.end(wav)
  }

  /** 给作业钟的今日快照：今天做没做、做了多久、连续几天（Phase 2 保留） */
  private timerState(device: HardwareDevice, preferChild = '') {
    const nowMs = this.now()
    const now = new Date(nowMs)
    const keyOf = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    const date = keyOf(now)
    const serverTime = Math.floor(nowMs / 1000)
    const data = this.getData()
    if (!data) return { child: '', date, serverTime, done: 0, total: 0, minutes: 0, streak: 0 }

    const { childId, name } = this.childForDevice(device, preferChild)
    const mine = data.checkins.filter((item) => item.childId === childId && !item.repair)
    const today = mine.filter((item) => item.date === date)
    // 屏上「今日 N 分钟」是写作业时长：阅读等活动的 minutes 不能串进来
    const minutes = today.reduce(
      (sum, item) =>
        sum +
        (NON_TIMER_ACTIVITIES.has(item.activityId) || typeof item.minutes !== 'number'
          ? 0
          : item.minutes),
      0
    )
    const dates = new Set(mine.map((item) => item.date))
    let streak = 0
    const cursor = new Date(now)
    if (!dates.has(date)) cursor.setDate(cursor.getDate() - 1)
    while (dates.has(keyOf(cursor))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }
    return {
      child: name,
      childId,
      date,
      serverTime,
      done: today.length,
      total: data.activities.filter((item) => !item.archived).length,
      minutes,
      streak
    }
  }

  private checkSource(req: IncomingMessage): string {
    const address = addressOf(req)
    if (!isPrivateAddress(address)) throw new HttpError(403, '只允许私网设备访问')
    const now = this.now()
    const failure = this.failures.get(address)
    if (failure && failure.lockedUntil > now) throw new HttpError(423, '失败次数过多，请稍后重试')
    if (failure && failure.lockedUntil > 0 && failure.lockedUntil <= now) this.failures.delete(address)
    const recent = (this.requests.get(address) ?? []).filter((time) => now - time < 60_000)
    if (recent.length >= RATE_LIMIT) throw new HttpError(429, '请求过于频繁')
    recent.push(now)
    this.requests.set(address, recent)
    return address
  }

  private fail(address: string): never {
    const current = this.failures.get(address) ?? { count: 0, lockedUntil: 0 }
    current.count += 1
    if (current.count >= MAX_FAILURES) current.lockedUntil = this.now() + LOCK_MS
    this.failures.set(address, current)
    if (current.lockedUntil > this.now()) throw new HttpError(423, '失败次数过多，设备已临时锁定')
    throw new HttpError(401, '设备认证失败')
  }

  private authenticate(req: IncomingMessage, address: string): HardwareDevice {
    const header = req.headers['x-device-token']
    const token = typeof header === 'string' ? header.trim() : ''
    if (!token || token.length > 256) this.fail(address)
    const device = this.getData()?.settings.hardware.devices.find((item) => tokenMatches(token, item.tokenHash))
    if (!device) this.fail(address)
    if (!device.enabled) throw new HttpError(403, '设备已禁用')
    this.failures.delete(address)
    return device
  }

  private async pair(req: IncomingMessage, address: string): Promise<{ token: string }> {
    const input = exactPair(await readJson(req))
    const session = this.pairSession
    if (!session || session.expiresAt <= this.now()) {
      this.pairSession = null
      throw new HttpError(410, '配对码已过期，请重新生成')
    }
    if (input.code !== session.code) this.fail(address)
    const token = randomBytes(32).toString('base64url')
    const tokenHash = hashToken(token).toString('hex')
    const at = new Date(this.now()).toISOString()
    const saved = await this.options.store.mutate((data) => {
      const devices = data.settings.hardware.devices
      const existing = devices.find((item) => item.id === input.deviceId)
      const next: HardwareDevice = {
        id: input.deviceId,
        name: input.name,
        kind: deviceKind(input.caps),
        ip: address,
        tokenHash,
        caps: input.caps,
        lastSeen: at,
        enabled: true
      }
      if (existing) Object.assign(existing, next)
      else devices.push(next)
    })
    if (!saved) throw new HttpError(503, '应用数据尚未就绪')
    this.pairSession = null
    this.failures.delete(address)
    this.emitState()
    return { token }
  }

  private async ping(device: HardwareDevice): Promise<void> {
    const at = new Date(this.now()).toISOString()
    await this.options.store.mutate((data) => {
      const current = data.settings.hardware.devices.find((item) => item.id === device.id)
      if (!current || !current.enabled) throw new HttpError(403, '设备已禁用或删除')
      current.lastSeen = at
    })
    this.emitState()
  }

  private async acceptEvent(req: IncomingMessage, device: HardwareDevice): Promise<HardwareEvent> {
    let parsed: Omit<HardwareEvent, 'deviceId'>
    try {
      parsed = parseHardwareEvent(await readJson(req), this.now())
    } catch (error) {
      if (error instanceof HttpError) throw error
      throw new HttpError(400, error instanceof Error ? error.message : '事件格式不正确')
    }
    const task = this.eventQueue.then(async () => {
      const currentDevice = this.getData()?.settings.hardware.devices.find((item) => item.id === device.id)
      if (!currentDevice?.enabled) throw new HttpError(403, '设备已禁用或删除')
      if (this.seenEventIds.has(parsed.id) ||
          this.getData()?.hardwareEvents?.some((event) => event.id === parsed.id)) {
        throw new HttpError(409, '重复事件已拒绝')
      }
      const event: HardwareEvent = { ...parsed, deviceId: device.id }
      const at = new Date(this.now()).toISOString()
      const saved = await this.options.store.mutate((data) => {
        const current = data.settings.hardware.devices.find((item) => item.id === device.id)
        if (!current?.enabled) throw new HttpError(403, '设备已禁用或删除')
        data.hardwareEvents = [...(data.hardwareEvents ?? []), event].slice(-200)
        current.lastSeen = at
      })
      if (!saved) throw new HttpError(503, '应用数据尚未就绪')
      this.seenEventIds.add(event.id)
      this.options.notify('hardware:event', event)
      if (this.options.onEvent) {
        void Promise.resolve().then(() => this.options.onEvent?.(event)).catch(() => undefined)
      }
      this.emitState()
      return event
    })
    this.eventQueue = task.catch(() => undefined)
    return task
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    let address = ''
    const started = this.now()
    res.on('finish', () => {
      // 现场排查用：终端有没有打过来、打到哪个接口、是不是 401
      this.options.log?.('hardware.http', {
        method: req.method,
        path: (req.url ?? '/').split('?')[0],
        remote: (req.socket.remoteAddress ?? '').replace(/^::ffff:/, ''),
        status: res.statusCode,
        ms: this.now() - started
      })
    })
    try {
      address = this.checkSource(req)
      const path = (req.url ?? '/').split('?')[0]
      if (req.method === 'POST' && path === '/pair') {
        const result = await this.pair(req, address)
        json(res, 200, { ok: true, token: result.token, serverTime: new Date(this.now()).toISOString() })
        return
      }
      const device = this.authenticate(req, address)
      if (req.method === 'GET' && path === '/ping') {
        await this.ping(device)
        json(res, 200, { ok: true, serverTime: new Date(this.now()).toISOString() })
        return
      }
      if (req.method === 'GET' && path === '/state') {
        const query = new URLSearchParams((req.url ?? '').split('?')[1] ?? '')
        const prefer = (query.get('child') ?? '').slice(0, 80)
        json(res, 200, await this.terminalState(device, prefer))
        return
      }
      if (req.method === 'GET' && path === '/reminders') {
        json(res, 200, this.remindersPayload())
        return
      }
      if (req.method === 'POST' && path === '/voice') {
        await this.terminalVoice(req, res, device)
        return
      }
      if (req.method === 'GET' && path === '/children') {
        json(res, 200, { children: this.childrenList(), serverTime: Math.floor(this.now() / 1000) })
        return
      }
      if (req.method === 'GET' && path === '/content/list') {
        const query = new URLSearchParams((req.url ?? '').split('?')[1] ?? '')
        const prefer = (query.get('child') ?? '').slice(0, 80)
        const { childId } = this.childForDevice(device, prefer)
        const items = readingsForChild(childId)
        json(res, 200, {
          ok: true,
          n: items.length,
          items: items.map((item) => ({
            id: item.id,
            title: plainText(item.title),
            pages: paginateReading(item.body).length
          }))
        })
        return
      }
      if (req.method === 'GET' && path === '/content/item') {
        const query = new URLSearchParams((req.url ?? '').split('?')[1] ?? '')
        const id = (query.get('id') ?? '').slice(0, 80)
        const prefer = (query.get('child') ?? '').slice(0, 80)
        const { childId } = this.childForDevice(device, prefer)
        const item = readingsForChild(childId).find((entry) => entry.id === id)
        if (!item) throw new HttpError(404, '没有这篇文章')
        const pages = paginateReading(item.body)
        const pageNo = Math.min(Math.max(Number(query.get('p') ?? '1') || 1, 1), pages.length)
        json(res, 200, {
          ok: true,
          title: plainText(item.title),
          total: pages.length,
          page: pageNo,
          chars: item.body.length,
          text: plainText(pages[pageNo - 1] ?? '')
        })
        return
      }
      if (req.method === 'POST' && path === '/event') {
        const event = await this.acceptEvent(req, device)
        json(res, 200, { ok: true, id: event.id })
        return
      }
      throw new HttpError(404, '接口不存在')
    } catch (error) {
      const status = error instanceof HttpError ? error.status : 500
      const message = error instanceof HttpError ? error.message : '家庭桥处理失败'
      if (status >= 500) this.lastError = message
      json(res, status, { ok: false, error: message })
    }
  }
}
