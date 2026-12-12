import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createSocket } from 'node:dgram'
import type { AppData } from '../../shared/types'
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
    checkins: [
      {
        id: 'hw_day_c1_homework_2026-12-02',
        childId: 'c1',
        activityId: 'homework',
        date: '2026-12-02',
        at: '2026-12-02T12:00:00.000Z',
        by: 'child',
        minutes: 23
      },
      // 昨天也做过，连续天数才是 2
      {
        id: 'hw_day_c1_homework_2026-12-01',
        childId: 'c1',
        activityId: 'homework',
        date: '2026-12-01',
        at: '2026-12-01T12:00:00.000Z',
        by: 'child',
        minutes: 30
      }
    ],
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
    now: () => NOW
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
    body: JSON.stringify({ code, deviceId, name: '作业钟', caps: ['display', 'checkin', 'button'] })
  })
  const body = await response.json() as { token: string }
  return body.token
}

describe('作业钟桥接', () => {
  it('/state 给出今天的分钟数、段数和连续天数', async () => {
    const token = await pairTimer()
    const response = await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })
    expect(response.status).toBe(200)
    const state = await response.json() as Record<string, unknown>
    expect(state.child).toBe('哥哥')
    expect(state.date).toBe('2026-12-02')
    expect(state.minutes).toBe(23)
    expect(state.done).toBe(1)
    expect(state.streak).toBe(2)
    expect(typeof state.serverTime).toBe('number')
  })

  it('/state 没有令牌时拒绝', async () => {
    expect((await fetch(`${base}/state`)).status).toBe(401)
  })

  it('UDP 广播带对配对码就下发令牌，带旧令牌能续上', async () => {
    const socket = createSocket('udp4')
    const replies: Array<Record<string, unknown>> = []
    socket.on('message', (msg) => {
      replies.push(JSON.parse(msg.toString('utf8')) as Record<string, unknown>)
    })
    await new Promise<void>((resolve) => socket.bind(0, '127.0.0.1', () => resolve()))
    const port = socket.address().port
    const send = (body: unknown): void => {
      socket.send(Buffer.from(JSON.stringify(body), 'utf8'), 8788, '127.0.0.1')
    }
    const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

    // 码不对：不应答
    send({ gb: 'hello', code: '000000', dev: 'A1B2C3', fw: 1 })
    await wait(150)
    expect(replies).toHaveLength(0)

    // 码正确：下发令牌
    const code = bridge.beginPair().pair?.code
    send({ gb: 'hello', code, dev: 'A1B2C3', fw: 1 })
    await wait(200)
    expect(replies).toHaveLength(1)
    const token = replies[0].token as string
    expect(replies[0]).toMatchObject({ gb: 'bridge', child: '哥哥' })
    expect(replies[0].port).toBe(Number(new URL(base).port))

    // 设备重启后带着旧令牌回归，直接放行
    replies.length = 0
    send({ gb: 'hello', code: '000000', dev: 'A1B2C3', fw: 1, token })
    await wait(200)
    expect(replies).toHaveLength(1)
    expect(replies[0].token).toBe(token)

    socket.close()
  })

  it('计时上报按同一天同一活动累加，不重复造打卡', async () => {
    const token = await pairTimer()
    const post = (id: string, minutes: number) => fetch(`${base}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Token': token },
      body: JSON.stringify({
        id,
        type: 'checkin',
        at: new Date(NOW).toISOString(),
        payload: { uid: 'homework', activityId: 'homework', minutes, note: `seg ${id}` }
      })
    })

    // 先把预置的 23 分钟清掉，只看累加结果
    data.checkins = []
    expect((await post('evt-gb-1', 15)).status).toBe(200)
    expect((await post('evt-gb-2', 8)).status).toBe(200)
    expect(data.checkins).toHaveLength(1)
    expect(data.checkins[0].minutes).toBe(23)
    expect(data.checkins[0].note).toContain('seg evt-gb-2')

    const state = await (await fetch(`${base}/state`, { headers: { 'X-Device-Token': token } })).json()
    expect(state.minutes).toBe(23)
  })

  it('孩子列表可读，按孩子取状态，上报带 childId 就记给那个孩子', async () => {
    data.children.push({ id: 'c2', name: '弟弟' } as never)
    const token = await pairTimer()
    const headers = { 'X-Device-Token': token }

    const list = await (await fetch(`${base}/children`, { headers })).json() as { children: unknown[] }
    expect(list.children).toHaveLength(2)

    // 弟弟今天没做过账
    const brother = await (await fetch(`${base}/state?child=c2`, { headers })).json() as Record<string, unknown>
    expect(brother.child).toBe('弟弟')
    expect(brother.minutes).toBe(0)

    // 带 childId 上报，只涨弟弟的账
    const post = await fetch(`${base}/event`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        id: 'evt-gb-kid-1',
        type: 'checkin',
        at: new Date(NOW).toISOString(),
        payload: { uid: 'homework', activityId: 'homework', childId: 'c2', minutes: 12 }
      })
    })
    expect(post.status).toBe(200)

    const b2 = await (await fetch(`${base}/state?child=c2`, { headers })).json() as Record<string, unknown>
    expect(b2.minutes).toBe(12)
    const c1 = await (await fetch(`${base}/state?child=c1`, { headers })).json() as Record<string, unknown>
    expect(c1.minutes).toBe(23)
  })
})