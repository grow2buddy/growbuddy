/**
 * 古诗脱稿背诵用的轻量 WAV 录音器（桌面 Electron 与手机 / 平板 WebView 共用）。
 *
 * 腾讯云 SOE 要求 16k / 16bit / 单声道，所以这里：
 * 1. 用 getUserMedia 拿麦克风；
 * 2. 用 ScriptProcessor 收集 PCM（避开 MediaRecorder 的 webm/opus）；
 * 3. 线性插值重采样到 16k，编码成 44 字节头的 WAV，再转 base64。
 *
 * 放在 shared 里是为了两端一套实现；DOM 类型用最小接口声明，
 * 避免 Node 侧（tsconfig.node.json 没有 DOM lib）类型检查失败。
 */

export const RECITE_SAMPLE_RATE = 16000
/** 16k 16bit 单声道每秒字节数 */
const BYTES_PER_SECOND = RECITE_SAMPLE_RATE * 2

export interface WavRecording {
  /** 不带 data: 前缀的 base64 WAV */
  base64: string
  bytes: number
  durationMs: number
  sampleRate: number
  /** 整段几乎没有声音（麦克风被静音或离得太远） */
  silent: boolean
}

export interface RecorderOptions {
  maxSeconds?: number
  /** 每 200ms 回报一次已录时长 */
  onTick?: (elapsedMs: number) => void
  /** 到达上限时回调，调用方应停止录音 */
  onLimit?: () => void
  /** 实时音量（0~1，约 10 次/秒），用来驱动音量条 */
  onLevel?: (level: number, peak: number) => void
}

type AnyAudioContext = {
  sampleRate: number
  state: string
  currentTime: number
  destination: unknown
  createMediaStreamSource: (stream: unknown) => { connect: (node: unknown) => void; disconnect: () => void }
  createScriptProcessor: (size: number, inputs: number, outputs: number) => {
    onaudioprocess: ((event: { inputBuffer: { getChannelData: (channel: number) => Float32Array } }) => void) | null
    connect: (node: unknown) => void
    disconnect: () => void
  }
  createGain: () => { gain: { value: number }; connect: (node: unknown) => void; disconnect: () => void }
  close: () => Promise<void>
  resume: () => Promise<void>
}

/** 是否具备录音能力（没有麦克风权限时 start 会给出更具体的原因） */
export function canRecordVoice(): boolean {
  const nav = (globalThis as { navigator?: { mediaDevices?: { getUserMedia?: unknown } } }).navigator
  return typeof nav?.mediaDevices?.getUserMedia === 'function'
}

function acquireContext(): AnyAudioContext | null {
  const scope = globalThis as {
    AudioContext?: new () => AnyAudioContext
    webkitAudioContext?: new () => AnyAudioContext
  }
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext
  return Ctor ? new Ctor() : null
}

/** 线性插值重采样，够用且不引入依赖 */
export function resampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === RECITE_SAMPLE_RATE) return input
  const ratio = inputRate / RECITE_SAMPLE_RATE
  const length = Math.max(1, Math.floor(input.length / ratio))
  const output = new Float32Array(length)
  for (let index = 0; index < length; index += 1) {
    const position = index * ratio
    const before = Math.floor(position)
    const after = Math.min(before + 1, input.length - 1)
    const weight = position - before
    output[index] = input[before] * (1 - weight) + input[after] * weight
  }
  return output
}

/** 16bit PCM 单声道 WAV */
export function encodeWav(samples: Float32Array, sampleRate = RECITE_SAMPLE_RATE): Uint8Array {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const writeText = (offset: number, text: string): void => {
    for (let index = 0; index < text.length; index += 1) {
      view.setUint8(offset + index, text.charCodeAt(index))
    }
  }
  writeText(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // 单声道
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byteRate
  view.setUint16(32, 2, true) // blockAlign
  view.setUint16(34, 16, true) // bits
  writeText(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  let offset = 44
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]))
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
    offset += 2
  }
  return new Uint8Array(buffer)
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    const slice = bytes.subarray(offset, Math.min(offset + chunk, bytes.length))
    binary += String.fromCharCode(...slice)
  }
  const scope = globalThis as { btoa?: (input: string) => string }
  if (scope.btoa) return scope.btoa(binary)
  // Node 环境（测试）兜底
  const bufferCtor = (globalThis as { Buffer?: { from: (input: string, encoding: string) => { toString: (encoding: string) => string } } }).Buffer
  return bufferCtor ? bufferCtor.from(binary, 'binary').toString('base64') : ''
}

