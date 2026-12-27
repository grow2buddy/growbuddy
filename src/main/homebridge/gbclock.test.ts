import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSocket } from 'node:dgram'
import type { AppData } from '../../shared/types'
import { normalizeTerminalSettings } from '../../shared/hardware'
import { createHardwareEventHandler } from './actions'
import { HomeBridgeServer } from './server'
import { MainDataStore } from './store'

// 用本地时间构造锚点：无论进程时区如何，本地日期都固定为 2026-12-02
const NOW = new Date(2026, 11, 2, 12, 0).getTime()

function makeData(): AppData {
  return {
    schemaVersion: 29,
    children: [{ id: 'c1', name: '哥哥' }],
    activities: [{ id: 'homework', name: '写作业', archived: false }],
    goals: [], ledger: [], rules: [], awards: [], rewards: [], redemptions: [],
    timers: [], timerPresets: [], medalAdjustments: [], memories: [], assistantTasks: [],
    taskRuns: [], insights: [], hardwareEvents: [], hardwareAiUsage: { date: '', count: 0 },
    hardwareAiAudit: [],
    checkins: [],
    settings: {
      hardware: {
        bridgeEnabled: true, port: 8787, devices: [], allowAnnounce: false,
        allowCamera: false, allowCast: false, cameraRetentionDays: 30, rfidBindings: {},
        terminal: normalizeTerminalSettings(undefined),
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: null
  } as unknown as AppData
}

let data: AppData
let bridge: HomeBridgeServer
let base = ''
/** 发现端口每次都由系统随机分配：写死一个全局端口会跟残留进程抢，包被对端吞掉 */
let timerPort = 0

beforeEach(async () => {
  data = makeData()
  const store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async () => true,
    applyData: (next) => { data = next }
  })
  bridge = new HomeBridgeServer({
    store,
    getData: () => data,
    notify: () => undefined,
    speakVoice: async () => Buffer.alloc(0),
    onEvent: createHardwareEventHandler({
      store,
      storeCurrent: () => data,
      notify: () => undefined,
      capabilities: {
        speak: () => undefined,
        cast: async () => ({ ok: true }),
        capture: async () => ({ ok: false }) as never,
        runScene: async () => undefined
      },
      runAi: async () => ({ ok: false, offline: true, error: 'no ai' }) as never
    }),
    now: () => NOW,
    discoveryPort: 0
  })
  const state = await bridge.start(0)
  // 回包只认「跑在家长配的那个端口上」：测试起在随机端口，就把配置端口也对齐成它，
  // 这样才测得到「令牌对不上时先回端口」那条路径（见 server.advertisedPort）
  data.settings.hardware.port = state.port
  timerPort = bridge.state().discoveryPort ?? 0
  base = `http://127.0.0.1:${state.port}`
})

afterEach(async () => {
  await bridge.stop()
})

async function pairTimer(deviceId = 'gb-A1B2C3'): Promise<string> {
  const code = bridge.beginPair().pair?.code
  const response = await fetch(`${base}/pair`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, deviceId, name: '书桌终端', caps: ['display', 'voice', 'reminder'] })
  })
  const body = await response.json() as { token: string }
  return body.token
}

