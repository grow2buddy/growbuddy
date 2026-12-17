import { describe, expect, it } from 'vitest'
import {
  SpeechError,
  encodeWav,
  pcm16FromFloat,
  type VoiceTtsSettings
} from '../../shared/speech/provider'
import { createSherpaTtsProvider } from './sherpaTts'
import { createSystemSapiTtsProvider } from './systemSapi'
import type { InstalledModel, TtsModelStore } from './models'

function settings(modelId = 'demo'): VoiceTtsSettings {
  return { chain: ['cache', 'sherpa'], speed: 1, modelId, modelManifestUrl: '' }
}

function store(): TtsModelStore {
  const installed: InstalledModel = {
    dir: '/tmp/tts/demo',
    manifest: {
      id: 'demo',
      name: '演示',
      version: '1',
      license: 'MIT',
      source: 'https://example.com',
      files: [],
      config: { model: 'model.onnx', tokens: 'tokens.txt' }
    }
  }
  return {
    installed: async () => installed,
    ensure: async () => installed,
    status: async () => null,
    modelDir: () => '/tmp/tts/demo'
  }
}

describe('sherpa 离线语音 provider', () => {
  it('没选语音包时直接 NotConfigured，交给链路回落云端', async () => {
    const provider = createSherpaTtsProvider({
      models: store(),
      getSettings: () => settings('')
    })
    await expect(provider.synthesize({ text: '你好', sampleRate: 24_000 })).rejects.toMatchObject({
      code: 'NotConfigured'
    })
  })

  it('把 Float32 输出转成 PCM16 并重采样到调用方要的采样率', async () => {
    const provider = createSherpaTtsProvider({
      models: store(),
      getSettings: () => settings(),
      loadModel: async () => ({
        generate: () => ({
          samples: Float32Array.from({ length: 220 }, (_, i) => Math.sin(i / 10) * 0.5),
          sampleRate: 22_050
        })
      })
    })
    const result = await provider.synthesize({ text: '你好', sampleRate: 24_000, voice: '2' })
    expect(result.provider).toBe('sherpa')
    expect(result.sampleRate).toBe(24_000)
    expect(result.pcm.length).toBeGreaterThan(200)
    expect(result.modelId).toBe('demo')
  })

  it('模型加载失败时报 Unavailable，且不会崩掉调用方', async () => {
    const provider = createSherpaTtsProvider({
      models: store(),
      getSettings: () => settings(),
      loadModel: async () => {
        throw new Error('原生模块加载失败')
      }
    })
    await expect(provider.synthesize({ text: '你好', sampleRate: 24_000 })).rejects.toBeInstanceOf(
      SpeechError
    )
  })
})

describe('系统语音 provider', () => {
  it('非 Windows 直接 Unavailable', async () => {
    const provider = createSystemSapiTtsProvider({ platform: 'darwin' })
    await expect(provider.synthesize({ text: '你好', sampleRate: 24_000 })).rejects.toMatchObject({
      code: 'Unavailable'
    })
  })

  it('Windows 下把 24k WAV 解成 PCM 并按目标采样率输出', async () => {
    const wav = Buffer.from(
      encodeWav({
        pcm: pcm16FromFloat(Float32Array.from({ length: 480 }, (_, i) => Math.sin(i / 8) * 0.3)),
        sampleRate: 24_000
      })
    )
    const provider = createSystemSapiTtsProvider({
      platform: 'win32',
      synth: async () => wav
    })
    const result = await provider.synthesize({ text: '你好', sampleRate: 16_000 })
    expect(result.provider).toBe('system-sapi')
    expect(result.sampleRate).toBe(16_000)
    expect(result.pcm.length).toBeLessThan(wav.length)
  })
})
