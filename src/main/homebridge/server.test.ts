import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../shared/types'
import type { HardwareEvent } from '../../shared/hardware'
import { HomeBridgeServer, isPrivateAddress } from './server'
import { MainDataStore } from './store'
import { buildWav, readWavInfo } from '../voicebridge/audio'

/** 终端语音统一由注入的 TTS 路由提供；测试里按用例替换行为 */
let speakVoice: (text: string, sampleRate: number) => Promise<Buffer>

function makeData(): AppData {
  return {
    schemaVersion: 25,
    children: [], activities: [], goals: [], checkins: [], ledger: [], rules: [], awards: [],
    rewards: [], redemptions: [], timers: [], timerPresets: [], medalAdjustments: [],
    memories: [], assistantTasks: [], taskRuns: [], insights: [],
    hardwareEvents: [], hardwareAiUsage: { date: '', count: 0 }, hardwareAiAudit: [],
    settings: {
      hardware: {
        bridgeEnabled: true, port: 8787, devices: [], allowAnnounce: false,
        allowCamera: false, allowCast: false, cameraRetentionDays: 30, rfidBindings: {},
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: null
  } as unknown as AppData
}

let data: AppData
let bridge: HomeBridgeServer
let now = Date.parse('2026-12-02T12:00:00.000Z')
let eventHandler: ((event: HardwareEvent) => void | Promise<void>) | undefined
let base = ''
const notices: Array<{ channel: string; payload: unknown }> = []
const logs: Array<{ event: string; payload?: Record<string, unknown> }> = []

beforeEach(async () => {
  data = makeData()
  now = Date.parse('2026-12-02T12:00:00.000Z')
  eventHandler = undefined
  notices.length = 0
  logs.length = 0
  speakVoice = async (_text, sampleRate) => buildWav(Buffer.alloc(480), sampleRate)
  const store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async () => true,
    applyData: (next) => { data = next }
  })
  bridge = new HomeBridgeServer({
    store,
    getData: () => data,
    notify: (channel, payload) => notices.push({ channel, payload }),
    onEvent: (event) => eventHandler?.(event),
    speakVoice: (text, sampleRate) => speakVoice(text, sampleRate),
    now: () => now,
    log: (event, payload) => logs.push({ event, payload })
  })
  const state = await bridge.start(0)
  base = `http://127.0.0.1:${state.port}`
})

afterEach(async () => {
  await bridge.stop()
})

