import { describe, expect, it } from 'vitest'
import {
  SpeechError,
  decodeWav,
  encodeWav,
  normalizeVoiceTtsSettings,
  pcm16FromFloat,
  preferredTtsProvider,
  resolveTtsChain,
  textHash,
  ttsCacheKey
} from './provider'

function tone(samples = 320, rate = 16_000): { pcm: Uint8Array; sampleRate: number } {
  const floats = new Float32Array(samples)
  for (let i = 0; i < samples; i += 1) floats[i] = Math.sin((i / samples) * Math.PI * 2) * 0.4
  return { pcm: pcm16FromFloat(floats), sampleRate: rate }
}

describe('语音合成配置', () => {
  it('默认链路是 cache → cloud → sherpa → system-sapi', () => {
    const settings = normalizeVoiceTtsSettings(undefined)
    expect(settings.chain).toEqual(['cache', 'cloud', 'sherpa', 'system-sapi'])
    expect(settings.speed).toBe(1)
  })

  it('脏值被丢弃、重复步骤只留一次、语速收敛到 0.5–2', () => {
    const settings = normalizeVoiceTtsSettings({
      chain: ['cache', 'edge', 'sherpa', 'sherpa', 42],
      speed: 9,
      modelId: '  demo  ',
      modelManifestUrl: ' https://example.com/m.json '
    })
    expect(settings.chain).toEqual(['cache', 'sherpa'])
    expect(settings.speed).toBe(1)
    expect(settings.modelId).toBe('demo')
    expect(settings.modelManifestUrl).toBe('https://example.com/m.json')
  })

  it('用户把链路删空时保持为空，交给调用方报错而不是偷偷补默认值', () => {
    expect(normalizeVoiceTtsSettings({ chain: [] }).chain).toEqual([])
  })

  it('链路只剩旧值 edge / 只有 cache 时回落默认链，不再一路空到 NotConfigured', () => {
    expect(normalizeVoiceTtsSettings({ chain: ['edge'] }).chain).toEqual([
      'cache',
      'cloud',
      'sherpa',
      'system-sapi'
    ])
    expect(normalizeVoiceTtsSettings({ chain: ['cache', 'edge'] }).chain).toEqual([
      'cache',
      'cloud',
      'sherpa',
      'system-sapi'
    ])
  })

  it('合成引擎把对应 provider 提到 cache 之后', () => {
    expect(preferredTtsProvider('sherpa')).toBe('sherpa')
    expect(preferredTtsProvider('sapi')).toBe('system-sapi')
    expect(preferredTtsProvider('auto')).toBeNull()
    expect(resolveTtsChain(['cache', 'cloud', 'sherpa', 'system-sapi'], 'sherpa')).toEqual([
      'cache',
      'sherpa',
      'cloud',
      'system-sapi'
    ])
    expect(resolveTtsChain(['cloud', 'sherpa'], 'sapi')).toEqual(['cloud', 'sherpa'])
  })
})

describe('缓存 key', () => {
  it('包含 provider / modelId / voice / speed / sampleRate / textHash', () => {
    const key = ttsCacheKey({
      provider: 'sherpa',
      modelId: 'zh-huayan',
      voice: '3',
      speed: 1.25,
      sampleRate: 24_000,
      text: '打卡成功'
    })
    const parts = key.split('|')
    expect(parts).toHaveLength(6)
    expect(parts.slice(0, 5)).toEqual(['sherpa', 'zh-huayan', '3', '1.25', '24000'])
    expect(parts[5]).toBe(textHash('打卡成功'))
  })

  it('换引擎、换音色、换采样率都不能串音', () => {
    const base = { text: '打卡成功', sampleRate: 24_000, voice: '1', speed: 1 }
    const keys = new Set([
      ttsCacheKey({ ...base, provider: 'cloud' }),
      ttsCacheKey({ ...base, provider: 'sherpa' }),
      ttsCacheKey({ ...base, provider: 'cloud', voice: '2' }),
      ttsCacheKey({ ...base, provider: 'cloud', sampleRate: 16_000 }),
      ttsCacheKey({ ...base, provider: 'cloud', speed: 1.2 })
    ])
    expect(keys.size).toBe(5)
  })

  it('只差空白时视为同一句话', () => {
    expect(textHash('  打卡   成功 ')).toBe(textHash('打卡 成功'))
  })
})

describe('PCM / WAV 边界', () => {
  it('编码后解码采样率与 PCM 不变', () => {
    const audio = tone(480, 24_000)
    const decoded = decodeWav(encodeWav(audio))
    expect(decoded.sampleRate).toBe(24_000)
    expect(Array.from(decoded.pcm)).toEqual(Array.from(audio.pcm))
  })

  it('不是 WAV 时报 BadAudio', () => {
    expect(() => decodeWav(new Uint8Array([1, 2, 3]))).toThrow(SpeechError)
    try {
      decodeWav(new Uint8Array(60))
    } catch (error) {
      expect((error as SpeechError).code).toBe('BadAudio')
    }
  })
})
