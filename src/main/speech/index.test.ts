import { describe, expect, it } from 'vitest'
import type { AppData } from '../../shared/types'
import {
  SpeechError,
  decodeWav,
  pcm16FromFloat,
  type SpeechCapabilities,
  type TtsChainStep,
  type TtsProvider,
  type TtsProviderId
} from '../../shared/speech/provider'
import { createSpeechService } from './index'
import type { TtsModelStore } from './models'

function data(chain: TtsChainStep[], engine: 'auto' | 'sherpa' | 'sapi' = 'auto'): AppData {
  return {
    settings: {
      hardware: { terminal: { voice: { provider: engine } } },
      voice: { tts: { chain, speed: 1, modelId: '', modelManifestUrl: '' } }
    }
  } as unknown as AppData
}

function pcm(samples: number): Uint8Array {
  const floats = new Float32Array(samples)
  for (let i = 0; i < samples; i += 1) floats[i] = Math.sin((i / samples) * Math.PI * 4) * 0.5
  return pcm16FromFloat(floats)
}

const capabilities: SpeechCapabilities = {
  tts: true,
  asr: false,
  voiceprint: false,
  eval: false,
  onDevice: true,
  sampleRates: [16_000, 24_000]
}

function provider(
  id: TtsProviderId,
  synthesize: TtsProvider['synthesize']
): TtsProvider {
  return { id, label: id, capabilities: () => capabilities, synthesize }
}

function models(): TtsModelStore {
  return {
    installed: async () => null,
    ensure: async () => {
      throw new SpeechError('NotConfigured', '测试里不下载语音包', false)
    },
    status: async () => null,
    modelDir: () => '/tmp/tts'
  }
}

function build(options: {
  chain: TtsChainStep[]
  engine?: 'auto' | 'sherpa' | 'sapi'
  providers?: Partial<Record<TtsProviderId, TtsProvider>>
  platform?: NodeJS.Platform
}) {
  const snapshot = data(options.chain, options.engine)
  return {
    snapshot,
    service: createSpeechService({
      getData: () => snapshot,
      getEndpoint: () => null,
      modelsDir: '/tmp/tts',
      models: models(),
      providers: options.providers,
      platform: options.platform ?? 'linux'
    })
  }
}

describe('统一 TTS 路由', () => {
  it('云端/离线都不可用时按链路落到系统语音，并输出 24k', async () => {
    let sapiCalls = 0
    const { service } = build({
      chain: ['cache', 'cloud', 'sherpa', 'system-sapi'],
      providers: {
        cloud: provider('cloud', async () => {
          throw new SpeechError('NotConfigured', '没登录云端')
        }),
        sherpa: provider('sherpa', async () => {
          throw new SpeechError('Unavailable', '没有语音包')
        }),
        'system-sapi': provider('system-sapi', async () => {
          sapiCalls += 1
          // 故意返回 16k，路由必须自己转成调用方要的 24k
          return { pcm: pcm(320), sampleRate: 16_000, provider: 'system-sapi' }
        })
      }
    })
    const spoken = await service.speak('打卡成功', { sampleRate: 24_000 })
    expect(spoken.provider).toBe('system-sapi')
    expect(sapiCalls).toBe(1)
    expect(decodeWav(spoken.wav).sampleRate).toBe(24_000)
  })

  it('第二次同样的请求命中缓存，不再调 provider', async () => {
    let calls = 0
    const { service } = build({
      chain: ['cache', 'system-sapi'],
      providers: {
        'system-sapi': provider('system-sapi', async () => {
          calls += 1
          return { pcm: pcm(160), sampleRate: 24_000, provider: 'system-sapi' }
        })
      }
    })
    const first = await service.speak('打卡成功', { sampleRate: 24_000 })
    const second = await service.speak('打卡成功', { sampleRate: 24_000 })
    expect(calls).toBe(1)
    expect(service.cacheStats().hits).toBeGreaterThanOrEqual(1)
    // 命中缓存后 WAV 头仍是 24k，不能掉回 TtsCache 的 16k 默认值
    expect(decodeWav(first.wav).sampleRate).toBe(24_000)
    expect(decodeWav(second.wav).sampleRate).toBe(24_000)
    // PCM 长度一致，命中不会把时长放大
    expect(decodeWav(second.wav).pcm.length).toBe(decodeWav(first.wav).pcm.length)
  })

  it('切引擎后不会命中上一个引擎的缓存（不串音）', async () => {
    const outputs: TtsProviderId[] = []
    const { service, snapshot } = build({
      chain: ['cache', 'cloud', 'system-sapi'],
      providers: {
        cloud: provider('cloud', async () => {
          outputs.push('cloud')
          return { pcm: pcm(200), sampleRate: 24_000, provider: 'cloud' }
        }),
        'system-sapi': provider('system-sapi', async () => {
          outputs.push('system-sapi')
          return { pcm: pcm(500), sampleRate: 24_000, provider: 'system-sapi' }
        })
      }
    })
    const first = await service.speak('打卡成功', { sampleRate: 24_000 })
    // 同一份数据把引擎切到系统语音，链路会重排成 cache → sapi → cloud
    ;(snapshot.settings.hardware.terminal.voice as { provider: string }).provider = 'sapi'
    const second = await service.speak('打卡成功', { sampleRate: 24_000 })
    expect(first.provider).toBe('cloud')
    expect(second.provider).toBe('system-sapi')
    expect(outputs).toEqual(['cloud', 'system-sapi'])
    expect(decodeWav(second.wav).pcm.length).not.toBe(decodeWav(first.wav).pcm.length)
  })

  it('链路删空时报 NotConfigured，而不是偷偷补默认值', async () => {
    const { service } = build({ chain: [] })
    await expect(service.speak('打卡成功')).rejects.toMatchObject({ code: 'NotConfigured' })
  })

  it('所有引擎都不可用时给 NotConfigured，并说明每一条原因', async () => {
    const { service } = build({
      chain: ['cloud', 'sherpa'],
      providers: {
        cloud: provider('cloud', async () => {
          throw new SpeechError('NotConfigured', '没登录云端')
        }),
        sherpa: provider('sherpa', async () => {
          throw new SpeechError('Unavailable', '没有语音包')
        })
      }
    })
    try {
      await service.speak('打卡成功')
      throw new Error('应该失败')
    } catch (error) {
      expect(error).toBeInstanceOf(SpeechError)
      expect((error as SpeechError).code).toBe('NotConfigured')
      expect((error as SpeechError).message).toContain('没登录云端')
      expect((error as SpeechError).message).toContain('没有语音包')
    }
  })

  it('status 报告链路、偏好引擎与语音包状态', async () => {
    const { service } = build({
      chain: ['cache', 'cloud', 'sherpa', 'system-sapi'],
      engine: 'sherpa'
    })
    const status = await service.status()
    expect(status.chain).toEqual(['cache', 'sherpa', 'cloud', 'system-sapi'])
    expect(status.preferred).toBe('sherpa')
    expect(status.providers.map((item) => item.id)).toEqual(['cloud', 'sherpa', 'system-sapi'])
    expect(status.providers.find((item) => item.id === 'system-sapi')?.available).toBe(false)
  })
})