async function request(path: string, options: { method?: string; body?: unknown; token?: string; raw?: string } = {}) {
  return fetch(`${base}${path}`, {
    method: options.method ?? (options.body === undefined && options.raw === undefined ? 'GET' : 'POST'),
    headers: {
      ...(options.body !== undefined || options.raw !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(options.token ? { 'X-Device-Token': options.token } : {})
    },
    body: options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
  })
}

async function pair(deviceId = 'esp32-1'): Promise<string> {
  const code = bridge.beginPair().pair?.code
  expect(code).toMatch(/^\d{6}$/)
  const response = await request('/pair', { body: { code, deviceId, name: '工坊', caps: ['sensor', 'light'] } })
  expect(response.status).toBe(200)
  const result = await response.json() as { token: string }
  expect(Buffer.from(result.token, 'base64url')).toHaveLength(32)
  return result.token
}

function eventBody(id = 'event-1') {
  return { id, type: 'climate', timestamp: new Date(now).toISOString(), payload: { t: 24, h: 55 } }
}

describe('HomeBridgeServer', () => {
  it('完成配对、心跳、事件且公共状态不泄露令牌', async () => {
    const token = await pair()
    expect((await request('/ping', { token })).status).toBe(200)
    expect((await request('/event', { token, body: eventBody() })).status).toBe(200)
    expect(data.hardwareEvents).toHaveLength(1)
    expect(data.hardwareEvents?.[0]).toMatchObject({ id: 'event-1', deviceId: 'esp32-1', type: 'climate' })
    expect(JSON.stringify(bridge.state())).not.toContain('tokenHash')
    expect(JSON.stringify(bridge.state())).not.toContain(token)
    expect(notices.some((item) => item.channel === 'hardware:event')).toBe(true)
  })

  it('每次硬件请求都留一条底线日志，401 也能看出是哪个地址打过来的', async () => {
    const token = await pair()
    logs.length = 0
    expect((await request('/ping', { token })).status).toBe(200)
    expect((await request('/state')).status).toBe(401)
    const http = logs.filter((item) => item.event === 'hardware.http')
    expect(http.map((item) => [item.payload?.path, item.payload?.status])).toEqual([
      ['/ping', 200],
      ['/state', 401]
    ])
    expect(http[0].payload?.remote).toBe('127.0.0.1')
  })

  it('拒绝过期配对与错误码五次后的锁定', async () => {
    bridge.beginPair()
    now += 120_001
    expect((await request('/pair', { body: { code: '000000', deviceId: 'x', name: 'x', caps: [] } })).status).toBe(410)
    const code = bridge.beginPair().pair?.code
    for (let index = 0; index < 5; index += 1) {
      const response = await request('/pair', { body: { code: '999999', deviceId: 'x', name: 'x', caps: [] } })
      expect(response.status).toBe(index === 4 ? 423 : 401)
    }
    expect((await request('/pair', { body: { code, deviceId: 'x', name: 'x', caps: [] } })).status).toBe(423)
  })

  it('拒绝伪造、重放事件与过期时间戳', async () => {
    const token = await pair()
    expect((await request('/event', { token: 'forged', body: eventBody('fake') })).status).toBe(401)
    expect((await request('/event', { token, body: eventBody() })).status).toBe(200)
    expect((await request('/event', { token, body: eventBody() })).status).toBe(409)
    expect((await request('/event', { token, body: { ...eventBody('stale'), timestamp: now - 300_001 } })).status).toBe(400)
    expect(data.hardwareEvents).toHaveLength(1)
  })

  it('执行 1KB 限制、30 次/分钟限流和严格事件白名单', async () => {
    const token = await pair()
    expect((await request('/event', { token, raw: JSON.stringify({ ...eventBody('large'), pad: 'x'.repeat(1100) }) })).status).toBe(413)
    expect((await request('/event', { token, body: { id: 'bad', type: 'button', timestamp: now, payload: { action: 'shell' } } })).status).toBe(400)
    expect((await request('/event', { token, body: { ...eventBody('unknown'), extra: true } })).status).toBe(400)
    for (let index = 0; index < 26; index += 1) {
      expect((await request('/event', { token, body: eventBody(`rate-${index}`) })).status).toBe(200)
    }
    expect((await request('/ping', { token })).status).toBe(429)
  })

  it('禁用和删除设备立即使 token 失效', async () => {
    const token = await pair()
    await bridge.setDeviceEnabled('esp32-1', false)
    expect((await request('/ping', { token })).status).toBe(403)
    await bridge.setDeviceEnabled('esp32-1', true)
    expect((await request('/ping', { token })).status).toBe(200)
    await bridge.deleteDevice('esp32-1')
    expect((await request('/ping', { token })).status).toBe(401)
  })

  it('事件只保留最近 200 条，能力异常不阻塞本地保存', async () => {
    const token = await pair()
    data.hardwareEvents = Array.from({ length: 199 }, (_, index) => ({
      id: `old-${index}`, deviceId: 'esp32-1', type: 'device_online',
      at: new Date(now).toISOString(), payload: {}
    }))
    eventHandler = vi.fn(() => { throw new Error('capability unavailable') })
    expect((await request('/event', { token, body: eventBody('new-1') })).status).toBe(200)
    expect((await request('/event', { token, body: eventBody('new-2') })).status).toBe(200)
    expect(data.hardwareEvents).toHaveLength(200)
    expect(data.hardwareEvents?.[0].id).toBe('old-1')
    expect(data.hardwareEvents?.at(-1)?.id).toBe('new-2')
  })
})

describe('POST /voice', () => {
  it('走注入的统一 TTS，并固定输出 24k', async () => {
    const token = await pair()
    let requestedRate = 0
    speakVoice = async (_text, sampleRate) => {
      requestedRate = sampleRate
      return buildWav(Buffer.alloc(480), sampleRate)
    }
    const response = await request('/voice', { token, body: { text: '开始啦' } })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('audio/wav')
    const wav = Buffer.from(await response.arrayBuffer())
    expect(requestedRate).toBe(24_000)
    expect(readWavInfo(wav)?.sampleRate).toBe(24_000)
  })

  it('全链失败时返回 503，不偷偷改用别的引擎', async () => {
    const token = await pair()
    speakVoice = async () => {
      throw new Error('没有可用的语音合成')
    }
    const response = await request('/voice', { token, body: { text: '开始啦' } })
    expect(response.status).toBe(503)
    expect(await response.text()).toContain('没有可用的语音合成')
  })
})

describe('私网来源', () => {
  it('仅接受回环、RFC1918、链路本地和 IPv6 私网地址', () => {
    expect(isPrivateAddress('127.0.0.1')).toBe(true)
    expect(isPrivateAddress('192.168.1.8')).toBe(true)
    expect(isPrivateAddress('fd00::1')).toBe(true)
    expect(isPrivateAddress('8.8.8.8')).toBe(false)
    expect(isPrivateAddress('172.32.0.1')).toBe(false)
  })
})
