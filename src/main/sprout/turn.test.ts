import { describe, expect, it, vi } from 'vitest'

// turn.ts 只通过 '../ai' 依赖 electron；语音链路测试不需要模型配置
vi.mock('../ai', () => ({
  hasUsableAiProvider: () => false,
  requestAiChat: async () => ({ ok: false })
}))

import { createSproutTurn } from './turn'
import { buildWav } from '../voicebridge/audio'

function turn(tts: (input: { text: string; sampleRate: number }) => Promise<{ wav: Buffer; provider: string }>) {
  return createSproutTurn({
    getData: () => null,
    tts,
    // 单测不挂语音桥：证明合成完全不依赖 bridge 旁路
    getBridge: () => null
  })
}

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
