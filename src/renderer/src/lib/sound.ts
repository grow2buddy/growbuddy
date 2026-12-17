let audioContext: AudioContext | null = null

function getContext(): AudioContext | null {
  try {
    if (!audioContext) {
      audioContext = new AudioContext()
    }
    if (audioContext.state === 'suspended') {
      void audioContext.resume()
    }
    return audioContext
  } catch {
    return null
  }
}

function playTone(freq: number, startOffset: number, duration: number, volume = 0.07): void {
  const ctx = getContext()
  if (!ctx) return
  const oscillator = ctx.createOscillator()
  const gain = ctx.createGain()
  const start = ctx.currentTime + startOffset
  oscillator.type = 'sine'
  oscillator.frequency.setValueAtTime(freq, start)
  gain.gain.setValueAtTime(0.0001, start)
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
  oscillator.connect(gain)
  gain.connect(ctx.destination)
  oscillator.start(start)
  oscillator.stop(start + duration + 0.05)
}

export function playCheckinSound(hasBadge = false): void {
  if (hasBadge) {
    playTone(523.25, 0, 0.18)
    playTone(659.25, 0.12, 0.18)
    playTone(783.99, 0.24, 0.22)
    playTone(1046.5, 0.38, 0.4, 0.08)
    return
  }
  playTone(659.25, 0, 0.14)
  playTone(987.77, 0.1, 0.22)
}

export function playErrorSound(): void {
  playTone(220, 0, 0.16, 0.05)
  playTone(174.61, 0.14, 0.24, 0.05)
}

/** 屏幕时间快结束的轻提示 */
export function playTimerWarningSound(): void {
  playTone(880, 0, 0.12, 0.05)
  playTone(880, 0.18, 0.16, 0.05)
}

/** 屏幕时间到点的提醒音 */
export function playTimerEndSound(): void {
  playTone(783.99, 0, 0.2)
  playTone(659.25, 0.2, 0.2)
  playTone(523.25, 0.4, 0.4)
}

/**
 * 到点打卡提醒：小爱播报没送达时的本地兜底。
 * 比计时提醒更长、更亮，保证在客厅另一头也能听出来是在叫人。
 */
export function playReminderSound(): void {
  playTone(987.77, 0, 0.16, 0.09)
  playTone(987.77, 0.22, 0.16, 0.09)
  playTone(783.99, 0.44, 0.18, 0.09)
  playTone(659.25, 0.66, 0.34, 0.09)
}

/** 小芽的四种小声音：都很轻，不抢界面里的其他音效 */
export function playSproutSound(name: 'pop' | 'cheer' | 'sad' | 'wake'): void {
  switch (name) {
    case 'pop':
      playTone(880, 0, 0.08, 0.035)
      playTone(1174.66, 0.05, 0.1, 0.03)
      break
    case 'wake':
      playTone(523.25, 0, 0.1, 0.04)
      playTone(783.99, 0.09, 0.14, 0.04)
      playTone(1046.5, 0.2, 0.16, 0.035)
      break
    case 'cheer':
      playTone(659.25, 0, 0.1, 0.05)
      playTone(783.99, 0.09, 0.1, 0.05)
      playTone(987.77, 0.18, 0.16, 0.045)
      playTone(1318.51, 0.3, 0.22, 0.04)
      break
    default:
      playTone(392, 0, 0.12, 0.04)
      playTone(311.13, 0.1, 0.2, 0.04)
      break
  }
}

/** 史诗关卡：拼对、连对时的轻快提示 */
export function playEpicSuccessSound(): void {  playTone(587.33, 0, 0.12)
  playTone(880, 0.1, 0.2)
}

/** 史诗关卡：每放对一块的轻点反馈，不抢通关音效 */
export function playEpicPlaceSound(): void {
  playTone(783.99, 0, 0.07, 0.045)
  playTone(1046.5, 0.06, 0.11, 0.04)
}

/** 史诗关卡：还没拼对时的柔和回落，不是报错音 */
export function playEpicRetrySound(): void {
  playTone(349.23, 0, 0.12, 0.05)
  playTone(293.66, 0.12, 0.18, 0.05)
}

