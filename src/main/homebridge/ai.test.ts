import { describe, expect, it, vi } from 'vitest'
import type { AiChatRequest, AiChatResult, AppData } from '../../shared/types'
import { parseHardwareAiOutput, runHardwareAi, stripHardwarePrivacy, type HardwareAiInput } from './ai'
import { MainDataStore } from './store'

function makeData(): AppData {
  return {
    schemaVersion: 25,
    children: [{ id: 'child', name: '小明' }], activities: [], goals: [], checkins: [], ledger: [], rules: [], awards: [],
    rewards: [], redemptions: [], timers: [], timerPresets: [], medalAdjustments: [],
    memories: [], assistantTasks: [], taskRuns: [], insights: [],
    hardwareEvents: [], hardwareAiUsage: { date: '2026-12-02', count: 0 }, hardwareAiAudit: [],
    settings: {
      ai: { enabled: true, activeProviderId: 'p', model: 'model', visionModel: 'vision', temperature: 0.2, maxTokens: 500 },
      assistant: { allowImageToCloud: true },
      hardware: {
        bridgeEnabled: false, port: 8787, devices: [], allowAnnounce: false,
        allowCamera: true, allowCast: false, cameraRetentionDays: 30, rfidBindings: {},
        ai: { enabled: true, dailyLimit: 20, allowStory: true, allowVision: true, allowAnalysis: true }
      }
    },
    activeChildId: 'child'
  } as unknown as AppData
}

function setup(chatResult: AiChatResult = { ok: true, text: '{"color":"warm","bright":0.3}', model: 'model' }) {
  let data = makeData()
  const store = new MainDataStore({
    getData: () => data,
    readData: async () => data,
    writeData: async () => true,
    applyData: (next) => { data = next }
  })
  const chat = vi.fn(async (_input: AiChatRequest, _overrides?: { timeoutMs?: number; maxRetries?: number }) => chatResult)
  const run = (input: HardwareAiInput, configured = true) => runHardwareAi(input, {
    store,
    getData: () => data,
    configured: () => configured,
    chat,
    now: () => new Date('2026-12-02T12:00:00.000Z')
  })
  return { run, chat, current: () => data }
}

describe('硬件 AI 严格 schema', () => {
  it('接受四类合法 JSON', () => {
    expect(parseHardwareAiOutput('intent', '{"color":"blue","bright":0.2}')).toEqual({ color: 'blue', bright: 0.2 })
    expect(parseHardwareAiOutput('story', JSON.stringify({ title: '故事', segments: [
      { text: '一', mood: 'calm' }, { text: '二', mood: 'happy' }, { text: '三', mood: 'curious' }
    ] }))).toMatchObject({ title: '故事' })
    expect(parseHardwareAiOutput('vision', '{"problem":"dry","confidence":0.6,"action":"water"}')).toMatchObject({ problem: 'dry' })
    expect(parseHardwareAiOutput('analysis', '{"suggestions":[{"condition":"干燥","action":"light","expected":"观察","risk":"low"}]}')).toMatchObject({ suggestions: [{ risk: 'low' }] })
  })

  it.each([
    ['intent', 'not json'],
    ['intent', '{"color":"rainbow","bright":0.3}'],
    ['intent', '{"color":"warm","bright":1.1}'],
    ['intent', '{"color":"warm","bright":0.3,"url":"http://x"}'],
    ['story', '{"title":"x","segments":[]}'],
    ['vision', '{"problem":"dry","confidence":0.59,"action":"water"}'],
    ['vision', '{"problem":"dry","confidence":0.8,"action":"shell"}'],
    ['analysis', '{"suggestions":[{"condition":"x","action":"delete","expected":"x","risk":"low"}]}']
  ] as const)('拒绝不合规输出 %s', (mode, text) => {
    expect(() => parseHardwareAiOutput(mode, text)).toThrow()
  })
})

