import {
  buildVoiceLookup,
  canPlayVoice,
  emptyVoiceGateState,
  findVoiceEntry,
  markVoicePlayed,
  parseVoicePack,
  rollVoiceGateState,
  voiceEntryPath,
  type VoiceGateState,
  type VoicePackEntry,
  type VoicePackIndex,
  type VoicePriority,
  type VoiceRole,
  type VoiceVariant
} from '@shared/voice'
import { emitSproutTelemetry } from '@shared/sprout/telemetry'
import { markVoiceHeard } from './heard'

/**
 * 预合成语音的播放器。
 *
 * 只做三件事：读 `voice/index.json`、按文本查音频、单通道播放。
 * 该不该播由 `@shared/voice/gates` 判定，播放器不自己发明规则。
 *
 * 找不到音频、被浏览器拦自动播放、文件 404 —— 一律静默，气泡照常显示。
 */

const GATE_KEY = 'growbuddy-voice-gate'

/** 手机端 Capacitor 与桌面 file:// 都用相对路径，和 pets2d 的取图规则一致 */
function baseUrl(): string {
  const env = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env
  const base = env?.BASE_URL ?? '/'
  return base.endsWith('/') ? base : `${base}/`
}

function loadGateState(now: number): VoiceGateState {
  try {
    const raw = window.localStorage.getItem(GATE_KEY)
    if (!raw) return emptyVoiceGateState(now)
    const parsed = JSON.parse(raw) as VoiceGateState
    if (typeof parsed?.day !== 'string' || typeof parsed.plays !== 'number') {
      return emptyVoiceGateState(now)
    }
    return rollVoiceGateState(
      { day: parsed.day, plays: parsed.plays, lastAt: parsed.lastAt ?? 0, recent: parsed.recent ?? [] },
      now
    )
  } catch {
    return emptyVoiceGateState(now)
  }
}

function saveGateState(state: VoiceGateState): void {
  try {
    window.localStorage.setItem(GATE_KEY, JSON.stringify(state))
  } catch {
    // 存不下不影响本次播放
  }
}

export interface SpeakOptions {
  role: VoiceRole
  /** 成长变声 / 情绪变声档位；没有对应变体时自动退回基础版本 */
  variant?: VoiceVariant
  /** 稳定 ID，只用于去重与埋点 */
  id?: string
  priority?: VoicePriority
  /** 角色开关（家长端） */
  enabled?: boolean
  muted?: boolean
  quiet?: boolean
  busy?: boolean
  /** 0–1，缺省 0.9 */
  volume?: number
  /** 与音效错开：事件气泡晚 240ms 再开口 */
  delayMs?: number
  /** 家长端试听：绕过所有闸门、不计配额 */
  preview?: boolean
  /**
   * 绕过闸门但仍记账：小剧场、图鉴回听这类"用户已经明确点了一次"的连续播放，
   * 整体只过一次闸门，后续句不再逐句卡重复与间隔。
   */
  bypass?: boolean
}

export type VoiceSpeakResult = 'played' | 'blocked' | 'missing' | 'error'

class VoicePackPlayer {
  private index: VoicePackIndex | null = null
  private lookup: Map<string, VoicePackEntry> | null = null
  private loading: Promise<VoicePackIndex | null> | null = null
  private audio: HTMLAudioElement | null = null
  private timer: number | null = null
  private gate: VoiceGateState
  private needsGesture = false

  constructor() {
    this.gate = loadGateState(Date.now())
  }

  /** 索引读一次就缓存；读失败下次还会再试 */
  private async ensure(): Promise<VoicePackIndex | null> {
    if (this.index) return this.index
    if (!this.loading) {
      this.loading = (async () => {
        try {
          const response = await fetch(`${baseUrl()}voice/index.json`, { cache: 'force-cache' })
          if (!response.ok) return null
          const parsed = parseVoicePack(await response.json())
          if (!parsed) return null
          this.index = parsed
          this.lookup = buildVoiceLookup(parsed)
          return parsed
        } catch {
          return null
        } finally {
          this.loading = null
        }
      })()
    }
    return this.loading
  }

  /** 索引里有没有这句话；家长端试听前先问一下，避免点了没反应 */
  async has(text: string, role: VoiceRole, variant?: VoiceVariant): Promise<boolean> {
    const index = await this.ensure()
    if (!index) return false
    return Boolean(findVoiceEntry(index, { role, text, variant }, this.lookup ?? undefined))
  }

