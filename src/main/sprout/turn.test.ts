import { describe, expect, it, vi } from 'vitest'

// turn.ts 只通过 '../ai' 依赖 electron；语音链路测试不需要模型配置
vi.mock('../ai', () => ({
  hasUsableAiProvider: () => false,
  requestAiChat: async () => ({ ok: false })
}))

import { createSproutTurn, normalizeHistory } from './turn'
import { buildWav } from '../voicebridge/audio'

function turn(tts: (input: { text: string; sampleRate: number }) => Promise<{ wav: Buffer; provider: string }>) {
  return createSproutTurn({
    getData: () => null,
    tts,
    // 单测不挂语音桥：证明合成完全不依赖 bridge 旁路
    getBridge: () => null
  })
}

describe('sprout.transcribe 只做转写', () => {
  /** 1 秒 440Hz 正弦波：足够响、足够长，能过静音与时长校验 */
  function loudPcm(seconds = 1, rate = 16_000): Buffer {
    const samples = Math.floor(rate * seconds)
    const buffer = Buffer.alloc(samples * 2)
    for (let index = 0; index < samples; index += 1) {
      const value = Math.round(Math.sin((2 * Math.PI * 440 * index) / rate) * 8_000)
      buffer.writeInt16LE(value, index * 2)
    }
    return buffer
  }

  function withBridge(transcribeFor: (pcm: Buffer) => string | Promise<string>, busy = false) {
    return createSproutTurn({
      getData: () => null,
      tts: async () => ({ wav: buildWav(Buffer.alloc(480), 24_000), provider: 'sherpa' }),
      getBridge: () =>
        ({
          stats: () => ({ source: 'cloud' }),
          terminalBusy: () => busy,
          transcribeFor: async (_device: string, pcm: Buffer) => transcribeFor(pcm)
        }) as unknown as never
    })
  }

  it('识别成功后原样返回文本，并带上耗时', async () => {
    const result = await withBridge(() => '打开数学作业').transcribe({
      wavBase64: buildWav(loudPcm(), 16_000).toString('base64')
    })
    expect(result.ok).toBe(true)
    expect(result.transcript).toBe('打开数学作业')
    expect(typeof result.ms).toBe('number')
  })

  it('识别结果为空时按没听到声音处理', async () => {
    const result = await withBridge(() => '   ').transcribe({
      wavBase64: buildWav(loudPcm(), 16_000).toString('base64')
    })
    expect(result).toMatchObject({ ok: false, code: 'NoSpeech' })
  })

  it('识别抛错时返回 AsrFailed，不向外抛', async () => {
    const result = await withBridge(() => {
      throw new Error('asr down')
    }).transcribe({ wavBase64: buildWav(loudPcm(), 16_000).toString('base64') })
    expect(result).toMatchObject({ ok: false, code: 'AsrFailed' })
  })

  it('没配语音桥时返回 NotConfigured', async () => {
    const result = await createSproutTurn({
      getData: () => null,
      tts: async () => ({ wav: buildWav(Buffer.alloc(480), 24_000), provider: 'sherpa' }),
      getBridge: () => null
    }).transcribe({ wavBase64: buildWav(loudPcm(), 16_000).toString('base64') })
    expect(result).toMatchObject({ ok: false, code: 'NotConfigured' })
  })

  it('录音太短或全程静音时不送识别', async () => {
    const calls: string[] = []
    const short = await withBridge((pcm) => {
      calls.push(`${pcm.length}`)
      return '不该到这里'
    }).transcribe({ wavBase64: buildWav(loudPcm(0.2), 16_000).toString('base64') })
    expect(short).toMatchObject({ ok: false, code: 'TooShort' })

    const silent = await withBridge(() => '不该到这里').transcribe({
      wavBase64: buildWav(Buffer.alloc(16_000 * 2), 16_000).toString('base64')
    })
    expect(silent).toMatchObject({ ok: false, code: 'NoSpeech' })
    expect(calls).toHaveLength(0)
  })

  it('终端占着麦克风时不抢麦', async () => {
    const result = await withBridge(() => '打开数学作业', true).transcribe({
      wavBase64: buildWav(loudPcm(), 16_000).toString('base64')
    })
    expect(result).toMatchObject({ ok: false, code: 'TerminalBusy' })
  })
})