describe('硬件 AI 调用与回退', () => {
  it('共用主进程聊天并强制 8 秒、最多重试一次、记录用量与审计', async () => {
    const { run, chat, current } = setup()
    const result = await run({ mode: 'intent', input: '暗一点' })
    expect(result).toMatchObject({ ok: true, offline: false, data: { color: 'warm', bright: 0.3 } })
    expect(chat.mock.calls[0][1]).toEqual({ timeoutMs: 8000, maxRetries: 1 })
    expect(current().hardwareAiUsage).toEqual({ date: '2026-12-02', count: 1 })
    expect(current().hardwareAiAudit?.at(-1)).toMatchObject({ mode: 'intent', valid: true, result: 'ok', model: 'model' })
    expect(JSON.stringify(current().hardwareAiAudit)).not.toContain('暗一点')
  })

  it('发送前剥离孩子姓名、学校、地址和电话', async () => {
    const { run, chat } = setup()
    await run({ mode: 'intent', input: '我叫小明，在阳光小学，住北京市海淀区幸福路12号，电话13812345678，把灯调暗' })
    const request = chat.mock.calls[0][0]
    const sent = request.messages.map((message) => message.content).join('\n')
    expect(sent).not.toContain('小明')
    expect(sent).not.toContain('阳光小学')
    expect(sent).not.toContain('幸福路')
    expect(sent).not.toContain('13812345678')
    expect(stripHardwarePrivacy('小明 13812345678 阳光小学', ['小明'])).not.toMatch(/小明|13812345678|阳光小学/)
  })

  it('非法 JSON 和低置信度被拒绝且不是离线成功', async () => {
    const invalid = setup({ ok: true, text: '```json\n{}\n```', model: 'model' })
    expect(await invalid.run({ mode: 'intent', input: 'x' })).toMatchObject({ ok: false, offline: false, audit: { result: 'rejected' } })
    const low = setup({ ok: true, text: '{"problem":"dry","confidence":0.2,"action":"water"}', model: 'vision' })
    expect(await low.run({ mode: 'vision', input: '诊断', imagePath: '/tmp/plant.jpg' })).toMatchObject({ ok: false, offline: false })
  })

  it('每日限额从设置读取，超限不请求模型并离线回退', async () => {
    const { run, chat, current } = setup()
    current().settings.hardware.ai.dailyLimit = 1
    expect((await run({ mode: 'intent', input: 'one' })).offline).toBe(false)
    const limited = await run({ mode: 'intent', input: 'two' })
    expect(limited).toMatchObject({ ok: true, offline: true, data: { color: 'warm', bright: 0.5 } })
    expect(chat).toHaveBeenCalledTimes(1)
    expect(current().hardwareAiUsage?.count).toBe(1)
    expect(current().hardwareAiAudit?.at(-1)?.result).toBe('fallback')
  })

  it('未配置时不调用模型，A01-A04 都有可完成的离线结果', async () => {
    const { run, chat } = setup()
    const intent = await run({ mode: 'intent', input: 'x' }, false)
    const story = await run({ mode: 'story', input: 'x' }, false)
    const vision = await run({ mode: 'vision', input: 'x', imagePath: '/tmp/plant.jpg' }, false)
    const analysis = await run({ mode: 'analysis', input: '匿名摘要' }, false)
    expect(intent).toMatchObject({ ok: true, offline: true, data: { color: 'warm' } })
    expect(story).toMatchObject({ ok: true, offline: true, data: { segments: [{}, {}, {}] } })
    expect(vision).toMatchObject({ ok: true, offline: true, data: { problem: 'unclear', action: 'retake' } })
    expect(analysis).toMatchObject({ ok: true, offline: true, data: { suggestions: [{ action: 'record' }] } })
    expect(chat).not.toHaveBeenCalled()
  })

  it('断网、超时或模型失败按模式回退并标 offline', async () => {
    const offline = setup({ ok: false, error: '请求超时' })
    expect(await offline.run({ mode: 'story', input: '星星' })).toMatchObject({ ok: true, offline: true, data: { title: '小芽的种子' } })
    expect(await offline.run({ mode: 'vision', input: '诊断', imagePath: '/tmp/plant.jpg' })).toMatchObject({ ok: true, offline: true, data: { problem: 'unclear' } })
    expect(await offline.run({ mode: 'analysis', input: '7天摘要' })).toMatchObject({ ok: true, offline: true, data: { suggestions: [{ action: 'record' }] } })
  })
})
