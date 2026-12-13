import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import { MainDataStore, mergeRendererData, rendererSnapshot } from './store'

function makeData(): AppData {
  return {
    schemaVersion: 25,
    children: [], activities: [], goals: [], checkins: [], ledger: [], rules: [], awards: [],
    rewards: [], redemptions: [], timers: [], timerPresets: [], medalAdjustments: [],
    memories: [], assistantTasks: [], taskRuns: [], insights: [],
    hardwareEvents: [], hardwareAiUsage: { date: '2026-12-02', count: 0 }, hardwareAiAudit: [],
    settings: {
      hardware: {
        bridgeEnabled: false, port: 8787, devices: [], allowAnnounce: false,
        allowCamera: false, allowCast: false, cameraRetentionDays: 30, rfidBindings: {},
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: null
  } as unknown as AppData
}

function setup(initial = makeData()) {
  let data = initial
  const writes: AppData[] = []
  const store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async (next) => {
      await Promise.resolve()
      writes.push(next)
      return true
    },
    applyData: (next) => { data = next }
  })
  return { store, writes, current: () => data }
}

describe('MainDataStore', () => {
  it('渲染层旧快照不会覆盖主进程硬件字段', async () => {
    const initial = makeData()
    initial.settings.hardware.devices.push({
      id: 'dev', name: '灯', kind: 'light', ip: '192.168.1.2', tokenHash: 'a'.repeat(64), caps: [], enabled: true
    })
    initial.hardwareEvents = [{ id: 'event', deviceId: 'dev', type: 'button', at: new Date().toISOString(), payload: { action: 'cast' } }]
    initial.hardwareAiUsage = { date: '2026-12-02', count: 8 }
    initial.hardwareAiAudit = [{ at: new Date().toISOString(), mode: 'intent', durationMs: 1, valid: true, offline: false, result: 'ok' }]
    const { store, current } = setup(initial)
    const stale = structuredClone(initial)
    stale.hardwareEvents = []
    stale.hardwareAiUsage = { date: '2026-12-02', count: 0 }
    stale.hardwareAiAudit = []
    stale.settings.hardware.devices = []
    await store.saveRenderer(stale)
    expect(current().hardwareEvents).toHaveLength(1)
    expect(current().hardwareAiUsage?.count).toBe(8)
    expect(current().hardwareAiAudit).toHaveLength(1)
    expect(current().settings.hardware.devices[0].tokenHash).toBe('a'.repeat(64))
  })

  it('并发硬件写入和旧快照保存串行合并且不丢事件', async () => {
    const { store, current } = setup()
    const stale = structuredClone(current())
    const tasks: Array<Promise<unknown>> = []
    for (let index = 0; index < 40; index += 1) {
      tasks.push(store.mutate((data) => {
        data.hardwareEvents?.push({
          id: `event-${index}`, deviceId: 'dev', type: 'device_online', at: new Date().toISOString(), payload: {}
        })
        data.hardwareAiUsage = { date: '2026-12-02', count: (data.hardwareAiUsage?.count ?? 0) + 1 }
      }))
      if (index === 20) tasks.push(store.saveRenderer(stale))
    }
    await Promise.all(tasks)
    expect(current().hardwareEvents).toHaveLength(40)
    expect(new Set(current().hardwareEvents?.map((event) => event.id)).size).toBe(40)
    expect(current().hardwareAiUsage?.count).toBe(40)
  })

  it('没有当前快照时保留传入数据', () => {
    const incoming = makeData()
    const merged = mergeRendererData(incoming, null)
    expect(merged).toMatchObject(incoming)
    expect(merged.settings.hardware.terminal).toMatchObject({
      defaultChildId: '',
      city: '',
      weatherEnabled: true,
      reminders: []
    })
  })

  it('v25 之前的旧数据缺少硬件设置时补默认值并可安全写入', async () => {
    const legacy = makeData()
    delete (legacy.settings as unknown as { hardware?: unknown }).hardware
    const snapshot = rendererSnapshot(legacy)
    expect(snapshot?.settings.hardware).toMatchObject({
      bridgeEnabled: false,
      port: 8787,
      devices: [],
      ai: { enabled: true, dailyLimit: 20 }
    })
    const { store, current } = setup(legacy)
    await store.mutate((data) => { data.settings.hardware.bridgeEnabled = true })
    expect(current().settings.hardware.bridgeEnabled).toBe(true)
  })

  it('整份数据离开主进程前删除 tokenHash', () => {
    const data = makeData()
    data.settings.hardware.devices.push({
      id: 'dev', name: '灯', kind: 'light', ip: '192.168.1.2', tokenHash: 'secret-hash', caps: [], enabled: true
    })
    const snapshot = rendererSnapshot(data)
    expect(snapshot?.settings.hardware.devices[0]).toMatchObject({ id: 'dev', name: '灯' })
    expect(snapshot?.settings.hardware.devices[0]).not.toHaveProperty('tokenHash')
    expect(data.settings.hardware.devices[0].tokenHash).toBe('secret-hash')
  })
})
