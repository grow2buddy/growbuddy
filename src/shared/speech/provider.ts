/**
 * 语音能力的统一契约（纯类型 + 纯函数，不依赖 electron / node）。
 *
 * 为什么要这一层：以前 TTS 有三条互相不认识的路径（云端 / 本地 SAPI / 各处自己缓存），
 * 换一个引擎就要改三个调用点。这里把 provider 的形状、错误码、采样率口径固定下来，
 * 后续接开源 TTS 只需要新增一个 provider，不再动调用方。
 *
 * 内存口径：所有 provider 之间只传 PCM16 / 单声道 / 带 sampleRate 的裸数据；
 * WAV 只出现在传输边界（HTTP 设备播放、渲染层 <audio>、云端接口），
 * 编解码统一用这里的 encodeWav / decodeWav，避免各处各写一份头。
 */

/** 统一错误码：调用方只根据它决定「换下一个 provider」还是「直接告诉用户」 */
export type SpeechErrorCode =
  | 'NotConfigured'
  | 'Unavailable'
  | 'Timeout'
  | 'RateLimited'
  | 'BadAudio'
  | 'TooLong'
  | 'Upstream'

/** provider 错误：code 用于降级判断，message 是可以直接给家长看的中文 */
export class SpeechError extends Error {
  readonly code: SpeechErrorCode
  readonly retryable: boolean

  constructor(code: SpeechErrorCode, message: string, retryable = true) {
    super(message)
    this.name = 'SpeechError'
    this.code = code
    this.retryable = retryable
  }
}

/** 错误码的中文兜底说法；provider 自己能给更具体的话术时优先用 provider 的 */
export function speechErrorText(code: SpeechErrorCode): string {
  switch (code) {
    case 'NotConfigured':
      return '语音合成还没配置好'
    case 'Unavailable':
      return '这台电脑暂时没有可用的语音引擎'
    case 'Timeout':
      return '语音合成超时了'
    case 'RateLimited':
      return '语音合成调用太频繁，稍后再试'
    case 'BadAudio':
      return '语音合成返回的音频不对'
    case 'TooLong':
      return '这段语音太长了'
    case 'Upstream':
      return '语音服务刚才没应答'
  }
}

/** 内存里的音频：PCM16 / 单声道 */
export interface PcmAudio {
  /** 裸 PCM，16bit 小端，单声道 */
  pcm: Uint8Array
  sampleRate: number
}

export type TtsProviderId = 'cloud' | 'sherpa' | 'system-sapi'

/** 合成链的一步：cache 是内存缓存，其余是真正的 provider */
export type TtsChainStep = 'cache' | TtsProviderId

/** 家长端「合成引擎」三选一；auto 表示按合成链顺序走 */
export type TtsEngine = 'auto' | 'sherpa' | 'sapi'

export interface VoiceTtsSettings {
  /** 合成顺序，可调可删；默认 cache → cloud → sherpa → system-sapi */
  chain: TtsChainStep[]
  /** 语速倍率，0.5–2.0 */
  speed: number
  /** 选中的离线语音包 id；空表示没选 */
  modelId: string
  /** 语音包 manifest 地址；空表示没配置来源（此时 sherpa 直接按不可用处理） */
  modelManifestUrl: string
}

export const DEFAULT_VOICE_TTS_SETTINGS: VoiceTtsSettings = {
  chain: ['cache', 'cloud', 'sherpa', 'system-sapi'],
  speed: 1,
  modelId: '',
  modelManifestUrl: ''
}

const CHAIN_STEPS: TtsChainStep[] = ['cache', 'cloud', 'sherpa', 'system-sapi']

/**
 * 把设置里的脏值收敛成可用配置。
 *
 * - 老版本遗留取值（如 `edge`）过滤后一个 provider 都不剩时，回落默认链，避免带着脏数据进 NotConfigured；
 * - 用户主动把链路删空（`chain: []`）保持为空，交给调用方报 NotConfigured。
 */