  /** 查一下会播哪一条（含时长）；小剧场按它算句间停顿 */
  async plan(text: string, role: VoiceRole, variant?: VoiceVariant): Promise<VoicePackEntry | null> {
    const index = await this.ensure()
    if (!index) return null
    return findVoiceEntry(index, { role, text, variant }, this.lookup ?? undefined)
  }

  async speak(text: string, options: SpeakOptions): Promise<VoiceSpeakResult> {
    const now = Date.now()
    const index = await this.ensure()
    if (!index) {
      this.lastBlock = 'missing'
      this.report('miss', options, 'index')
      return 'missing'
    }
    const entry = findVoiceEntry(
      index,
      { role: options.role, text, variant: options.variant },
      this.lookup ?? undefined
    )
    if (!entry) {
      this.lastBlock = 'missing'
      this.report('miss', options, 'entry')
      return 'missing'
    }

    if (!options.preview && !options.bypass) {
      const decision = canPlayVoice(this.gate, {
        now,
        id: options.id ?? entry.id,
        priority: options.priority ?? 2,
        enabled: options.enabled !== false,
        muted: Boolean(options.muted),
        quiet: Boolean(options.quiet),
        busy: Boolean(options.busy)
      })
      if (!decision.ok) {
        this.lastBlock = decision.reason ?? null
        this.report('blocked', options, decision.reason)
        return 'blocked'
      }
      this.lastBlock = null
      this.gate = markVoicePlayed(this.gate, {
        now,
        id: options.id ?? entry.id,
        priority: options.priority ?? 2,
        enabled: true,
        muted: false,
        quiet: false,
        busy: false
      })
      saveGateState(this.gate)
    }

    this.stop()
    const start = () => {
      const audio = new Audio(`${baseUrl()}${voiceEntryPath(entry)}`)
      audio.volume = Math.min(1, Math.max(0, options.volume ?? 0.9))
      this.audio = audio
      audio.onended = () => {
        if (this.audio === audio) this.audio = null
      }
      audio.onerror = () => {
        if (this.audio === audio) this.audio = null
        this.report('error', options, 'decode')
      }
      void audio.play().then(
        () => {
          this.report('play', options, entry.variant)
          // 播成功就算"听过"，图鉴据此点亮
          markVoiceHeard(entry.role, entry.text)
        },
        (error: unknown) => {
          const name = (error as Error)?.name
          if (name === 'NotAllowedError') this.needsGesture = true
          if (this.audio === audio) this.audio = null
          this.report('error', options, name === 'NotAllowedError' ? 'gesture' : 'play')
        }
      )
    }

    const delay = options.delayMs ?? 0
    if (delay > 0) {
      this.timer = window.setTimeout(() => {
        this.timer = null
        start()
      }, delay)
    } else {
      start()
    }
    return 'played'
  }

  stop(): void {
    this.epoch += 1
    if (this.timer !== null) {
      window.clearTimeout(this.timer)
      this.timer = null
    }
    if (this.audio) {
      try {
        this.audio.pause()
        this.audio.currentTime = 0
      } catch {
        // 已经卸载的音频忽略
      }
      this.audio = null
    }
  }

  /** 每次 stop 都会 +1：连续播放（小剧场）用它判断"孩子已经切走/点了别的" */
  private epoch = 0

  get currentEpoch(): number {
    return this.epoch
  }

  /** 第一次用户手势时调一次，手机 WebView 之后才允许出声 */
  unlock(): void {
    if (this.needsGesture) this.needsGesture = false
  }

  get playing(): boolean {
    return Boolean(this.audio && !this.audio.paused)
  }

  /** 最近一次被拦的原因（quiet/muted/disabled/busy），用于给孩子一句可读的提示 */
  private lastBlock: string | null = null

  get lastBlockReason(): string | null {
    return this.lastBlock
  }

  private report(
    result: 'play' | 'miss' | 'blocked' | 'error',
    options: SpeakOptions,
    detail?: string
  ): void {
    if (options.preview) return
    emitSproutTelemetry({
      name: 'sprout_voice_line',
      ext1: result,
      ext2: options.role,
      ext3: detail
    })
  }
}

export const voicePlayer = new VoicePackPlayer()
