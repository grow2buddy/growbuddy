/**
 * WAV / PCM 小工具：全纯函数，服务 voicebridge 的三个地方——
 * 1. 把终端上行的裸 PCM 包成 WAV 交给云端一句话识别（它只收文件格式）；
 * 2. 把云端 TTS 的 16k WAV 拆成 PCM 分帧下发；
 * 3. 把本地 SAPI 的 24k WAV 重采样到 16k，作为云端失败时的兜底。
 */

export interface WavInfo {
  sampleRate: number
  channels: number
  bits: number
  /** data 块第一个字节在 buffer 里的偏移 */
  dataStart: number
  /** data 块长度 */
  dataLength: number
}

function readChunks(buffer: Buffer): { id: string; start: number; length: number }[] {
  const chunks: { id: string; start: number; length: number }[] = []
  let offset = 12
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4)
    const length = buffer.readUInt32LE(offset + 4)
    chunks.push({ id, start: offset + 8, length })
    // chunk 长度是奇数时后面还有一个补位字节
    offset += 8 + length + (length % 2)
  }
  return chunks
}

export function readWavInfo(buffer: Buffer): WavInfo | null {
  if (buffer.length < 44) return null
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null
  const chunks = readChunks(buffer)
  const fmt = chunks.find((chunk) => chunk.id === 'fmt ')
  const data = chunks.find((chunk) => chunk.id === 'data')
  if (!fmt || !data || fmt.length < 16) return null
  const channels = buffer.readUInt16LE(fmt.start + 2)
  const sampleRate = buffer.readUInt32LE(fmt.start + 4)
  const bits = buffer.readUInt16LE(fmt.start + 14)
  const dataStart = data.start
  const dataLength = Math.min(data.length, Math.max(0, buffer.length - dataStart))
  if (!channels || !sampleRate || !bits) return null
  return { sampleRate, channels, bits, dataStart, dataLength }
}

/** 取 PCM 数据（跳过 WAV 头） */
export function pcmOfWav(buffer: Buffer): { info: WavInfo; pcm: Buffer } {
  const info = readWavInfo(buffer)
  if (!info) throw new Error('不是有效的 WAV')
  if (info.bits !== 16) throw new Error('只支持 16bit PCM')
  return { info, pcm: buffer.subarray(info.dataStart, info.dataStart + info.dataLength) }
}

export function buildWav(pcm: Buffer, sampleRate: number, channels = 1, bits = 16): Buffer {
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(channels, 22)
  header.writeUInt32LE(sampleRate, 24)
  header.writeUInt32LE(sampleRate * channels * (bits / 8), 28)
  header.writeUInt16LE(channels * (bits / 8), 32)
  header.writeUInt16LE(bits, 34)
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}

/**
 * 单声道 int16 线性插值重采样。
 * 先做 2 点平均当简易低通，避免 24k→16k 降采样时高频折回成刺耳的金属声；
 * 儿童语音内容集中在 4kHz 以下，这点精度足够，也不值得为它引重采样库。
 */
export function resamplePcm(pcm: Buffer, fromRate: number, toRate: number): Buffer {
  if (fromRate === toRate) return pcm
  const input = new Int16Array(pcm.length / 2)
  for (let i = 0; i < input.length; i++) input[i] = pcm.readInt16LE(i * 2)
  if (input.length === 0) return Buffer.alloc(0)

  const filtered = new Float32Array(input.length)
  filtered[0] = input[0]
  for (let i = 1; i < input.length; i++) filtered[i] = (input[i - 1] + input[i]) / 2

  const ratio = fromRate / toRate
  const outLength = Math.max(1, Math.floor(input.length / ratio))
  const out = Buffer.alloc(outLength * 2)
  for (let n = 0; n < outLength; n++) {
    const pos = n * ratio
    const index = Math.floor(pos)
    const frac = pos - index
    const a = filtered[Math.min(index, filtered.length - 1)]
    const b = filtered[Math.min(index + 1, filtered.length - 1)]
    const value = Math.max(-32768, Math.min(32767, Math.round(a + (b - a) * frac)))
    out.writeInt16LE(value, n * 2)
  }
  return out
}

/** 任意采样率 WAV → 指定采样率的单声道 PCM（供下发用） */
export function wavToPcmAt(buffer: Buffer, targetRate: number): Buffer {
  const { info, pcm } = pcmOfWav(buffer)
  if (info.channels === 1) return resamplePcm(pcm, info.sampleRate, targetRate)
  // 双声道取平均下混，再重采样
  const frames = pcm.length / (2 * info.channels)
  const mono = Buffer.alloc(frames * 2)
  for (let i = 0; i < frames; i++) {
    let sum = 0
    for (let c = 0; c < info.channels; c++) sum += pcm.readInt16LE((i * info.channels + c) * 2)
    mono.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(sum / info.channels))), i * 2)
  }
  return resamplePcm(mono, info.sampleRate, targetRate)
}

/** 均方根，0–32767；用来判断这段录音到底有没有人说话 */
export function rmsOf(pcm: Buffer): number {
  const samples = pcm.length / 2
  if (!samples) return 0
  let sum = 0
  for (let i = 0; i < samples; i++) {
    const value = pcm.readInt16LE(i * 2)
    sum += value * value
  }
  return Math.round(Math.sqrt(sum / samples))
}

export function durationMsOf(pcm: Buffer, rate: number): number {
  return Math.round((pcm.length / 2 / rate) * 1000)
}

/** 按下发帧大小切片（默认 3200 样本 = 200ms） */
export function slicePcm(pcm: Buffer, samplesPerFrame = 3200): Buffer[] {
  const bytes = samplesPerFrame * 2
  const frames: Buffer[] = []
  for (let offset = 0; offset < pcm.length; offset += bytes) {
    frames.push(pcm.subarray(offset, Math.min(offset + bytes, pcm.length)))
  }
  return frames
}