describe('sprout.speak 统一 TTS 入口', () => {
  it('成功时用注入的 speech.tts，并按 24k 请求合成', async () => {
    const calls: Array<{ text: string; sampleRate: number }> = []
    const result = await turn(async (input) => {
      calls.push(input)
      return { wav: buildWav(Buffer.alloc(480), input.sampleRate), provider: 'sherpa' }
    }).speak({ text: '开始啦' })
    expect(result.ok).toBe(true)
    expect(result.source).toBe('local')
    expect(result.wavBase64).toBeTruthy()
    expect(calls).toEqual([{ text: '开始啦', sampleRate: 24_000 }])
  })

  it('云端 provider 的 source 仍是 cloud', async () => {
    const result = await turn(async (input) => ({
      wav: buildWav(Buffer.alloc(480), input.sampleRate),
      provider: 'cloud'
    })).speak({ text: '开始啦' })
    expect(result).toMatchObject({ ok: true, source: 'cloud' })
  })

  it('全链失败就返回 SynthFailed，不再直连系统语音兜底', async () => {
    const result = await turn(async () => {
      throw new Error('没有可用的语音合成')
    }).speak({ text: '开始啦' })
    expect(result).toMatchObject({ ok: false, code: 'SynthFailed' })
    expect(result.wavBase64).toBeUndefined()
  })
})

describe('sprout.chat 文本一轮', () => {
  it('空文本直接判坏请求，不进模型', async () => {
    const result = await turn(async () => ({ wav: Buffer.alloc(0), provider: 'sherpa' })).chat({ text: '   ' })
    expect(result).toMatchObject({ ok: false, code: 'Empty' })
  })

  it('无模型配置时回本地兜底话术，不抛错', async () => {
    const result = await turn(async () => ({ wav: Buffer.alloc(0), provider: 'sherpa' })).chat({
      text: '给我讲个故事吧'
    })
    expect(result.ok).toBe(true)
    expect(result.kind).toBe('answer')
    expect(result.reply).toBeTruthy()
  })

  it('退出指令本地直答，不依赖模型', async () => {
    const result = await turn(async () => ({ wav: Buffer.alloc(0), provider: 'sherpa' })).chat({
      text: '退出'
    })
    expect(result.ok).toBe(true)
    expect(result.reply).toContain('安静')
  })
})

describe('normalizeHistory 对话历史归一化', () => {
  it('非数组 / 空输入返回空数组', () => {
    expect(normalizeHistory(undefined)).toEqual([])
    expect(normalizeHistory(null)).toEqual([])
    expect(normalizeHistory('not-an-array')).toEqual([])
  })

  it('过滤非法角色与空文本，只保留 user/assistant 非空内容', () => {
    const history = [
      { role: 'system', content: '系统指令不应进历史' },
      { role: 'user', content: '我今天读了书' },
      { role: 'assistant', content: '真棒' },
      { role: 'user', content: '   ' },
      { role: 'bot', content: '未知角色' },
      null
    ]
    expect(normalizeHistory(history)).toEqual([
      { role: 'user', content: '我今天读了书' },
      { role: 'assistant', content: '真棒' }
    ])
  })

  it('最多保留最近 8 条，内容截断到 500 字', () => {
    const history = Array.from({ length: 12 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `第${i}条`
    }))
    const normalized = normalizeHistory(history)
    expect(normalized).toHaveLength(8)
    expect(normalized[0].content).toBe('第4条')

    const long = normalizeHistory([
      { role: 'user', content: '字'.repeat(600) }
    ])
    expect(long[0].content).toHaveLength(500)
  })
})
