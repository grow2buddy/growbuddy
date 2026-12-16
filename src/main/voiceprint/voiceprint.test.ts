import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import { DEFAULT_SETTINGS } from '../../renderer/src/lib/seed'
import { VOICEPRINT_DIM } from '../../shared/voiceprint'
import { createVoiceprintEngine, type VoiceprintModel } from './index'

/**
 * 引擎的行为测试：注入假的抽取器，不碰原生模块也不碰模型文件。
 * 假抽取器把 PCM 前两个字节当「说话人编号」，同一个编号就吐同一条向量。
 */

const KID_A = 'child_a'
const KID_B = 'child_b'

function pcmOf(speaker: number, seconds = 3): Buffer {
  const samples = Math.floor(seconds * 16_000)
  const buffer = Buffer.alloc(samples * 2)
  buffer.writeUInt16LE(speaker, 0)
  return buffer
}

function vectorOf(speaker: number): number[] {
  // 每个「说话人」一条固定向量，彼此接近正交
  let state = (speaker * 2654435761 + 12345) >>> 0
  const next = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296 - 0.5
  }
  return Array.from({ length: VOICEPRINT_DIM }, () => next())
}

function fakeExtractor(): VoiceprintModel {
  let speaker = 0
  return {
    createStream: () => ({
      acceptWaveform: (input) => {
        speaker = input.samples.length ? Math.abs(Math.round(input.samples[0] * 32767)) : 0
      },
      inputFinished: () => {},
      free: () => {}
    }),
    compute: () => Float32Array.from(vectorOf(speaker))
  }
}

function makeData(): AppData {
  return {
    schemaVersion: 1,
    children: [
      { id: KID_A, name: '小满', avatar: '🐻', color: 'sky', createdAt: '2026-12-01T00:00:00.000Z' },
      { id: KID_B, name: '东东', avatar: '🦖', color: 'mint', createdAt: '2026-12-01T00:00:00.000Z' }
    ],
    activities: [],
    goals: [],
    checkins: [],
    ledger: [],
    rules: [],
    awards: [],
    rewards: [],
    redemptions: [],
    timers: [],
    timerPresets: [],
    medalAdjustments: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    activeChildId: KID_A,
    memories: [],
    assistantTasks: [],
    taskRuns: [],
    insights: []
  } as unknown as AppData
}

function engineFor(data: AppData, log: Array<[string, unknown]> = []) {
  const mutate = async (mutator: (draft: AppData) => void) => {
    mutator(data)
  }
  const engine = createVoiceprintEngine({
    getData: () => data,
    store: { mutate: mutate as never },
    modelPaths: ['unused.onnx'],
    loadExtractor: async () => fakeExtractor(),
    log: (event, payload) => log.push([event, payload]),
    now: () => new Date('2026-12-16T09:30:00.000Z')
  })
  return { engine, mutate }
}

describe('声纹引擎', () => {
  it('没开开关时不识别，也不加载特征', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    expect(await engine.identify(pcmOf(1))).toBeNull()
  })

  it('录三段后自动打开，认同一把嗓子给 match，换个孩子给别人', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    expect(engine.startRegistration(KID_B)).toBe(true)
    for (let i = 0; i < 3; i += 1) {
      const step = await engine.capture('dev1', pcmOf(5))
      expect(step).not.toBeNull()
      expect(step?.done).toBe(i === 2)
    }
    expect(data.settings.hardware.terminal.voiceprint.enabled).toBe(true)
    expect(data.settings.hardware.terminal.voiceprint.profiles[KID_B]?.samples).toBe(3)
    expect(engine.registration()).toBeNull()

    const same = await engine.identify(pcmOf(5))
    expect(same?.status).toBe('match')
    expect(same?.childId).toBe(KID_B)

    const other = await engine.identify(pcmOf(9))
    expect(other?.status).toBe('none')
  })

  it('太短的那句不收，注册还在原地等下一句', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    engine.startRegistration(KID_A)
    const step = await engine.capture('dev1', pcmOf(3, 0.4))
    expect(step?.done).toBe(false)
    expect(step?.reply).toContain('太短')
    expect(engine.registration()?.collected).toBe(0)
  })

  it('注册中途换了一把嗓子会被拒，不污染样本', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    engine.startRegistration(KID_A)
    await engine.capture('dev1', pcmOf(2))
    const step = await engine.capture('dev1', pcmOf(77))
    expect(step?.done).toBe(false)
    expect(step?.reply).toContain('换人')
    expect(engine.registration()?.collected).toBe(1)
  })

  it('孩子删了，档案留着也不会再被认成他', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    engine.startRegistration(KID_B)
    for (let i = 0; i < 3; i += 1) await engine.capture('dev1', pcmOf(5))
    data.children = data.children.filter((child) => child.id !== KID_B)
    expect(await engine.identify(pcmOf(5))).toBeNull()
  })

  it('清除档案后不再参与比对', async () => {
    const data = makeData()
    const { engine } = engineFor(data)
    engine.startRegistration(KID_B)
    for (let i = 0; i < 3; i += 1) await engine.capture('dev1', pcmOf(5))
    await engine.clearProfile(KID_B)
    expect(engine.profiles()).toHaveLength(0)
    expect(await engine.identify(pcmOf(5))).toBeNull()
  })

  it('不在名单里的孩子不能注册', () => {
    const data = makeData()
    const { engine } = engineFor(data)
    expect(engine.startRegistration('child_nobody')).toBe(false)
    expect(engine.registration()).toBeNull()
  })

  it('家长调阈值：存进设置、越界自动夹住', async () => {
    const data = makeData()
    const log: Array<[string, unknown]> = []
    const { engine } = engineFor(data, log)
    expect(engine.threshold()).toBe(0.65)
    await engine.setThreshold(0.72)
    expect(engine.threshold()).toBe(0.72)
    expect(data.settings.hardware.terminal.voiceprint.threshold).toBe(0.72)
    await engine.setThreshold(5)
    expect(engine.threshold()).toBe(0.9)
    await engine.setThreshold(-1)
    expect(engine.threshold()).toBe(0.45)
    expect(log.some(([event]) => event === 'voiceprint.threshold')).toBe(true)
  })
})
