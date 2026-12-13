import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSocket } from 'node:dgram'
import type { AppData } from '../../shared/types'
import { normalizeTerminalSettings } from '../../shared/hardware'
import { createHardwareEventHandler } from './actions'
import { HomeBridgeServer } from './server'
import { MainDataStore } from './store'

const NOW = Date.parse('2026-12-02T04:00:00.000Z') // 北京时间 12:00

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
    discoveryPort: 18788
  })
  const state = await bridge.start(0)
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
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), 18788, '127.0.0.1')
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