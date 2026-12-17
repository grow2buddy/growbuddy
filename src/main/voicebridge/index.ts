import type { VoiceprintGuess } from '../../shared/voiceprint.js'
import type { PcmAudio } from '../../shared/speech/provider.js'
import { SpeechError, encodeWav } from '../../shared/speech/provider.js'
import type { CloudVoice } from './cloud.js'
import { CloudVoiceError } from './cloud.js'
import { TtsCache } from './ttsCache.js'
import { AUDIO_RATE } from './protocol.js'
import { TurnError, type ReplyResult, type TurnDeps, type TurnResult } from './pipeline.js'
import { startVoiceServer, type VoiceServerHandle } from './server.js'

/**
 * voicebridge 装配层：把「云端 ASR/TTS + 模型回应 + 本地 SAPI 兜底 + 话术缓存」
 * 拼成一台服务器。main 进程只调 start()/stop()，不关心内部结构。
 *
 * 降级顺序（方案 6.2）：
 *   识别：云端一句话识别 → 失败直接报错（本地没有离线 ASR，不假装能听）
 *   合成：缓存命中 → 云端 TTS → 本地 SAPI（24k 重采样到 16k）
 */

export interface VoiceBridgeOptions {
  port?: number
  host?: string
  /** 云语音客户端；未配置时整个语音对话降级为「不可用」并给出原因 */
  cloud?: CloudVoice | null
  /** 生成回应（模型调用）；deviceId 用于按孩子切提示词与音色 */
  reply(deviceId: string, text: string, speaker?: VoiceprintGuess | null): Promise<ReplyResult>
  /**
   * 统一 TTS 路由（cache → cloud → sherpa → system-sapi）。
   * 传了它就完全交给 speech.tts，不再在桥里自己判云端/本地；
   * 不传时保留旧链路（云端 → localTts），供单测与最小注入使用。
   */
  tts?(input: { text: string; voiceType?: number; sampleRate: number }): Promise<
    PcmAudio & { provider: string; modelId?: string }
  >
  /** 统一 TTS 的缓存统计，交给家长端「语音」页展示 */
  ttsStats?(): { entries: number; bytes: number; hits: number; misses: number }
  /** 本地兜底合成，返回 WAV；不传则不启用兜底 */
  localTts?(text: string): Promise<Buffer>
  /**
   * 这个孩子该用的云端音色（腾讯云 VoiceType）；没配返回 undefined 用服务端默认。
   * childId 是这一轮声纹认出来的孩子，没认出来不传，由调用方回落到默认孩子。
   */
  voiceType?(deviceId: string, childId?: string | null): number | undefined
  /** 声纹认人：这一轮是谁在说话；返回 null 表示没开或认不出 */
  identify?(deviceId: string, pcm: Buffer): Promise<VoiceprintGuess | null>
  /** 校验设备；不传则只放行（测试用），实际由 main 注入配对校验 */
  authorize?(
    hello: { deviceId: string; deviceCode?: string },
    remoteAddress: string,
    token: string
  ): boolean
  /** 一轮说完：电脑端据此上报家长端对话记录（默认开，家长可关） */
  onTurn?(deviceId: string, info: TurnResult & { ms: number; audioMs: number }): void
  /** 拿这一轮录音做别的事（背诵评测）；返回 null 表示照常走识别 */
  interceptAudio?(deviceId: string, pcm: Buffer): Promise<{ transcript: string; reply: ReplyResult } | null>
  /** 刚问过「你是东东吗」还没等到回答：这一句允许更短的录音 */
  expectShortAnswer?(deviceId: string): boolean
  log?(event: string, data?: Record<string, unknown>): void
}

export interface VoiceBridgeStats {
  tts: { entries: number; bytes: number; hits: number; misses: number }
  connections: number
  source: 'cloud' | 'local-only'
}

export class VoiceBridge {
  private handle: VoiceServerHandle | null = null
  private readonly cache = new TtsCache()
  private readonly states = new Map<string, string>()
  /** 这一轮认出来是谁：合成音色要跟着人走，所以按设备记一下 */
  private readonly speakerOfDevice = new Map<string, string>()

  constructor(private readonly options: VoiceBridgeOptions) {}

  async start(): Promise<{ port: number }> {
    if (this.handle) return { port: this.handle.port }
    this.handle = await startVoiceServer({
      port: this.options.port ?? 8789,
      host: this.options.host ?? '0.0.0.0',
      authorize: (hello, remote, token) => this.options.authorize?.(hello, remote, token) ?? true,
      depsFor: (deviceId) => this.depsFor(deviceId),
      log: this.options.log,
      onStateChange: (deviceId, state) => {
        this.states.set(deviceId, state)
      },
      onTurn: (deviceId, info) => this.options.onTurn?.(deviceId, info)
    })
    this.options.log?.('bridge.started', { port: this.handle.port, cloud: Boolean(this.options.cloud) })
    return { port: this.handle.port }
  }

  async stop(): Promise<void> {
    const handle = this.handle
    this.handle = null
    this.states.clear()
    this.speakerOfDevice.clear()
    if (handle) await handle.close()
    this.options.log?.('bridge.stopped')
  }

  stats(): VoiceBridgeStats {
    return {
      tts: this.options.ttsStats?.() ?? this.cache.stats(),
      connections: this.handle?.connections() ?? 0,
      source: this.options.cloud ? 'cloud' : 'local-only'
    }
  }

  /** 终端界面要显示「我在听/说话中」，main 进程按需读这里 */
  stateOf(deviceId: string): string {
    return this.states.get(deviceId) ?? 'idle'
  }