function mergeChunks(chunks: Float32Array[], total: number): Float32Array {
  const merged = new Float32Array(total)
  let offset = 0
  for (const chunk of chunks) {
    merged.set(chunk, offset)
    offset += chunk.length
  }
  return merged
}

/** 峰值电平，判断是不是压根没说话 */
function peakLevel(samples: Float32Array): number {
  let peak = 0
  for (let index = 0; index < samples.length; index += 16) {
    const value = Math.abs(samples[index])
    if (value > peak) peak = value
  }
  return peak
}

/**
 * 把一段音频的 RMS 换成 0~1 的音量条刻度。
 * 用 dBFS 而不是原始振幅：-55dB 以下算静音、-5dB 接近满格，
 * 这样正常说话的起伏在条上看得出来，不会一直贴着 0 或一直顶格。
 */
export function levelFromRms(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0.0006) return 0
  const db = 20 * Math.log10(rms)
  return Math.max(0, Math.min(1, (db + 55) / 50))
}

/** 一块 PCM 的 RMS（隔点采样，够实时用且省 CPU） */
function rmsOfBlock(samples: Float32Array): { rms: number; peak: number } {
  let sum = 0
  let peak = 0
  let count = 0
  for (let index = 0; index < samples.length; index += 2) {
    const value = samples[index]
    sum += value * value
    const abs = Math.abs(value)
    if (abs > peak) peak = abs
    count += 1
  }
  return { rms: count > 0 ? Math.sqrt(sum / count) : 0, peak }
}

export class WavRecorder {
  private context: AnyAudioContext | null = null
  private stream: { getTracks: () => { stop: () => void }[] } | null = null
  private source: { connect: (node: unknown) => void; disconnect: () => void } | null = null
  private processor: {
    onaudioprocess: ((event: { inputBuffer: { getChannelData: (channel: number) => Float32Array } }) => void) | null
    connect: (node: unknown) => void
    disconnect: () => void
  } | null = null
  private gain: { gain: { value: number }; connect: (node: unknown) => void; disconnect: () => void } | null = null
  private chunks: Float32Array[] = []
  private total = 0
  private inputRate = RECITE_SAMPLE_RATE
  private startedAt = 0
  private ticker: ReturnType<typeof setInterval> | null = null
  private readonly maxSeconds: number
  private closed = false
  /** 平滑后的音量（0~1），供界面逐帧读取 */
  private level = 0
  private peak = 0
  private lastLevelAt = 0

  constructor(private readonly options: RecorderOptions = {}) {
    // 新版 SOE 录音模式一次最多 60 秒，留 5 秒余量
    this.maxSeconds = Math.min(60, Math.max(10, options.maxSeconds ?? 55))
  }

  get elapsedMs(): number {
    return this.startedAt ? Date.now() - this.startedAt : 0
  }

  get maxMs(): number {
    return this.maxSeconds * 1000
  }

  /** 当前音量 0~1（上升快、回落慢，看起来不抖） */
  get currentLevel(): number {
    return this.level
  }

  /** 当前峰值 0~1，接近 1 说明贴太近、爆音了 */
  get currentPeak(): number {
    return this.peak
  }

