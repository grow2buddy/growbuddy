/**
 * 背诵 / 说话时的实时音量口径（桌面端与手机端共用）。
 *
 * 只做「这一段声音听起来算小、算正常还是算爆」的判断和文案，
 * 真正的电平由 WavRecorder 每块 PCM 算好（levelFromRms）。
 */

export type ReciteMeterTone = 'quiet' | 'good' | 'loud'

/** 音量条格数：格子太细看不清，太多又显得吵 */
export const RECITE_METER_BARS = 20

/** 低于这个音量算「太小」，高于这个峰值算「快爆音」 */
export const RECITE_METER_QUIET = 0.1
export const RECITE_METER_LOUD = 0.9

export function reciteMeterTone(level: number, peak: number): ReciteMeterTone {
  const safeLevel = Number.isFinite(level) ? level : 0
  const safePeak = Number.isFinite(peak) ? peak : 0
  if (safePeak >= RECITE_METER_LOUD) return 'loud'
  if (safeLevel < RECITE_METER_QUIET) return 'quiet'
  return 'good'
}

/** 亮起来的格子数（0 ~ bars） */
export function reciteMeterLit(level: number, bars = RECITE_METER_BARS): number {
  const safe = Number.isFinite(level) ? Math.max(0, Math.min(1, level)) : 0
  return Math.round(safe * bars)
}

export function reciteMeterLabel(tone: ReciteMeterTone, compact = false): string {
  if (tone === 'loud') return compact ? '离远一点' : '有点爆音，离麦克风远一点'
  if (tone === 'quiet') return compact ? '再大声点' : '声音有点小，再大声一点'
  return compact ? '刚好' : '声音刚好，接着背'
}
