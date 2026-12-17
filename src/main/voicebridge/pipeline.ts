import { durationMsOf, rmsOf, wavToPcmAt } from './audio.js'
import { AUDIO_RATE, MAX_UTTERANCE_MS, MIN_UTTERANCE_MS } from './protocol.js'
import type { VoiceprintGuess } from '../../shared/voiceprint.js'

/**
 * 一轮对话：上行 PCM → 识别 → 生成回应 → 合成 PCM。
 *
 * 三个外部能力全部注入（transcribe / reply / synthesize），这样：
 * - 单测里换成假实现，不碰网络也不碰 PowerShell；
 * - 线上实现可以是「服务端腾讯云 ASR + 本地大模型 + 服务端 TTS」，
 *   也可以是「SAPI 兜底」，编排逻辑一份。
 *
 * 儿童场景的三道闸门在这里收口（方案 8.2）：
 * 1. 静音/太短的录音不送识别（省钱，也避免识别成乱七八糟的话）；
 * 2. 识别文本为空或只有标点时直接回「没听清」，不进模型；
 * 3. 回应文本统一做长度裁剪，防止模型输出长篇大论把终端播报撑爆。
 */

export class TurnError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryable = false
  ) {
    super(message)
    this.name = 'TurnError'
  }
}

export interface ReplyResult {
  text: string
  /** 终端表情：happy / thinking / neutral …（M3 用） */
  emotion?: string
}

export interface TurnDeps {
  /** 上行：16k 单声道 PCM，返回识别文本 */
  transcribe(pcm: Buffer): Promise<string>
  /** 生成回应：入参是孩子说的话，出参是要播报的文本；speaker 是这一轮认出来的人 */
  reply(text: string, speaker: VoiceprintGuess | null): Promise<ReplyResult>
  /** 合成：入参是要播的文本，返回 WAV（任意采样率，内部会转 16k） */
  synthesize(text: string): Promise<Buffer>
  /** 播报文本上限，默认 120 字（约 30 秒） */
  maxReplyChars?: number
  /** 静音判定阈值，默认 60（0–32767）；低于它认为没人说话 */
  silenceRms?: number
  /**
   * 实时识别的平行通道：listen 开始时建流、边说边推、松手拿 final。
   * 返回 null 表示电脑端没配云端，走 transcribe 整段识别。
   */
  createTranscriptStream?(handlers: { onPartial?: (text: string) => void }): {
    push(pcm: Buffer): void
    finish(): Promise<string>
    cancel(): void
  } | null
  /**
   * 圆整轮拦截：需要拿「这一轮录音本身」做别的事时用（M5 的背诵评测）。
   * 返回非空表示这一轮不走进识别，直接用它给的文本与回应。
   */
  intercept?(pcm: Buffer): Promise<{ transcript: string; reply: ReplyResult } | null>
  /**
   * 声纹认人：拿这一轮录音判断是谁在说话。
   * 返回 null 表示没开/没档案/认不出，调用方按默认孩子处理。
   */
  identify?(pcm: Buffer): Promise<VoiceprintGuess | null>
  /**
   * 上一句是「你是东东吗」这种等一个短回答的问题。
   * 孩子多半只回一个「是」，按 400ms 的最短时长会把这一句当噪音丢掉，所以放宽到 200ms。
   */
  expectShortAnswer?(): boolean
  log?(event: string, data?: Record<string, unknown>): void
}

export interface TurnResult {
  transcript: string
  reply: string
  emotion?: string
  /** 这一轮认出来是谁（没开声纹或没认出来时为 null/undefined） */
  speaker?: VoiceprintGuess | null
  /** 已转成 16k 单声道 PCM，可直接分帧下发 */
  pcm: Buffer
}

const DEFAULT_SILENCE_RMS = 60
const DEFAULT_MAX_REPLY_CHARS = 120
/** 等「是/不是」这种短回答时的最短时长：一个「是」大概 250–400ms */
const SHORT_ANSWER_MIN_MS = 200

function sentencesOnly(text: string): string {
  return text.replace(/[\s，。！？、,.!?~～…—-]+/g, '')
}