/* ---------- 古诗词包：素材音效，加载失败回退合成音 ---------- */

const poemSoundFiles: Record<string, string> = {}
let poemSoundFailed = false

function playPoemSound(file: string, fallback: () => void): void {
  if (poemSoundFailed) {
    fallback()
    return
  }
  let url = poemSoundFiles[file]
  if (!url) {
    const api = typeof window !== 'undefined' ? window.babyAPI : undefined
    url = api
      ? `app-poetry://assets/sounds/${file}`
      : new URL(`/poetry/sounds/${file}`, window.location.origin).href
    poemSoundFiles[file] = url
  }
  try {
    const audio = new Audio(url)
    audio.volume = 0.6
    const fallBackOnce = () => {
      poemSoundFailed = true
      fallback()
    }
    audio.addEventListener('error', fallBackOnce, { once: true })
    void audio.play().catch(fallBackOnce)
  } catch {
    poemSoundFailed = true
    fallback()
  }
}

/** 古诗词：放对一句/连对一组 */
export function playPoemPlaceSound(): void {
  playPoemSound('correct.wav', playEpicPlaceSound)
}

/** 古诗词：还没配对/放对 */
export function playPoemRetrySound(): void {
  playPoemSound('wrong.wav', playEpicRetrySound)
}

/** 古诗词：通关庆祝 */
export function playPoemWinSound(): void {
  playPoemSound('win.wav', playEpicSuccessSound)
}

/* ---------- 古诗词朗读音频：同一时刻只播放一段，支持取消与回退 TTS ---------- */

let activeReciteAudio: HTMLAudioElement | null = null

/** 停止当前正在播放的诗词真人朗读音频与系统语音 */
export function stopPoetryAudio(): void {
  if (activeReciteAudio) {
    try {
      activeReciteAudio.pause()
      activeReciteAudio.currentTime = 0
    } catch {
      /* 忽略停止异常 */
    }
    activeReciteAudio = null
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel()
  }
}

/**
 * 播放一段诗词朗读 MP3，播完返回 true，加载/播放失败返回 false（供调用方回退 TTS）。
 * 外部调用 stopPoetryAudio() 时也会立即结束并返回 true。
 */
export function playPoetryAudio(url: string, options: { rate?: number } = {}): Promise<boolean> {
  if (typeof window === 'undefined' || typeof Audio === 'undefined' || !url) {
    return Promise.resolve(false)
  }
  stopPoetryAudio()
  return new Promise<boolean>((resolve) => {
    let settled = false
    const done = (ok: boolean) => {
      if (settled) return
      settled = true
      if (activeReciteAudio === audio) activeReciteAudio = null
      resolve(ok)
    }
    let audio: HTMLAudioElement
    try {
      const href = /^app-poetry:\/\//.test(url)
        ? url
        : new URL(url, window.location.origin).href
      audio = new Audio(href)
      audio.playbackRate = Math.min(1.4, Math.max(0.6, options.rate ?? 1))
    } catch {
      resolve(false)
      return
    }
    activeReciteAudio = audio
    audio.addEventListener('ended', () => done(true), { once: true })
    audio.addEventListener('pause', () => done(true), { once: true })
    audio.addEventListener('error', () => done(false), { once: true })
    void audio.play().catch(() => done(false))
  })
}

export interface SpeakOptions {
  rate?: number
  lang?: string
  onEnd?: () => void
}

/** 系统语音朗读：离线可用，缺语音包时静默失败 */
export function speak(text: string, options: SpeakOptions = {}): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  const synth = window.speechSynthesis
  if (!text.trim()) return false
  try {
    synth.cancel()
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = options.lang ?? 'zh-CN'
    utterance.rate = Math.min(1.4, Math.max(0.6, options.rate ?? 0.9))
    if (options.onEnd) utterance.onend = () => options.onEnd?.()
    synth.speak(utterance)
    return true
  } catch {
    return false
  }
}

/** 是否有可用的中文语音包 */
export function hasChineseVoice(): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false
  try {
    return window.speechSynthesis.getVoices().some((voice) => voice.lang.toLowerCase().startsWith('zh'))
  } catch {
    return false
  }
}
