import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import { SpeechError, encodeWav, decodeWav, pcm16FromFloat } from '../../shared/speech/provider'
import { previewVoice } from './preview'
import { createSpeechService, type SpokenWav } from './index'

function wav(sampleRate = 24_000): SpokenWav {
  const pcm = pcm16FromFloat(Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 8) * 0.3))
  return {
    wav: Buffer.from(encodeWav({ pcm, sampleRate })),
    provider: 'sherpa',
    sampleRate,
    modelId: 'demo'
  }
}

describe('voice:preview 试听入口', () => {
  it('成功时返回 24k WAV data URL 与真实来源', async () => {
    const calls: Array<{ text: string; sampleRate: number }> = []
    const result = await previewVoice(async (text, options) => {
      calls.push({ text, sampleRate: options.sampleRate })
      return wav(options.sampleRate)
    }, '开始啦')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(calls).toEqual([{ text: '开始啦', sampleRate: 24_000 }])
    expect(result.dataUrl.startsWith('data:audio/wav;base64,')).toBe(true)
    expect(result.provider).toBe('sherpa')
    expect(result.model).toBe('demo')
    expect(result.seconds).toBeGreaterThan(0)
    expect(decodeWav(Buffer.from(result.dataUrl.split(',')[1], 'base64')).sampleRate).toBe(24_000)
  })

  it('全链失败时返回 ok:false 和原因，不假装播报成功', async () => {
    const result = await previewVoice(async () => {
      throw new SpeechError('NotConfigured', '没有可用的语音合成')
    }, '开始啦')
    expect(result).toEqual({ ok: false, error: '没有可用的语音合成' })
  })

  it('空文案直接给出提示，不调用合成', async () => {
    let called = false
    const result = await previewVoice(async () => {
      called = true
      return wav()
    }, '  \u0000 ')
    expect(result).toEqual({ ok: false, error: '先写一句要试听的话' })
    expect(called).toBe(false)
  })

  it('连续两次试听命中缓存后仍是 24k，秒数不偏', async () => {
    const snapshot = {
      settings: {
        hardware: { terminal: { voice: { provider: 'auto' } } },
        voice: { tts: { chain: ['cache', 'sherpa'], speed: 1, modelId: '', modelManifestUrl: '' } }
      }
    } as unknown as AppData
    let calls = 0
    const service = createSpeechService({
      getData: () => snapshot,
      getEndpoint: () => null,
      modelsDir: '/tmp/tts',
      models: {
        installed: async () => null,
        ensure: async () => {
          throw new SpeechError('NotConfigured', '测试里不下载语音包', false)
        },
        status: async () => null,
        modelDir: () => '/tmp/tts'
      },
      platform: 'linux',
      providers: {
        sherpa: {
          id: 'sherpa',
          label: 'sherpa',
          capabilities: () => ({
            tts: true,
            asr: false,
            voiceprint: false,
            eval: false,
            onDevice: true,
            sampleRates: [24_000]
          }),
          synthesize: async () => {
            calls += 1
            // 0.5s 的 24k PCM
            const pcm = pcm16FromFloat(new Float32Array(12_000))
            return { pcm, sampleRate: 24_000, provider: 'sherpa' }
          }
        }
      }
    })
    const speak = (text: string, options: { sampleRate: number }) => service.speak(text, options)
    const first = await previewVoice(speak, '开始啦')
    const second = await previewVoice(speak, '开始啦')
    expect(first.ok && second.ok).toBe(true)
    if (!first.ok || !second.ok) return
    expect(calls).toBe(1)
    expect(service.cacheStats().hits).toBeGreaterThanOrEqual(1)
    expect(first.seconds).toBe(0.5)
    expect(second.seconds).toBe(first.seconds)
    expect(decodeWav(Buffer.from(second.dataUrl.split(',')[1], 'base64')).sampleRate).toBe(24_000)
  })
})