export function normalizeVoiceTtsSettings(input: unknown): VoiceTtsSettings {
  const source = input && typeof input === 'object' ? (input as Partial<VoiceTtsSettings>) : {}
  const chain: TtsChainStep[] = []
  if (Array.isArray(source.chain)) {
    for (const step of source.chain) {
      if (typeof step !== 'string' || !CHAIN_STEPS.includes(step as TtsChainStep)) continue
      if (chain.includes(step as TtsChainStep)) continue
      chain.push(step as TtsChainStep)
    }
    // 传了非空 chain 但全是旧值/脏值：不能把用户卡在 NotConfigured，回落默认链
    if (source.chain.length > 0 && !chain.some((step) => step !== 'cache')) {
      chain.splice(0, chain.length, ...DEFAULT_VOICE_TTS_SETTINGS.chain)
    }
  } else {
    chain.push(...DEFAULT_VOICE_TTS_SETTINGS.chain)
  }
  const speed = Number(source.speed)
  return {
    chain,
    speed: Number.isFinite(speed) && speed >= 0.5 && speed <= 2 ? Math.round(speed * 100) / 100 : 1,
    modelId: typeof source.modelId === 'string' ? source.modelId.trim().slice(0, 80) : '',
    modelManifestUrl:
      typeof source.modelManifestUrl === 'string' ? source.modelManifestUrl.trim().slice(0, 500) : ''
  }
}

/** 合成引擎 → 要优先尝试的 provider；auto 返回 null 表示完全按 chain */
export function preferredTtsProvider(engine: TtsEngine | string | undefined): TtsProviderId | null {
  if (engine === 'sherpa') return 'sherpa'
  if (engine === 'sapi') return 'system-sapi'
  return null
}

/**
 * 按引擎偏好重排合成链：选中的 provider 提到最前，cache 永远在最前。
 * 其余步骤保持原顺序，这样「偏爱某引擎」和「降级链」不冲突。
 */
export function resolveTtsChain(
  chain: TtsChainStep[],
  engine: TtsEngine | string | undefined
): TtsChainStep[] {
  const preferred = preferredTtsProvider(engine)
  if (!preferred || !chain.includes(preferred)) return [...chain]
  const rest = chain.filter((step) => step !== preferred && step !== 'cache')
  return chain.includes('cache') ? ['cache', preferred, ...rest] : [preferred, ...rest]
}

/** provider 的对外能力声明：家长端只拿它做展示，不据此猜实现 */
export interface SpeechCapabilities {
  tts: boolean
  asr: boolean
  voiceprint: boolean
  eval: boolean
  /** 音频是否全程只在本机处理（云端 provider 为 false） */
  onDevice: boolean
  /** 是否支持边说边识别 */
  streamingAsr?: boolean
  /** 能直接产出的采样率；不在列表里的由调用方重采样 */
  sampleRates: number[]
}

export interface TtsRequest {
  text: string
  /** 目标采样率；provider 内部可以产出别的采样率，由路由统一重采样 */
  sampleRate: number
  /** 云端是腾讯云 VoiceType（数字字符串），sherpa 是说话人 sid */
  voice?: string
  modelId?: string
  speed?: number
}

export interface TtsResult extends PcmAudio {
  provider: TtsProviderId
  modelId?: string
  voice?: string
}

export interface TtsProvider {
  readonly id: TtsProviderId
  readonly label: string
  capabilities(): SpeechCapabilities
  synthesize(request: TtsRequest): Promise<TtsResult>
  /** 启动后 idle 预热；不下载模型，只加载已经在盘上的 */
  warm?(): Promise<void>
}

/** ASR 只包壳：本版不改识别行为，实现仍然走现有云端/本地链路 */
export type AsrProviderId = 'cloud' | 'sherpa'

export interface AsrRequest {
  audio: PcmAudio
  hotwords?: string[]
}

export interface AsrResult {
  text: string
  provider: AsrProviderId
}

export interface AsrProvider {
  readonly id: AsrProviderId
  capabilities(): SpeechCapabilities
  transcribe(request: AsrRequest): Promise<AsrResult>
}

/** 声纹只包壳：本版的实现仍是 sherpa-onnx 的 CAM++，行为不变 */
export type VoiceprintProviderId = 'sherpa'

export interface VoiceprintRequest {
  audio: PcmAudio
}

export interface VoiceprintResult {
  vector: number[]
  provider: VoiceprintProviderId
}

export interface VoiceprintProvider {
  readonly id: VoiceprintProviderId
  capabilities(): SpeechCapabilities
  embed(request: VoiceprintRequest): Promise<VoiceprintResult>
}

/** 语音评测只包壳：本版的实现仍是腾讯云 SOE（服务端持密钥） */
export type SpeechEvalProviderId = 'tencent-soe'

export interface SpeechEvalRequest {
  refText: string
  audio: PcmAudio
  sessionId?: string
}