export async function runTurn(
  pcm: Buffer,
  deps: TurnDeps,
  options: { transcript?: string } = {}
): Promise<TurnResult> {
  const durationMs = durationMsOf(pcm, AUDIO_RATE)
  const shortAnswer = deps.expectShortAnswer?.() === true
  const minMs = shortAnswer ? SHORT_ANSWER_MIN_MS : MIN_UTTERANCE_MS
  if (durationMs < minMs) {
    throw new TurnError('TooShort', '按住说话的按钮说话，说完再松开')
  }
  if (durationMs > MAX_UTTERANCE_MS) {
    throw new TurnError('TooLong', `一次最多说 ${Math.round(MAX_UTTERANCE_MS / 1000)} 秒`)
  }
  const rms = rmsOf(pcm)
  if (rms < (deps.silenceRms ?? DEFAULT_SILENCE_RMS)) {
    deps.log?.('turn.silent', { rms, durationMs })
    throw new TurnError('NoSpeech', '好像没听到声音，靠近一点再说一次')
  }

  const startedAt = Date.now()
  /* 背诵评测这类「要录音本身」的场景先拦截，拦到了就跳过识别与生成 */
  const intercepted = deps.intercept ? await deps.intercept(pcm) : null
  if (intercepted) {
    const replyText = intercepted.reply.text.replace(/\s+/g, ' ').trim().slice(0, deps.maxReplyChars ?? DEFAULT_MAX_REPLY_CHARS)
    const wav = await deps.synthesize(replyText)
    const outPcm = wavToPcmAt(wav, AUDIO_RATE)
    if (!outPcm.length) throw new TurnError('EmptyAudio', '语音合成没有出声音', true)
    deps.log?.('turn.intercepted', { ms: Date.now() - startedAt, chars: replyText.length })
    return {
      transcript: intercepted.transcript,
      reply: replyText,
      emotion: intercepted.reply.emotion,
      pcm: outPcm
    }
  }
  /* 实时识别已经给了结果就不再调整段识别；流式失败时 options.transcript 是空串，自动回落 */
  const streamed = (options.transcript ?? '').trim()
  const transcript = streamed || (await deps.transcribe(pcm)).trim()
  if (streamed) deps.log?.('turn.stream-hit', { ms: Date.now() - startedAt, chars: streamed.length })
  if (!sentencesOnly(transcript)) {
    deps.log?.('turn.empty-transcript', { rms, durationMs, ms: Date.now() - startedAt })
    throw new TurnError('NoSpeech', '没听清，再说一遍好吗')
  }

  /* 声纹认人：认出来后面的话就按这个孩子算（数据、音色、称呼都跟着变） */
  let speaker: VoiceprintGuess | null = null
  if (deps.identify) {
    try {
      speaker = await deps.identify(pcm)
    } catch (error) {
      deps.log?.('turn.identify-failed', { error: error instanceof Error ? error.message : String(error) })
    }
  }

  const reply = await deps.reply(transcript, speaker)
  const maxChars = deps.maxReplyChars ?? DEFAULT_MAX_REPLY_CHARS
  const replyText = reply.text.replace(/\s+/g, ' ').trim().slice(0, maxChars)
  if (!replyText) throw new TurnError('EmptyReply', '这次没想到该说什么，再问一次吧', true)

  const wav = await deps.synthesize(replyText)
  const outPcm = wavToPcmAt(wav, AUDIO_RATE)
  if (!outPcm.length) throw new TurnError('EmptyAudio', '语音合成没有出声音', true)

  deps.log?.('turn.done', {
    ms: Date.now() - startedAt,
    rms,
    durationMs,
    transcriptChars: transcript.length,
    replyChars: replyText.length,
    // 认出来是谁：多个孩子共用一台终端时，这条能对上「这句话算谁头上」
    speaker: speaker?.childId ?? null,
    score: speaker ? Math.round(speaker.score * 1000) / 1000 : null,
    audioMs: durationMsOf(outPcm, AUDIO_RATE)
  })

  return { transcript, reply: replyText, emotion: reply.emotion, speaker, pcm: outPcm }
}