  /**
   * 屋里有没有硬件终端正在听 / 想 / 说。
   *
   * 孩子端小芽用它退让：终端和小芽共用一套云端语音，两边同时开口就是两个
   * 孩子在说话。桌面 `desktop*` 与手机 `mobile:*` 自己的状态不算在内。
   */
  terminalBusy(): { deviceId: string; state: string } | null {
    for (const [deviceId, state] of this.states) {
      if (deviceId.startsWith('desktop') || deviceId.startsWith('mobile')) continue
      if (state === 'listening' || state === 'thinking' || state === 'speaking') {
        return { deviceId, state }
      }
    }
    return null
  }

  /**
   * 孩子端小芽：只识别，不生成回应。
   * 走的是与硬件终端同一份 deps（云端一句话识别 + 错误语义），
   * 但业务动作不在这里执行——渲染层拿识别文本去走界面同一份规则。
   */
  async transcribeFor(deviceId: string, pcm: Buffer): Promise<string> {
    return this.depsFor(deviceId).transcribe(pcm)
  }

  /**
   * 孩子端小芽：只合成。
   * 复用同一份 TtsCache 与「按孩子切音色」，所以孩子端听到的声音与终端一致。
   */
  async synthesizeFor(deviceId: string, text: string): Promise<Buffer> {
    return this.depsFor(deviceId).synthesize(text)
  }

  /** 最近一轮认出来的孩子（终端侧用；孩子端不需要声纹，仅供参考） */
  speakerOf(deviceId: string): string | null {
    return this.speakerOfDevice.get(deviceId) ?? null
  }

  private depsFor(deviceId: string): TurnDeps {
    const cloud = this.options.cloud ?? null
    const localTts = this.options.localTts
    const cache = this.cache
    const log = this.options.log

    return {
      transcribe: async (pcm) => {
        if (!cloud) {
          throw new TurnError('NotConfigured', '电脑端还没连上云端语音服务（服务端没配腾讯云密钥）')
        }
        try {
          return await cloud.transcribe(pcm)
        } catch (error) {
          if (error instanceof CloudVoiceError) {
            throw new TurnError(error.code, error.message, error.retryable)
          }
          throw new TurnError('AsrFailed', '识别失败了，再说一次试试', true)
        }
      },

      reply: (text, speaker) => this.options.reply(deviceId, text, speaker ?? null),

      intercept: (pcm) => this.options.interceptAudio?.(deviceId, pcm) ?? Promise.resolve(null),

      expectShortAnswer: () => this.options.expectShortAnswer?.(deviceId) === true,

      /* 声纹：先认人，认出来这一轮就按那个孩子算；认不准把候选交给上面问一句 */
      identify: async (pcm) => {
        if (!this.options.identify) return null
        const guess = await this.options.identify(deviceId, pcm)
        if (guess?.status === 'match' && guess.childId) this.speakerOfDevice.set(deviceId, guess.childId)
        else this.speakerOfDevice.delete(deviceId)
        return guess
      },

      /* M4：能用实时识别就用，建不起流返回 null，runTurn 自动回落整段识别 */
      createTranscriptStream: (handlers) => cloud?.openTranscriptStream(handlers) ?? null,

      synthesize: async (text) => {
        // 同一句话不同音色不能共用缓存，否则换了音色还播旧声音
        const speaker = this.speakerOfDevice.get(deviceId) ?? null
        const voiceType = this.options.voiceType?.(deviceId, speaker)
        if (voiceType) log?.('bridge.tts-voice', { device: deviceId, voiceType })
        if (this.options.tts) {
          try {
            const result = await this.options.tts({
              text,
              voiceType,
              sampleRate: AUDIO_RATE
            })
            log?.('bridge.tts', {
              device: deviceId,
              provider: result.provider,
              voiceType: voiceType ?? null
            })
            // 路由已经按调用方要求转成 16k；这里只把 PCM 包成 WAV 交给上层统一处理
            return Buffer.from(encodeWav({ pcm: result.pcm, sampleRate: result.sampleRate }))
          } catch (error) {
            if (error instanceof SpeechError) {
              throw new TurnError(error.code, error.message, error.retryable)
            }
            throw error
          }
        }
        const key = TtsCache.keyOf(text, voiceType ? String(voiceType) : 'default')
        const hit = cache.get(key)
        if (hit) {
          // 缓存里是 16k PCM，包成 WAV 交给上层统一处理
          return wrapPcm(hit)
        }
        if (cloud) {
          try {
            const wav = await cloud.synthesize(text, voiceType ? { voiceType } : {})
            cache.set(key, unwrapPcm(wav))
            return wav
          } catch (error) {
            log?.('bridge.tts-cloud-failed', {
              device: deviceId,
              code: error instanceof CloudVoiceError ? error.code : 'Unknown',
              error: error instanceof Error ? error.message : String(error)
            })
            if (!localTts) throw error
          }
        }
        if (!localTts) {
          throw new TurnError('NotConfigured', '没有可用的语音合成')
        }
        const wav = await localTts(text)
        cache.set(key, unwrapPcm(wav))
        return wav
      }
    }
  }
}

/** 把 16k PCM 包成 44 字节 WAV 头（缓存命中时用） */
function wrapPcm(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(16_000, 24)
  header.writeUInt32LE(32_000, 28)
  header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/** 取 WAV 的 PCM 部分；格式不对时原样返回，交给上层判断 */
function unwrapPcm(wav: Buffer): Buffer {
  if (wav.length > 44 && wav.toString('ascii', 0, 4) === 'RIFF') return wav.subarray(44)
  return wav
}