  async start(): Promise<void> {
    if (this.context) return
    const nav = (globalThis as {
      navigator?: { mediaDevices?: { getUserMedia: (constraints: unknown) => Promise<unknown> } }
    }).navigator
    if (!nav?.mediaDevices?.getUserMedia) {
      throw new Error('这台设备不支持录音，请换一台设备或检查浏览器权限')
    }
    this.stream = (await nav.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      },
      video: false
    })) as { getTracks: () => { stop: () => void }[] }

    const context = acquireContext()
    if (!context) {
      this.stopTracks()
      throw new Error('当前环境无法创建录音通道')
    }
    this.context = context
    if (context.state === 'suspended') await context.resume().catch(() => undefined)
    this.inputRate = context.sampleRate || 48000

    this.source = context.createMediaStreamSource(this.stream)
    this.processor = context.createScriptProcessor(4096, 1, 1)
    this.processor.onaudioprocess = (event) => {
      if (this.closed) return
      const data = event.inputBuffer.getChannelData(0)
      this.chunks.push(new Float32Array(data))
      this.total += data.length
      this.sampleLevel(data)
    }
    // 必须接到 destination 才回调；用 0 增益避免把自己的声音外放出来
    this.gain = context.createGain()
    this.gain.gain.value = 0
    this.source.connect(this.processor)
    this.processor.connect(this.gain)
    this.gain.connect(context.destination)

    this.startedAt = Date.now()
    this.chunks = []
    this.total = 0
    this.ticker = setInterval(() => {
      const elapsed = this.elapsedMs
      this.options.onTick?.(elapsed)
      if (elapsed >= this.maxMs) this.options.onLimit?.()
    }, 200)
  }

  /**
   * 倒计时结束、孩子真的开口时才调用：把准备阶段的音频和计时都丢掉重来，
   * 免得 3、2、1 那段静音占掉时长、拉低评分。
   */
  restart(): void {
    if (!this.context || this.closed) return
    this.chunks = []
    this.total = 0
    this.startedAt = Date.now()
    this.level = 0
    this.peak = 0
  }

  /** 每块 PCM 更新一次音量；节流到约 10 次/秒回调，界面逐帧读 getter 即可 */
  private sampleLevel(data: Float32Array): void {
    const { rms, peak } = rmsOfBlock(data)
    const next = levelFromRms(rms)
    // 上升立刻跟、回落慢慢收，音量条才不闪
    this.level = next > this.level ? next : this.level * 0.72 + next * 0.28
    this.peak = Math.max(next, this.peak * 0.9)
    const now = Date.now()
    if (now - this.lastLevelAt < 100) return
    this.lastLevelAt = now
    this.options.onLevel?.(this.level, this.peak)
  }

  private stopTracks(): void {
    try {
      this.stream?.getTracks().forEach((track) => track.stop())
    } catch {
      // 忽略
    }
    this.stream = null
  }

  private teardown(): void {
    if (this.ticker) clearInterval(this.ticker)
    this.ticker = null
    try {
      this.processor?.disconnect()
      this.source?.disconnect()
      this.gain?.disconnect()
    } catch {
      // 忽略
    }
    this.processor = null
    this.source = null
    this.gain = null
    this.stopTracks()
    const context = this.context
    this.context = null
    void context?.close().catch(() => undefined)
  }

  /** 停止并返回 WAV；太短或全程静音时 silent / durationMs 供调用方提示 */
  async stop(): Promise<WavRecording> {
    const durationMs = this.elapsedMs
    this.closed = true
    this.teardown()
    const merged = mergeChunks(this.chunks, this.total)
    const samples = resampleTo16k(merged, this.inputRate)
    const wav = encodeWav(samples, RECITE_SAMPLE_RATE)
    return {
      base64: bytesToBase64(wav),
      bytes: wav.length,
      durationMs: Math.min(durationMs, Math.round((samples.length / RECITE_SAMPLE_RATE) * 1000)),
      sampleRate: RECITE_SAMPLE_RATE,
      silent: peakLevel(samples) < 0.004
    }
  }

  /** 放弃这次录音，不产出结果 */
  cancel(): void {
    this.closed = true
    this.chunks = []
    this.total = 0
    this.teardown()
    this.startedAt = 0
  }
}

export { BYTES_PER_SECOND }
