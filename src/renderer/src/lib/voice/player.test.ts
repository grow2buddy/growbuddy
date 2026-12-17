import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { voiceTextHash } from '@shared/voice'

/**
 * 播放器行为测试：不依赖真实浏览器，用假 Audio + 假 localStorage 跑通
 * 「命中就播 / 没命中静默 / 闸门拦住 / 连续播放按顺序 / 中途能打断」。
 */

const SPROUT_TEXT = '我在呢。'
const DOG_TEXT = '汪！我好了。'

function makeIndex() {
  return {
    version: 1,
    generatedAt: '2026-12-17T10:00:00+08:00',
    format: { codec: 'mp3', bitrate: 48000, sampleRate: 24000, channels: 1 },
    voices: {},
    entries: [
      {
        id: 'sprout.tap.0',
        role: 'sprout',
        text: SPROUT_TEXT,
        textHash: voiceTextHash(SPROUT_TEXT),
        file: 'sprout/a.mp3',
        ms: 5
      },
      {
        id: 'pet.dog.pet.0',
        role: 'dog',
        text: DOG_TEXT,
        textHash: voiceTextHash(DOG_TEXT),
        file: 'dog/b.mp3',
        ms: 5
      }
    ]
  }
}

class FakeAudio {
  static instances: FakeAudio[] = []
  src: string
  volume = 1
  currentTime = 0
  paused = true
  onended: (() => void) | null = null
  onerror: (() => void) | null = null
  constructor(src: string) {
    this.src = src
    FakeAudio.instances.push(this)
  }
  play() {
    this.paused = false
    return Promise.resolve()
  }
  pause() {
    this.paused = true
  }
}

function installEnv() {
  const store = new Map<string, string>()
  const win = {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
      removeItem: (key: string) => void store.delete(key)
    },
    setTimeout: (fn: () => void, ms?: number) => setTimeout(fn, ms) as unknown as number,
    clearTimeout: (id: number) => clearTimeout(id as unknown as NodeJS.Timeout)
  }
  ;(globalThis as unknown as { window: unknown }).window = win
  ;(globalThis as unknown as { Audio: unknown }).Audio = FakeAudio
  ;(globalThis as unknown as { fetch: unknown }).fetch = async () => ({
    ok: true,
    json: async () => makeIndex()
  })
  return win
}

describe('语音播放器', () => {
  let heard: { role: string; text: string }[]

  beforeEach(() => {
    vi.resetModules()
    FakeAudio.instances = []
    heard = []
    installEnv()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('命中就播，并上报"听过"', async () => {
    const { voicePlayer, setVoiceHeardSink } = await import('./index')
    setVoiceHeardSink((role, text) => heard.push({ role, text }))
    const result = await voicePlayer.speak(SPROUT_TEXT, { role: 'sprout' })
    expect(result).toBe('played')
    expect(FakeAudio.instances.at(-1)?.src).toContain('voice/sprout/a.mp3')
    expect(heard).toEqual([{ role: 'sprout', text: SPROUT_TEXT }])
  })

  it('没有这条音频就静默，不抛错', async () => {
    const { voicePlayer } = await import('./index')
    expect(await voicePlayer.speak('这句没烘过', { role: 'sprout' })).toBe('missing')
    expect(FakeAudio.instances.length).toBe(0)
  })

  it('静音 / 角色开关关掉时被闸门拦住', async () => {
    const { voicePlayer } = await import('./index')
    expect(await voicePlayer.speak(SPROUT_TEXT, { role: 'sprout', muted: true })).toBe('blocked')
    expect(await voicePlayer.speak(SPROUT_TEXT, { role: 'sprout', enabled: false })).toBe('blocked')
    expect(FakeAudio.instances.length).toBe(0)
  })

  it('连续播放按顺序一句一句来', async () => {
    const { speakSequence } = await import('./index')
    const result = await speakSequence(
      [
        { role: 'sprout', text: SPROUT_TEXT },
        { role: 'dog', text: DOG_TEXT }
      ],
      { id: 'theater.test', gapMs: 0, priority: 3, enabled: true, muted: false, quiet: false, busy: false }
    )
    expect(result).toBe('played')
    expect(FakeAudio.instances.map((audio) => audio.src)).toEqual([
      expect.stringContaining('sprout/a.mp3'),
      expect.stringContaining('dog/b.mp3')
    ])
  })

  it('中途 stopSequence 立刻收手，不再念下一句', async () => {
    const { speakSequence, stopSequence } = await import('./index')
    const running = speakSequence(
      [
        { role: 'sprout', text: SPROUT_TEXT },
        { role: 'dog', text: DOG_TEXT }
      ],
      { id: 'theater.stop', gapMs: 0, priority: 3, enabled: true, muted: false, quiet: false, busy: false }
    )
    await new Promise((done) => setTimeout(done, 80))
    stopSequence()
    expect(await running).toBe('blocked')
    expect(FakeAudio.instances.length).toBe(1)
  })
})
