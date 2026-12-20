import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WebSocket from 'ws'
import { createSocket, type Socket as UdpSocket } from 'node:dgram'
import type { AppData } from '../shared/types'
import { normalizeTerminalSettings } from '../shared/hardware'
import { DEFAULT_SETTINGS } from '../renderer/src/lib/seed'
import { tokenMatches } from './hardwareToken'
import { buildWav } from './voicebridge/audio.js'
import { AUDIO_RATE, type ServerMessage } from './voicebridge/protocol.js'
import { createVoiceBrain } from './voicebridge/brain.js'
import { VoiceBridge } from './voicebridge/index.js'
import { HomeBridgeServer } from './homebridge/server.js'
import { MainDataStore } from './homebridge/store.js'

/**
 * 「虚拟终端」整链演练：不用真机，把现场那条链路原样跑一遍。
 *
 *   UDP 8788 喊 hello  →  电脑端回 bridge(port/token)  →  WS 连语音端口
 *   →  hello/ready  →  listen start/stop + PCM  →  stt/reply/tts  →  播放完
 *
 * 为什么要有这一层：今天（12-17）那场「问很多问题都没回应」，每一环单独测都是绿的，
 * 坏就坏在两环之间的约定上——终端上报的是 gb-A669F4，发现服务又加了一次前缀，
 * 于是设备在「hello」这一步被静默丢掉，语音桥从头到尾没被连过。
 * 单模块测试发现不了这种断点，只有把整条链按固件的行为跑一遍才看得见。
 */

const HTTP_PORT = 18890
const DISCOVERY_PORT = 18898
const VOICE_PORT = 18891
// 本地时间锚点：各时区下本地时刻都固定为 19:30，避免期望文案随进程时区漂移
const NOW = new Date(2026, 11, 17, 19, 30).getTime()
const CHILD_ID = 'child_1'
const OTHER_ID = 'child_2'

const permissiveMode = {
  check: () => ({ action: 'ok', reply: '' }),
  filterReply: (text: string) => text
} as never

/** 声纹向量必须是 192 维：短了长了一样会被规范化当垃圾清掉 */
function voiceVector(seed: number): number[] {
  return Array.from({ length: 192 }, (_, index) => Math.sin(seed * 7 + index * 0.37) / 2 + 0.5)
}

