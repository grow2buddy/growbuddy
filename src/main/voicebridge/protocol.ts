/**
 * 小芽语音会话协议（终端 ↔ 电脑端）。
 *
 * 设计取舍：报文形状沿用上游 xiaozhi-esp32 的 hello / listen / stt / tts 语义，
 * 这样固件那边的状态机可以照搬，不用为 GrowBuddy 另造一套；但**不引入**
 * 上游的 MQTT、OTA、设备激活，也不带 Opus —— 音频就是裸 PCM16LE 单声道 16k。
 *
 * 帧类型：
 * - 文本帧 = JSON 控制报文（本文件里的 ClientMessage / ServerMessage）
 * - 二进制帧 = 上行/下行的 PCM16LE 音频（16k、单声道、每帧 ≤ 3200 样本 = 200ms）
 *
 * 为什么音频不进 JSON：base64 会把带宽和 CPU 都翻一倍，WS 本身就有二进制帧。
 */

export const PROTOCOL_VERSION = 1
/** 上行音频格式：与腾讯云一句话识别输入、ES7210 采集完全一致 */
export const AUDIO_RATE = 16_000
/** 单帧上限 200ms，超过说明终端攒帧了，直接判坏帧 */
export const MAX_AUDIO_FRAME_SAMPLES = 3_200
/** 一句话上限 15 秒，与固件 PTT 缓冲一致 */
export const MAX_UTTERANCE_MS = 15_000
/** 太短的录音不送识别：一句话识别对 <300ms 基本只会瞎猜 */
export const MIN_UTTERANCE_MS = 400

export type ClientMessage =
  | { type: 'hello'; version: number; deviceId: string; deviceCode?: string; fw?: string; caps?: string[] }
  | { type: 'listen'; state: 'start' | 'stop' }
  | { type: 'abort' }
  | { type: 'ping'; ts?: number }
  /** 终端请电脑端合成一段播报（提醒到点）：音频从下行 notify 回来，不另开通道 */
  | { type: 'speak'; text: string }

export type ServerMessage =
  | { type: 'ready'; sessionId: string; audio: { rate: number; format: 'pcm16' } }
  | { type: 'state'; state: VoiceState }
  | { type: 'stt'; text: string; /** true = 边说边出的中间结果（M4 流式识别），终端可只显示不落库 */ partial?: boolean }
  | { type: 'reply'; text: string; emotion?: string }
  | { type: 'tts'; state: 'start' | 'stop'; rate?: number }
  /** 主动播报（提醒）：state=start 之后紧跟 PCM 二进制帧，state=stop 表示发完 */
  | { type: 'notify'; state: 'start' | 'stop'; text?: string }
  | { type: 'pong'; ts?: number }
  | { type: 'error'; code: string; message: string; retryable?: boolean }

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking'

export class ProtocolError extends Error {
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'ProtocolError'
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  return value as Record<string, unknown>
}

function cleanText(value: unknown, max: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max)
}

/**
 * 解析终端发来的文本帧。宽容处理未知字段（上游固件会带一堆额外字段），
 * 但类型不对、缺关键字段一律抛 ProtocolError：宁可回一条 error，也别猜。
 */
export function parseClientMessage(raw: string): ClientMessage {
  if (raw.length > 4096) throw new ProtocolError('FrameTooLarge', '控制报文过大')
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new ProtocolError('BadJson', '报文不是合法 JSON')
  }
  const body = asRecord(parsed)
  if (!body) throw new ProtocolError('BadJson', '报文必须是对象')
  const type = cleanText(body.type, 16)

  if (type === 'hello') {
    const version = Number(body.version)
    if (!Number.isInteger(version) || version <= 0) throw new ProtocolError('BadHello', 'hello 缺少协议版本')
    const deviceId = cleanText(body.deviceId, 64)
    if (!/^[A-Za-z0-9_.:-]{1,64}$/.test(deviceId)) throw new ProtocolError('BadHello', '设备 ID 不合法')
    const caps = Array.isArray(body.caps)
      ? body.caps.filter((item): item is string => typeof item === 'string').slice(0, 16)
      : []
    return {
      type: 'hello',
      version,
      deviceId,
      deviceCode: cleanText(body.deviceCode, 16) || undefined,
      fw: cleanText(body.fw, 24) || undefined,
      caps
    }
  }
  if (type === 'listen') {
    const state = cleanText(body.state, 8)
    if (state !== 'start' && state !== 'stop') throw new ProtocolError('BadListen', 'listen 只接受 start / stop')
    return { type: 'listen', state }
  }
  if (type === 'abort') return { type: 'abort' }
  if (type === 'speak') {
    // 提醒文本会原样进 TTS，限长避免一句报文顶满帧上限
    const text = cleanText(body.text, 200)
    if (!text) throw new ProtocolError('BadSpeak', 'speak 缺少要播报的文本')
    return { type: 'speak', text }
  }
  if (type === 'ping') {
    const ts = Number(body.ts)
    return { type: 'ping', ts: Number.isFinite(ts) ? ts : undefined }
  }
  throw new ProtocolError('UnknownType', `不认识的报文类型：${type || '(空)'}`)
}

export function encodeMessage(message: ServerMessage): string {
  return JSON.stringify(message)
}

/** 上行 PCM 帧校验：必须是 2 字节对齐、且不超过 200ms */
export function checkAudioFrame(byteLength: number): void {
  if (byteLength <= 0) throw new ProtocolError('BadAudio', '空音频帧')
  if (byteLength % 2 !== 0) throw new ProtocolError('BadAudio', 'PCM16 帧必须是偶数字节')
  if (byteLength > MAX_AUDIO_FRAME_SAMPLES * 2) {
    throw new ProtocolError('BadAudio', `单帧超过 ${MAX_AUDIO_FRAME_SAMPLES * 2} 字节`)
  }
}
