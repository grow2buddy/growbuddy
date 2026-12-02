import { describe, expect, it, vi } from 'vitest'
import type { AppData } from '../../shared/types'
import type { HardwareAiResult, HardwareDeviceActionInput, HardwareEvent } from '../../shared/hardware'
import { createHardwareEventHandler } from './actions'
import { executeHardwareDeviceAction } from './deviceActions'
import { MainDataStore } from './store'

function makeData(): AppData {
  return {
    schemaVersion: 25,
    children: [{ id: 'child', name: '孩子' }],
    activities: [{ id: 'reading', name: '阅读', archived: false }],
    goals: [], checkins: [], ledger: [], rules: [], awards: [], rewards: [], redemptions: [],
    timers: [], timerPresets: [], medalAdjustments: [], memories: [], assistantTasks: [], taskRuns: [], insights: [],
    hardwareEvents: [], hardwareAiUsage: { date: '', count: 0 }, hardwareAiAudit: [],
    settings: {
      hardware: {
        bridgeEnabled: true, port: 8787,
        devices: [{ id: 'dev', name: '装置', kind: 'mixed', ip: '192.168.1.20', tokenHash: 'a'.repeat(64), caps: ['light'], enabled: true }],
        allowAnnounce: false, allowCamera: true, allowCast: false, cameraRetentionDays: 30,
        rfidBindings: { 'card-1': 'child' },
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: 'child'
  } as unknown as AppData
}

function setup(runAiResult?: HardwareAiResult) {
  let data = makeData()
  const store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async () => true,
    applyData: (next) => { data = next }
  })
  const capabilities = {
    speak: vi.fn(),
    cast: vi.fn(async () => ({ ok: true })),
    capture: vi.fn(async () => ({ ok: true, path: '/local/plant.jpg' })),
    runScene: vi.fn(async () => undefined)
  }
  const audit = { at: new Date().toISOString(), mode: 'intent' as const, durationMs: 1, valid: true, offline: false, result: 'ok' as const }
  const runAi = vi.fn(async () => runAiResult ?? ({ mode: 'intent', ok: true, offline: false, data: { color: 'warm', bright: 0.3 }, audit } as HardwareAiResult))
  const handler = createHardwareEventHandler({
    store,
    storeCurrent: () => data,
    notify: vi.fn(),
    capabilities,
    runAi
  })
  return { handler, capabilities, runAi, current: () => data }
}

function event(type: HardwareEvent['type'], payload: HardwareEvent['payload']): HardwareEvent {
  const value = { id: `event-${type}`, deviceId: 'dev', type, at: new Date().toISOString(), payload }
  return value
}

describe('事件能力适配与家长确认边界', () => {
  it('AI 意图、故事和视觉诊断只生成提案，不自动执行现实动作', async () => {
    const { handler, capabilities, runAi, current } = setup()
    const voice = event('voice_command', { text: '把灯调暗' })
    const story = event('story_request', { theme: '种子' })
    const plant = event('plant_check', { cameraId: 'camera' })
    current().hardwareEvents = [voice, story, plant]
    await handler(voice)
    await handler(story)
    await handler(plant)
    expect(runAi).toHaveBeenCalledTimes(3)
    expect(capabilities.speak).not.toHaveBeenCalled()
    expect(capabilities.cast).not.toHaveBeenCalled()
    expect(capabilities.runScene).not.toHaveBeenCalled()
    for (const item of current().hardwareEvents ?? []) {
      expect(item.payload.requiresParentConfirmation).toBe(1)
      expect(item.payload.aiStatus).toBe('pending_parent')
    }
    expect(current().hardwareEvents?.at(-1)?.payload.photoPath).toBe('/local/plant.jpg')
  })

  it('RFID 仅为家长已绑定孩子写入一次打卡', async () => {
    const { handler, current } = setup()
    await handler(event('checkin', { uid: 'unknown' }))
    expect(current().checkins).toHaveLength(0)
    await handler(event('checkin', { uid: 'card-1', activityId: 'reading' }))
    await handler(event('checkin', { uid: 'card-1', activityId: 'reading' }))
    expect(current().checkins).toHaveLength(1)
    expect(current().checkins[0]).toMatchObject({ childId: 'child', activityId: 'reading' })
  })
})

describe('家长确认后的固定设备动作', () => {
  it.each([
    [{ deviceId: 'dev', action: 'alert' }, 'http://192.168.1.20/alert', 'GET'],
    [{ deviceId: 'dev', action: 'calm' }, 'http://192.168.1.20/calm', 'GET'],
    [{ deviceId: 'dev', action: 'message', text: '你好' }, 'http://192.168.1.20/msg', 'POST'],
    [{ deviceId: 'dev', action: 'light', color: 'warm', bright: 0.3 }, 'http://192.168.1.20/cmd?color=warm&bright=0.3', 'GET'],
    [{ deviceId: 'dev', action: 'story', mood: 'calm' }, 'http://192.168.1.20/scene?mood=calm&bright=0.8', 'GET'],
    [{ deviceId: 'dev', action: 'water', seconds: 2 }, 'http://192.168.1.20/water?sec=2', 'GET']
  ] as Array<[HardwareDeviceActionInput, string, string]>)('只映射到固定路径 %s', async (input, url, method) => {
    const data = makeData()
    const fetchImpl = vi.fn(async () => new Response('ok', { status: 200 }))
    expect(await executeHardwareDeviceAction(input, { getData: () => data, fetchImpl })).toEqual({ ok: true })
    const [target, init] = fetchImpl.mock.calls[0] as unknown as [URL, RequestInit]
    expect(target.toString()).toBe(url)
    expect(init.method).toBe(method)
    expect(init.redirect).toBe('error')
    if (input.action === 'message') expect(init.body).toBe('你好')
  })

  it.each([
    { deviceId: 'dev', action: 'light', color: 'warm', bright: 1.1 },
    { deviceId: 'dev', action: 'light', color: 'rainbow', bright: 0.3 },
    { deviceId: 'dev', action: 'water', seconds: 6 },
    { deviceId: 'dev', action: 'water', seconds: 1.5 },
    { deviceId: 'dev', action: 'message', text: 'x'.repeat(33) },
    { deviceId: 'dev', action: 'alert', url: 'http://evil.test' },
    { deviceId: 'dev', action: 'shell' }
  ])('拒绝非法参数和任意 URL/命令 %#', async (input) => {
    const data = makeData()
    const fetchImpl = vi.fn()
    expect((await executeHardwareDeviceAction(input as HardwareDeviceActionInput, { getData: () => data, fetchImpl })).ok).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('禁用设备、私网外地址及设备失败均返回失败', async () => {
    const data = makeData()
    data.settings.hardware.devices[0].enabled = false
    const fetchImpl = vi.fn(async () => new Response('bad', { status: 500 }))
    expect((await executeHardwareDeviceAction({ deviceId: 'dev', action: 'alert' }, { getData: () => data, fetchImpl })).ok).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
    data.settings.hardware.devices[0].enabled = true
    data.settings.hardware.devices[0].ip = '8.8.8.8'
    expect((await executeHardwareDeviceAction({ deviceId: 'dev', action: 'alert' }, { getData: () => data, fetchImpl })).ok).toBe(false)
    expect(fetchImpl).not.toHaveBeenCalled()
    data.settings.hardware.devices[0].ip = '192.168.1.20'
    expect((await executeHardwareDeviceAction({ deviceId: 'dev', action: 'alert' }, { getData: () => data, fetchImpl })).ok).toBe(false)
  })
})
