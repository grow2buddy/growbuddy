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