function makeData(): AppData {
  return {
    schemaVersion: 29,
    children: [
      { id: CHILD_ID, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: OTHER_ID, name: '东东', avatar: '🦖', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ],
    activities: [
      { id: 'act_read', name: '阅读', emoji: '📖', category: 'reading', type: 'behavior', weeklyGoal: 5 }
    ],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [
      { id: 'a1', childId: CHILD_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:00:00.000Z', medals: 7 },
      { id: 'a2', childId: OTHER_ID, ruleId: 'r1', date: '2026-12-16', at: '2026-12-16T10:05:00.000Z', medals: 3 }
    ],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: [],
    hardwareEvents: [],
    hardwareAiUsage: { date: '', count: 0 },
    hardwareAiAudit: [],
    settings: {
      ...DEFAULT_SETTINGS,
      hardware: {
        bridgeEnabled: true,
        port: HTTP_PORT,
        devices: [],
        allowAnnounce: false,
        allowCamera: false,
        allowCast: false,
        cameraRetentionDays: 30,
        rfidBindings: {},
        terminal: normalizeTerminalSettings(undefined),
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: CHILD_ID
  } as unknown as AppData
}

/** 造一段 16k 单声道 PCM；amplitude=0 是全静音 */
function pcm(ms: number, amplitude = 1200): Buffer {
  const samples = Math.round((AUDIO_RATE * ms) / 1000)
  const buffer = Buffer.alloc(samples * 2)
  for (let i = 0; i < samples; i++) {
    buffer.writeInt16LE(Math.round(amplitude * Math.sin((2 * Math.PI * 220 * i) / AUDIO_RATE)), i * 2)
  }
  return buffer
}

const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function waitFor(predicate: () => boolean, label: string, timeoutMs = 4000): Promise<void> {
  const started = Date.now()
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error(`等待超时：${label}`)
    await wait(10)
  }
}

interface BridgeReply {
  gb?: string
  port?: number
  token?: string
  child?: string
}

/**
 * 虚拟终端：按固件的行为说话，不碰任何硬件。
 * dev 故意做成可配置——老固件传 A669F4，新固件传 gb-A669F4。
 */
class VirtualTerminal {
  private udp: UdpSocket | null = null
  lastReply: BridgeReply | null = null

  constructor(readonly dev: string) {}

  private async socket(): Promise<UdpSocket> {
    if (this.udp) return this.udp
    const udp = createSocket('udp4')
    await new Promise<void>((resolve) => udp.bind(0, '127.0.0.1', () => resolve()))
    this.udp = udp
    return udp
  }

  /** 像固件开机那样喊一声 hello，返回电脑端的回执（没回执就是 null） */
  async hello(payload: Record<string, unknown> = {}, timeoutMs = 1500): Promise<BridgeReply | null> {
    const udp = await this.socket()
    const replies: Buffer[] = []
    const onMessage = (msg: Buffer): void => {
      replies.push(msg)
    }
    udp.on('message', onMessage)
    try {
      udp.send(JSON.stringify({ gb: 'hello', dev: this.dev, ...payload }), DISCOVERY_PORT, '127.0.0.1')
      const started = Date.now()
      while (replies.length === 0 && Date.now() - started < timeoutMs) await wait(10)
      const text = replies[0]?.toString('utf8')
      this.lastReply = text ? (JSON.parse(text) as BridgeReply) : null
      return this.lastReply
    } finally {
      udp.off('message', onMessage)
    }
  }

  /** 开一条语音连接（固件每次按键基本都是一条连接） */
  async dial(token: string): Promise<TerminalLine> {
    const line = await TerminalLine.open(this.dev, token)
    return line
  }

  close(): void {
    try {
      this.udp?.close()
    } catch {
      // 已经关了
    }
    this.udp = null
  }
}

interface TurnResult {
  stt?: string
  reply?: string
  error?: string
  audioBytes: number
}

class TerminalLine {
  private readonly texts: ServerMessage[] = []
  private readonly errors: string[] = []
  private audioBytes = 0
  private closed = false

  private constructor(private readonly ws: WebSocket) {
    ws.on('message', (data, isBinary) => {
      if (isBinary) {
        this.audioBytes += (data as Buffer).length
        return
      }
      const message = JSON.parse(data.toString()) as ServerMessage
      this.texts.push(message)
      if (message.type === 'error') this.errors.push(message.code)
    })
    ws.on('close', () => {
      this.closed = true
    })
  }

  static async open(dev: string, token: string): Promise<TerminalLine> {
    const ws = new WebSocket(`ws://127.0.0.1:${VOICE_PORT}?token=${encodeURIComponent(token)}`)
    const line = new TerminalLine(ws)
    await new Promise<void>((resolve, reject) => {
      ws.once('open', () => resolve())
      ws.once('error', (error) => reject(error))
    })
    ws.send(JSON.stringify({ type: 'hello', version: 1, deviceId: dev, fw: '2.5.0' }))
    return line
  }

  get messages(): ServerMessage[] {
    return this.texts
  }

  get codes(): string[] {
    return this.errors
  }

  /** 等握手回执：拿到 ready 或 error 都算有结果；被直接断开也算一种结果 */
  async handshake(): Promise<'ready' | 'error' | 'closed'> {
    const started = Date.now()
    while (Date.now() - started < 3000) {
      if (this.texts.some((item) => item.type === 'ready')) return 'ready'
      if (this.texts.some((item) => item.type === 'error')) return 'error'
      if (this.closed) return 'closed'
      await wait(10)
    }
    return this.closed ? 'closed' : 'ready'
  }

  /**
   * 按一次键说一句话：listen start → 若干 PCM 帧 → listen stop，
   * 等到 tts stop（或错误）为止，把这一轮的 stt/reply 交回来。
   */
  async say(ms = 600, amplitude = 1200): Promise<TurnResult> {
    const from = this.texts.length
    const audioBefore = this.audioBytes
    this.ws.send(JSON.stringify({ type: 'listen', state: 'start' }))
    const frameMs = 200
    for (let sent = 0; sent < ms; sent += frameMs) {
      this.ws.send(pcm(Math.min(frameMs, ms - sent), amplitude), { binary: true })
      await wait(5)
    }
    this.ws.send(JSON.stringify({ type: 'listen', state: 'stop' }))

    const started = Date.now()
    while (Date.now() - started < 6000) {
      const current = this.texts.slice(from)
      const done = current.some((item) => item.type === 'tts' && item.state === 'stop')
      const failed = current.some((item) => item.type === 'error')
      if (done || failed) break
      await wait(10)
    }
    const current = this.texts.slice(from)
    const stt = current.find((item) => item.type === 'stt') as { text?: string } | undefined
    const reply = current.find((item) => item.type === 'reply') as { text?: string } | undefined
    const error = current.find((item) => item.type === 'error') as { code?: string } | undefined
    return {
      stt: stt?.text,
      reply: reply?.text,
      error: error?.code,
      audioBytes: this.audioBytes - audioBefore
    }
  }

  /** 直接发一段音频，不发 listen 报文（用来测「没按键就来音频」） */
  raw(data: Buffer): void {
    this.ws.send(data, { binary: true })
  }

  /** 保活：固件每 30 秒 ping 一次，电脑端必须回 pong，否则会以为自己掉线 */  async ping(ts = 1): Promise<number | undefined> {
    this.ws.send(JSON.stringify({ type: 'ping', ts }))
    const started = Date.now()
    while (Date.now() - started < 2000) {
      const pong = this.texts.find((item) => item.type === 'pong')
      if (pong) return pong.ts
      await wait(10)
    }
    return undefined
  }

  /** 直接发一段文本（用来测乱报文），连接不关 */
  rawText(text: string): void {
    this.ws.send(text)
  }

  close(): Promise<void> {
    return new Promise<void>((resolve) => {
      if (this.ws.readyState === 3) return resolve()
      this.ws.once('close', () => resolve())
      this.ws.close()
    })
  }
}

/* ────────────────────────── 装配一套「电脑端」 ────────────────────────── */

let data: AppData
let store: MainDataStore
let bridge: HomeBridgeServer
let voice: VoiceBridge
let brain: ReturnType<typeof createVoiceBrain>
let terminal: VirtualTerminal
let transcripts: string[]
let identifyResult: { status: 'match' | 'unsure' | 'none'; childId: string | null; score: number } | null
/** 模型被调用的次数：本地能答的句子，这个数必须是 0 */
let modelCalls = 0
/** 声纹被问了几次：证明整链上确实把音频交给了认人环节 */
let identifyCalls = 0
const lines: TerminalLine[] = []
const events: Array<{ event: string; data?: Record<string, unknown> }> = []

function startBridge(): Promise<void> {
  bridge = new HomeBridgeServer({
    store,
    getData: () => data,
    notify: () => undefined,
    speakVoice: async () => Buffer.alloc(0),
    discoveryPort: DISCOVERY_PORT,
    now: () => new Date(NOW).getTime(),
    log: (event, payload) => events.push({ event, data: payload })
  })
  return bridge.start(HTTP_PORT).then(() => undefined)
}

function startVoice(): Promise<void> {
  voice = new VoiceBridge({
    port: VOICE_PORT,
    host: '127.0.0.1',
    cloud: {
      status: async () => ({
        enabled: true,
        configured: true,
        source: 'env',
        asrEngine: '16k_zh',
        ttsVoiceType: 502007,
        ttsSampleRate: AUDIO_RATE
      }),
      transcribe: async () => transcripts.shift() ?? '',
      synthesize: async (text: string) => buildWav(pcm(Math.min(400, Math.max(160, text.length * 6))), AUDIO_RATE),
      openTranscriptStream: () => null,
      uploadVoiceTurn: async () => true,
      listVoiceTurns: async () => [],
      clearVoiceTurns: async () => 0,
      evaluatePoem: async () => ({
        score: 0, pass: false, passScore: 60, missCount: 0, unclearCount: 0, weakCount: 0, reason: ''
      })
    },
    reply: (deviceId, text, speaker) => brain.reply(deviceId, text, speaker ?? null),
    // 和真机同一行装配：刚问过「你是东东吗」，下一句只有一个「是」也得收
    expectShortAnswer: (deviceId) => brain.hasPendingConfirm(deviceId),
    identify: async () => {
      identifyCalls += 1
      return identifyResult
    },
    // 和真机一样：设备表里认得出、且令牌对得上才放行（同一份 tokenMatches）
    authorize: (hello, _remote, token) => {
      const devices = data.settings.hardware.devices
      const wanted = hello.deviceId.startsWith('gb-') ? hello.deviceId : `gb-${hello.deviceId}`
      const device = devices.find((item) => item.id === wanted)
      if (!device || !device.enabled) return false
      return tokenMatches(token, device.tokenHash)
    },
    log: (event, payload) => events.push({ event, data: payload })
  })
  return voice.start().then(() => undefined)
}

/** 每台电脑端重新造一颗大脑：待确认、待背这些状态不能跨用例串 */
function createBrain(): ReturnType<typeof createVoiceBrain> {
  return createVoiceBrain({
    getData: () => data,
    chat: ((...args: unknown[]) => {
      modelCalls += 1
      return Promise.resolve({ ok: true, text: '{"say":"我在"}' })
    }) as never,
    now: () => new Date(NOW),
    childMode: permissiveMode,
    log: (event, data) => events.push({ event, data: data as Record<string, unknown> | undefined })
  })
}

beforeEach(async () => {
  data = makeData()
  // 声纹档案必须带 vector：少了它会在下一次规范化（比如 hello 写 lastSeen）时被当垃圾清掉，
  // 于是「只录了一个人」假象上身，追问逻辑直接跳过——这个坑就在这儿踩过一次。
  data.settings.hardware.terminal.voiceprint = {
    enabled: true,
    threshold: 0.65,
    profiles: {
      [CHILD_ID]: {
        childId: CHILD_ID,
        vector: voiceVector(1),
        samples: 3,
        updatedAt: '2026-12-10T00:00:00.000Z'
      },
      [OTHER_ID]: {
        childId: OTHER_ID,
        vector: voiceVector(2),
        samples: 3,
        updatedAt: '2026-12-10T00:00:00.000Z'
      }
    }
  } as never
  store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async () => true,
    applyData: (next) => {
      data = next
    }
  })
  transcripts = []
  identifyResult = null
  modelCalls = 0
  identifyCalls = 0
  events.length = 0
  brain = createBrain()
  await startBridge()
  await startVoice()
  terminal = new VirtualTerminal('gb-A669F4')
})

afterEach(async () => {
  while (lines.length) await lines.pop()?.close()
  terminal?.close()
  await voice?.stop()
  await bridge?.stop()
})

async function handshakeLine(token: string, dev = 'gb-A669F4'): Promise<TerminalLine> {
  const line = await terminal.dial(token)
  lines.push(line)
  return line
}

/** 走一遍真实配对：电脑端开窗口，终端带着配对码喊 hello */
async function pair(dev = 'A669F4'): Promise<string> {
  const traveler = new VirtualTerminal(dev)
  try {
    const code = bridge.beginPair().pair?.code
    const reply = await traveler.hello({ code })
    expect(reply?.gb).toBe('bridge')
    expect(typeof reply?.token).toBe('string')
    return reply?.token as string
  } finally {
    traveler.close()
  }
}

describe('虚拟终端整链（不依赖硬件）', () => {
  it('新固件（gb-A669F4）配对后能一路连到语音，问时间直接本地答', async () => {
    const token = await pair()

    const boot = await terminal.hello({ token })
    expect(boot).toMatchObject({ gb: 'bridge', token })
    expect(boot?.port).toBe(HTTP_PORT)

    transcripts.push('现在是几点？')
    const line = await handshakeLine(token)
    expect(await line.handshake()).toBe('ready')
    const turn = await line.say()
    expect(turn.stt).toBe('现在是几点？')
    expect(turn.reply).toContain('晚上 7 点 30 分')
    expect(turn.audioBytes).toBeGreaterThan(0)
    expect(modelCalls).toBe(0)
  })

  it('老固件（裸码 A669F4）照样喊得通：不该因为少个前缀就当陌生人', async () => {
    const token = await pair('A669F4')
    const oldTimer = new VirtualTerminal('A669F4')
    try {
      const boot = await oldTimer.hello({ token })
      expect(boot?.gb).toBe('bridge')
      expect(boot?.port).toBe(HTTP_PORT)
    } finally {
      oldTimer.close()
    }
  })

  it('令牌对不上：只回端口不回令牌，语音也明确拒连（不静默）', async () => {
    await pair()
    const boot = await terminal.hello({ token: 'stale-token' })
    expect(boot?.gb).toBe('bridge')
    expect(boot?.port).toBe(HTTP_PORT)
    expect(boot?.token).toBeUndefined()

    const line = await handshakeLine('stale-token')
    expect(await line.handshake()).toBe('error')
    expect(line.codes).toContain('Unauthorized')
  })

  it('配对窗口开着时换发新令牌：旧令牌立刻失效，新令牌能答一轮', async () => {
    const old = await pair()
    bridge.beginPair()
    const boot = await terminal.hello({ token: 'old-and-wrong' })
    const fresh = boot?.token as string
    expect(typeof fresh).toBe('string')
    expect(fresh).not.toBe('old-and-wrong')

    const dead = await handshakeLine(old)
    expect(await dead.handshake()).toBe('error')
    await dead.close()

    transcripts.push('你能做些什么？')
    const line = await handshakeLine(fresh)
    expect(await line.handshake()).toBe('ready')
    const turn = await line.say()
    expect(turn.reply).toContain('打卡')
  })

  it('「我还有多少勋章」在整链里直接答 7 枚，不反问「你是小满吗」', async () => {
    const token = await pair()
    // 声纹拿不准、候选就是默认孩子：真机 12-17 就是这个场景被反问了一道
    identifyResult = { status: 'unsure', childId: CHILD_ID, score: 0.58 }
    transcripts.push('我还有多少勋章')
    const line = await handshakeLine(token)
    const turn = await line.say()
    expect(turn.reply).toContain('7 枚')
    expect(turn.reply).not.toContain('你是')
  })

  it('候选不是默认孩子：先问一句，孩子短促答「是」也收得住，答完直接给数', async () => {
    const token = await pair()
    identifyResult = { status: 'unsure', childId: OTHER_ID, score: 0.63 }
    transcripts.push('我还有多少勋章')
    const line = await handshakeLine(token)
    const asked = await line.say()
    expect(asked.reply).toContain('你是东东吗')
    expect(asked.reply).toContain('按钮')

    // 松开手补的那声「是」只有 250ms，正常一轮会被 TooShort 丢掉
    identifyResult = null
    transcripts.push('是')
    const yes = await line.say(250)
    expect(yes.error).toBeUndefined()
    expect(yes.reply).toContain('3 枚')
  })

  it('同一条连接连问两句都答，第二句不被上一轮卡住', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    transcripts.push('现在是几点？')
    const first = await line.say()
    expect(first.reply).toContain('晚上 7 点 30 分')

    transcripts.push('你能念一首古诗吗？')
    const second = await line.say()
    expect(second.reply).toContain('《')
    expect(second.error).toBeUndefined()
  })

  it('误触（150ms）只回一条提示，连接不断，紧接着说完整一句照样答', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    transcripts.push('现在是几点')
    const tooShort = await line.say(150)
    expect(tooShort.error).toBeTruthy()

    transcripts.push('现在是几点')
    const normal = await line.say()
    expect(normal.reply).toContain('晚上 7 点 30 分')
  })

  it('终端掉线再连回来照样能用（12:34 那种断线）', async () => {
    const token = await pair()
    const first = await handshakeLine(token)
    transcripts.push('现在是几点')
    expect((await first.say()).reply).toContain('晚上 7 点 30 分')
    await first.close()

    transcripts.push('你能做些什么？')
    const second = await handshakeLine(token)
    expect(await second.handshake()).toBe('ready')
    expect((await second.say()).reply).toContain('打卡')
  })

  it('电脑端重启（重装/更新）后，终端带旧令牌喊一声就能拿回端口并继续用', async () => {
    const token = await pair()
    expect((await terminal.hello({ token }))?.token).toBe(token)

    // 模拟装新版本：两个服务都停掉再起
    await voice.stop()
    await bridge.stop()
    await startBridge()
    await startVoice()

    const reboot = await terminal.hello({ token })
    expect(reboot).toMatchObject({ gb: 'bridge', port: HTTP_PORT, token })

    transcripts.push('现在是几点？')
    const line = await handshakeLine(token)
    expect(await line.handshake()).toBe('ready')
    expect((await line.say()).reply).toContain('晚上 7 点 30 分')
  })

  it('设备被禁用：hello 不应答，语音连接被拒', async () => {
    const token = await pair()
    data.settings.hardware.devices[0]!.enabled = false
    const boot = await terminal.hello({ token })
    expect(boot).toBeNull()

    const line = await handshakeLine(token)
    expect(await line.handshake()).toBe('error')
    expect(line.codes).toContain('Unauthorized')
  })

  it('点名问别人「东东有多少勋章」：就算声纹拿不准也直接按他查，不该反问', async () => {
    const token = await pair()
    identifyResult = { status: 'unsure', childId: CHILD_ID, score: 0.6 }
    transcripts.push('东东有多少勋章')
    const line = await handshakeLine(token)
    const turn = await line.say()
    expect(turn.reply).toContain('3 枚')
    expect(turn.reply).not.toContain('你是')
  })

  it('被问完「你是东东吗」改问时间：当场答时间，不被上一句钉住', async () => {
    const token = await pair()
    identifyResult = { status: 'unsure', childId: OTHER_ID, score: 0.63 }
    transcripts.push('我还有多少勋章', '那现在几点了')
    const line = await handshakeLine(token)
    expect((await line.say()).reply).toContain('你是东东吗')

    const asked = await line.say()
    expect(asked.reply).toContain('晚上 7 点 30 分')
    expect(asked.reply).not.toContain('你是东东吗')
  })

  it('静音一段（孩子按了没说话）：只提示没听清，连接不断，接着说话照样答', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    transcripts.push('现在是几点')
    const silence = await line.say(600, 0)
    expect(silence.error).toBeTruthy()

    const normal = await line.say()
    expect(normal.reply).toContain('晚上 7 点 30 分')
  })

  it('乱报文只回一条错误，不踢连接，接着说话照样答', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    expect(await line.handshake()).toBe('ready')

    line.rawText('{ 这不是报文')
    await waitFor(() => line.codes.includes('BadJson'), 'BadJson 错误')

    transcripts.push('现在是几点')
    expect((await line.say()).reply).toContain('晚上 7 点 30 分')
  })

  it('音频帧超长（固件写错缓冲）：回 BadAudio，连接还在，下一轮仍能答', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    expect(await line.handshake()).toBe('ready')

    line.raw(pcm(600)) // 19200 字节，超过单帧 6400 字节上限
    await waitFor(() => line.codes.includes('BadAudio'), 'BadAudio 错误')

    transcripts.push('现在是几点')
    expect((await line.say()).reply).toContain('晚上 7 点 30 分')
  })

  it('保活：ping 有 pong 回来', async () => {
    const token = await pair()
    const line = await handshakeLine(token)
    expect(await line.ping(12345)).toBe(12345)
  })

  it('家长把默认孩子换成东东：再问「多少勋章」就按东东答 3 枚', async () => {
    const token = await pair()
    ;(data.settings.hardware.terminal as { defaultChildId?: string }).defaultChildId = OTHER_ID
    transcripts.push('我还有多少勋章')
    const line = await handshakeLine(token)
    expect((await line.say()).reply).toContain('3 枚')
  })

  it('两台终端各说各的：A 还在等「你是东东吗」，B 问同一句必须正常答', async () => {
    const tokenA = await pair('A669F4')
    const tokenB = await pair('B11111')

    identifyResult = { status: 'unsure', childId: OTHER_ID, score: 0.63 }
    transcripts.push('我还有多少勋章')
    const lineA = await handshakeLine(tokenA, 'gb-A669F4')
    expect((await lineA.say()).reply).toContain('你是东东吗')

    // B 那台没被追问过，同一个问题就该直接给数
    identifyResult = null
    transcripts.push('我还有多少勋章')
    const terminalB = new VirtualTerminal('gb-B11111')
    const lineB = await terminalB.dial(tokenB)
    lines.push(lineB)
    try {
      expect(await lineB.handshake()).toBe('ready')
      expect((await lineB.say()).reply).toContain('7 枚')
    } finally {
      terminalB.close()
    }
  })
})