export interface SpeechEvalResult {
  provider: SpeechEvalProviderId
  score: number
  pass: boolean
}

export interface SpeechEvalProvider {
  readonly id: SpeechEvalProviderId
  capabilities(): SpeechCapabilities
  evaluate(request: SpeechEvalRequest): Promise<SpeechEvalResult>
}

/** 合成链每一环的实时状态，家长端用它显示「为什么现在用的是云端」 */
export interface TtsProviderState {
  id: TtsProviderId
  label: string
  available: boolean
  reason?: string
}

/** 语音包状态：只暴露家长端需要的字段，不带本地绝对路径 */
export interface TtsModelStatus {
  id: string
  name: string
  installed: boolean
  verified: boolean
  /** 已安装文件总字节数 */
  sizeBytes?: number
  license?: string
  source?: string
  error?: string
}

export interface TtsStatus {
  chain: TtsChainStep[]
  /** 当前引擎偏好命中的 provider；auto 时为 null */
  preferred: TtsProviderId | null
  providers: TtsProviderState[]
  model: TtsModelStatus | null
  /** 最近一次合成实际用的 provider，便于家长端解释声音来源 */
  lastProvider?: TtsProviderId
  lastError?: string
}

/** 语音包 manifest 里的单个文件：sha256 + size 缺一不可，下载后必须校验通过 */
export interface TtsModelFile {
  path: string
  url: string
  sha256: string
  size: number
}

/** 语音包 manifest：license / source 必填，避免来源不明的模型被悄悄装进来 */
export interface TtsModelManifest {
  id: string
  name: string
  version: string
  license: string
  source: string
  homepage?: string
  files: TtsModelFile[]
  config: {
    model: string
    tokens: string
    dataDir?: string
    dictDir?: string
    lexicon?: string
    sampleRate?: number
  }
}

/** provider 无条件声明的最小信息，供 shared 层做筛选（不依赖具体实现） */
export function ttsCapabilities(onDevice: boolean, sampleRates: number[]): SpeechCapabilities {
  return { tts: true, asr: false, voiceprint: false, eval: false, onDevice, sampleRates }
}

/**
 * 缓存键：provider|modelId|voice|speed|sampleRate|textHash
 *
 * 为什么不只用文案：同一个孩子在云端 / 语音包 / 系统语音之间切过之后，
 * 只按文案命中会把上一个引擎的声音播出来（串音），所以引擎与音色都要进 key。
 */
export function ttsCacheKey(input: {
  provider: TtsProviderId | 'legacy'
  text: string
  sampleRate: number
  modelId?: string
  voice?: string | number
  speed?: number
}): string {
  const speed = Number.isFinite(input.speed) ? Math.round(Number(input.speed) * 100) / 100 : 1
  const voice = input.voice === undefined || input.voice === null || input.voice === '' ? '-' : String(input.voice)
  return [
    input.provider,
    input.modelId?.trim() || '-',
    voice,
    speed,
    input.sampleRate,
    textHash(input.text)
  ].join('|')
}

/** 文案归一化：空白折叠后做双种子 FNV-1a，得到 16 位十六进制 */
export function textHash(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim()
  const first = fnv1a(normalized, 0x811c9dc5)
  const second = fnv1a(normalized, 0x01000193)
  return `${first.toString(16).padStart(8, '0')}${second.toString(16).padStart(8, '0')}`
}