describe('书桌终端桥接', () => {
  it('/state 只给第一阶段展示字段，不含作业计时', async () => {
    const token = await pairTimer()
    const response = await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })
    expect(response.status).toBe(200)
    const state = await response.json() as Record<string, unknown>
    expect(state.child).toBe('哥哥')
    expect(state.childId).toBe('c1')
    expect(state.date).toBe('2026-12-02')
    expect(state).toMatchObject({ money: { balanceFen: 0 }, medals: 0, weather: { ok: false } })
    expect(state.quote).toMatchObject({ text: expect.any(String), source: expect.any(String) })
    expect(typeof state.remindersVersion).toBe('string')
    expect(typeof state.serverTime).toBe('number')
    for (const key of ['minutes', 'done', 'total', 'streak', 'reading']) {
      expect(state[key]).toBeUndefined()
    }
  })

  it('/state 没有令牌时拒绝', async () => {
    expect((await fetch(`${base}/state`)).status).toBe(401)
  })

  it('/reminders 只回启用的提醒，版本随内容变化', async () => {
    const token = await pairTimer()
    data.settings.hardware.terminal = normalizeTerminalSettings({
      reminders: [
        {
          id: 'r1', time: '17:00', weekdays: [1, 2, 3, 4, 5], date: '',
          text: '该写作业了', clip: 'homework', voice: true, enabled: true
        },
        {
          id: 'r2', time: '18:00', weekdays: [], date: '',
          text: '收起来', clip: 'none', voice: false, enabled: false
        }
      ]
    })
    const first = await (await fetch(`${base}/reminders`, {
      headers: { 'X-Device-Token': token }
    })).json() as { version: string; items: unknown[] }
    expect(first.items).toHaveLength(1)
    expect(first.items[0]).toMatchObject({ id: 'r1', time: '17:00', clip: 'homework' })
    expect(first.version).toMatch(/^r[0-9a-f]{10}$/)

    data.settings.hardware.terminal = normalizeTerminalSettings({
      ...data.settings.hardware.terminal,
      reminders: [{ ...data.settings.hardware.terminal.reminders[0], time: '17:05' }]
    })
    const second = await (await fetch(`${base}/reminders`, {
      headers: { 'X-Device-Token': token }
    })).json() as { version: string }
    expect(second.version).not.toBe(first.version)
  })

  it('UDP 广播带对配对码就下发令牌，带旧令牌能续上', async () => {
    const socket = createSocket('udp4')
    const replies: Array<Record<string, unknown>> = []
    socket.on('message', (msg) => {
      replies.push(JSON.parse(msg.toString('utf8')) as Record<string, unknown>)
    })
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), timerPort, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    send({ gb: 'hello', code: '000000', dev: 'A1B2C3', fw: '2.4.0' })
    await wait(150)
    expect(replies).toHaveLength(0)

    const code = bridge.beginPair().pair?.code
    send({ gb: 'hello', code, dev: 'A1B2C3', fw: '2.4.0' })
    await wait(200)
    expect(replies).toHaveLength(1)
    const token = replies[0].token as string
    expect(replies[0]).toMatchObject({ gb: 'bridge', child: '哥哥' })
    expect(replies[0].port).toBe(Number(new URL(base).port))

    replies.length = 0
    send({ gb: 'hello', code: '000000', dev: 'A1B2C3', fw: '2.4.0', token })
    await wait(200)
    expect(replies).toHaveLength(1)
    expect(replies[0].token).toBe(token)

    socket.close()
  })

  it('固件把整串 id（gb-A1B2C3）当 dev 上报时同样认得出，且不会存成 gb-gb-', async () => {
    const socket = createSocket('udp4')
    const replies: Array<Record<string, unknown>> = []
    socket.on('message', (msg) => {
      replies.push(JSON.parse(msg.toString('utf8')) as Record<string, unknown>)
    })
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), timerPort, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    const code = bridge.beginPair().pair?.code
    send({ gb: 'hello', code, dev: 'gb-A1B2C3', fw: '2.5.0' })
    await wait(220)
    expect(replies).toHaveLength(1)
    const token = replies[0].token as string
    const ids = data.settings.hardware.devices.map((item) => item.id)
    expect(ids).toEqual(['gb-A1B2C3'])

    // 重启后只带旧令牌再喊一次：必须照样把端口告诉它，否则终端再也连不回来
    replies.length = 0
    send({ gb: 'hello', code: '000000', dev: 'gb-A1B2C3', fw: '2.5.0', token })
    await wait(220)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toMatchObject({ gb: 'bridge', port: Number(new URL(base).port) })

    // 老固件的裸码上报仍然照旧可用
    replies.length = 0
    send({ gb: 'hello', dev: 'A1B2C3', token })
    await wait(220)
    expect(replies).toHaveLength(1)

    socket.close()
  })

  it('认得出设备但令牌对不上：先回端口（不带令牌），开配对窗口就换发新令牌', async () => {
    const token = await pairTimer()
    const socket = createSocket('udp4')
    const replies: Array<Record<string, unknown>> = []
    socket.on('message', (msg) => {
      replies.push(JSON.parse(msg.toString('utf8')) as Record<string, unknown>)
    })
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), timerPort, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    // 设备手里的令牌不是这台电脑发的那一个（清过 NVS、换过电脑都可能）
    replies.length = 0
    send({ gb: 'hello', dev: 'gb-A1B2C3', token: 'stale-token' })
    await wait(220)
    expect(replies).toHaveLength(1)
    expect(replies[0]).toMatchObject({ gb: 'bridge', port: Number(new URL(base).port) })
    // 关键：不能把对不上的令牌原样回给设备，否则它会把真令牌盖掉
    expect(replies[0].token).toBeUndefined()

    // 电脑端开配对窗口 = 人点头同意，这时才换发新令牌
    bridge.beginPair()
    replies.length = 0
    send({ gb: 'hello', dev: 'gb-A1B2C3', token: 'stale-token' })
    await wait(260)
    expect(replies).toHaveLength(1)
    const reissued = replies[0].token as string
    expect(typeof reissued).toBe('string')
    expect(reissued).not.toBe('stale-token')
    // 新令牌真的能用，旧令牌立刻作废
    expect((await fetch(`${base}/state`, { headers: { 'X-Device-Token': reissued } })).status).toBe(200)
    expect((await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })).status).toBe(401)
    // 设备只有一条，名字没被改回默认
    expect(data.settings.hardware.devices).toHaveLength(1)
    expect(data.settings.hardware.devices[0].name).toBe('书桌终端')

    socket.close()
  })

  it('孩子在界面上要能看见「终端在敲门但令牌对不上」，配对后提示自己消失', async () => {
    const token = await pairTimer()
    const socket = createSocket('udp4')
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), timerPort, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    send({ gb: 'hello', dev: 'gb-A1B2C3', token: 'stale-token' })
    await wait(200)
    const state = bridge.state()
    expect(state.knocks).toHaveLength(1)
    expect(state.knocks?.[0]).toMatchObject({
      deviceId: 'gb-A1B2C3',
      ip: '127.0.0.1',
      reason: 'token'
    })

    // 配对窗口一开、设备换成新令牌，提示就该收掉
    bridge.beginPair()
    send({ gb: 'hello', dev: 'gb-A1B2C3', token: 'stale-token' })
    await wait(260)
    expect(bridge.state().knocks).toBeUndefined()
    expect((await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })).status).toBe(401)

    socket.close()
  })

  it('没配过的终端一直敲门时，界面上要说得出它是谁', async () => {
    const socket = createSocket('udp4')
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    socket.send(Buffer.from(JSON.stringify({ gb: 'hello', dev: 'gb-ZZZ999', token: 'x' }), 'utf8'), timerPort, '127.0.0.1')
    await new Promise((resolve) => setTimeout(resolve, 200))

    const state = bridge.state()
    expect(state.knocks?.[0]).toMatchObject({ deviceId: 'gb-ZZZ999', ip: '127.0.0.1', reason: 'unknown' })

    socket.close()
  })

  it('孩子列表可读，/state?child= 切换孩子', async () => {
    const token = await pairTimer()
    const children = await (await fetch(`${base}/children`, {
      headers: { 'X-Device-Token': token }
    })).json() as { children: Array<{ id: string; name: string }> }
    expect(children.children).toEqual([{ id: 'c1', name: '哥哥' }])

    const brother = await (await fetch(`${base}/state?child=c1`, {
      headers: { 'X-Device-Token': token }
    })).json() as Record<string, unknown>
    expect(brother.child).toBe('哥哥')
  })

  it('随机端口上的实例不许通告端口、也不许换发令牌（真机不许被抢走）', async () => {
    const store = new MainDataStore({
      getData: () => data,
      readData: async () => data,
      writeData: async () => true,
      applyData: (next) => { data = next }
    })
    const events: Array<{ event: string; payload?: Record<string, unknown> }> = []
    // 单测 / 临时解包出来的那一份就是这种形态：随机 HTTP 端口 + 自己的发现端口
    const stray = new HomeBridgeServer({
      store,
      getData: () => data,
      notify: () => undefined,
      speakVoice: async () => Buffer.alloc(0),
      now: () => NOW,
      discoveryPort: 0,
      log: (event, payload) => events.push({ event, payload })
    })
    await stray.start(0)
    const strayPort = stray.state().discoveryPort ?? 0

    const socket = createSocket('udp4')
    const replies: Array<Record<string, unknown>> = []
    socket.on('message', (msg) => {
      replies.push(JSON.parse(msg.toString('utf8')) as Record<string, unknown>)
    })
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), strayPort, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    const token = await pairTimer()
    stray.beginPair()
    replies.length = 0
    // 认得出这台设备、但令牌是过期的：这正是 2026-12-25 现场的形态
    send({ gb: 'hello', dev: 'gb-A1B2C3', token: 'stale-token' })
    await wait(280)

    // 临时实例一个字都不许回：它一旦把随机端口 / 测试令牌写进真机，设备就再也回不来
    expect(replies).toHaveLength(0)
    expect(events.some((item) => item.event === 'hardware.pair.refused')).toBe(true)
    // 真令牌照旧能用：临时实例没把它顶掉
    expect((await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })).status).toBe(200)

    socket.close()
    await stray.stop()
  })
})

describe('normalizeTerminalSettings', () => {
  it('收敛非法时间、非法日期与未知语音', () => {
    const terminal = normalizeTerminalSettings({
      reminders: [
        { id: 'r1', time: '99:99', date: '2026-02-30', text: '休息一下', weekdays: [1], clip: 'unknown' }
      ]
    })
    expect(terminal.reminders[0]).toMatchObject({ time: '00:00', date: '', clip: 'break' })
    expect(terminal.voice.route).toBe('auto')
  })
})