function fnv1a(text: string, seed: number): number {
  let hash = seed >>> 0
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

/** 编码成 44 字节头的 PCM16 WAV（传输边界用） */
export function encodeWav(audio: PcmAudio): Uint8Array {
  const { pcm, sampleRate } = audio
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new SpeechError('BadAudio', '音频采样率不对', false)
  }
  const buffer = new ArrayBuffer(44 + pcm.length)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  writeAscii(bytes, 0, 'RIFF')
  view.setUint32(4, 36 + pcm.length, true)
  writeAscii(bytes, 8, 'WAVE')
  writeAscii(bytes, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(bytes, 36, 'data')
  view.setUint32(40, pcm.length, true)
  bytes.set(pcm, 44)
  return bytes
}

/** 解码 WAV：只接受 PCM16，多声道下混成单声道；格式不对抛 BadAudio */
export function decodeWav(bytes: Uint8Array): PcmAudio {
  if (bytes.length < 44) throw new SpeechError('BadAudio', '音频文件不完整', false)
  if (ascii(bytes, 0, 4) !== 'RIFF' || ascii(bytes, 8, 12) !== 'WAVE') {
    throw new SpeechError('BadAudio', '不是有效的 WAV', false)
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 12
  let channels = 1
  let sampleRate = 0
  let bits = 16
  let dataStart = -1
  let dataLength = 0
  while (offset + 8 <= bytes.length) {
    const id = ascii(bytes, offset, offset + 4)
    const length = view.getUint32(offset + 4, true)
    const start = offset + 8
    if (id === 'fmt ' && length >= 16) {
      channels = view.getUint16(start + 2, true)
      sampleRate = view.getUint32(start + 4, true)
      bits = view.getUint16(start + 14, true)
    } else if (id === 'data') {
      dataStart = start
      dataLength = Math.min(length, Math.max(0, bytes.length - start))
    }
    offset = start + length + (length % 2)
  }
  if (dataStart < 0 || !sampleRate || !channels) {
    throw new SpeechError('BadAudio', 'WAV 里没有音频数据', false)
  }
  if (bits !== 16) throw new SpeechError('BadAudio', '只支持 16bit PCM', false)
  const raw = bytes.subarray(dataStart, dataStart + dataLength)
  if (channels === 1) return { pcm: raw, sampleRate }
  const frames = Math.floor(raw.length / (2 * channels))
  const mono = new Uint8Array(frames * 2)
  const rawView = new DataView(raw.buffer, raw.byteOffset, raw.byteLength)
  const monoView = new DataView(mono.buffer)
  for (let i = 0; i < frames; i += 1) {
    let sum = 0
    for (let c = 0; c < channels; c += 1) sum += rawView.getInt16((i * channels + c) * 2, true)
    monoView.setInt16(i * 2, Math.max(-32768, Math.min(32767, Math.round(sum / channels))), true)
  }
  return { pcm: mono, sampleRate }
}

/** Float32 [-1,1] → PCM16 */
export function pcm16FromFloat(samples: Float32Array): Uint8Array {
  const out = new Uint8Array(samples.length * 2)
  const view = new DataView(out.buffer)
  for (let i = 0; i < samples.length; i += 1) {
    const value = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(i * 2, Math.round(value < 0 ? value * 32768 : value * 32767), true)
  }
  return out
}

/**
 * 单声道 int16 线性插值重采样。
 * 先做 2 点平均当简易低通，避免 24k→16k 降采样时高频折回成金属声；
 * 儿童语音能量集中在 4kHz 以下，这点精度足够，也不值得为此引重采样库。
 */
export function resamplePcm16(pcm: Uint8Array, fromRate: number, toRate: number): Uint8Array {
  if (fromRate === toRate) return pcm
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || fromRate <= 0 || toRate <= 0) {
    throw new SpeechError('BadAudio', '音频采样率不对', false)
  }
  const input = new Int16Array(Math.floor(pcm.length / 2))
  const view = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  for (let i = 0; i < input.length; i += 1) input[i] = view.getInt16(i * 2, true)
  if (!input.length) return new Uint8Array(0)

  const filtered = new Float32Array(input.length)
  filtered[0] = input[0]
  for (let i = 1; i < input.length; i += 1) filtered[i] = (input[i - 1] + input[i]) / 2

  const ratio = fromRate / toRate
  const outLength = Math.max(1, Math.floor(input.length / ratio))
  const out = new Uint8Array(outLength * 2)
  const outView = new DataView(out.buffer)
  for (let n = 0; n < outLength; n += 1) {
    const pos = n * ratio
    const index = Math.floor(pos)
    const frac = pos - index
    const a = filtered[Math.min(index, filtered.length - 1)]
    const b = filtered[Math.min(index + 1, filtered.length - 1)]
    const value = Math.max(-32768, Math.min(32767, Math.round(a + (b - a) * frac)))
    outView.setInt16(n * 2, value, true)
  }
  return out
}

/** 把任意采样率的 PCM 转成目标采样率 */
export function pcmAt(audio: PcmAudio, sampleRate: number): PcmAudio {
  return { pcm: resamplePcm16(audio.pcm, audio.sampleRate, sampleRate), sampleRate }
}

function writeAscii(bytes: Uint8Array, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i)
}

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let text = ''
  for (let i = start; i < end && i < bytes.length; i += 1) text += String.fromCharCode(bytes[i])
  return text
}
