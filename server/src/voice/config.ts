import type { ServerConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { openSecret } from '../soe/secret.js'

/**
 * 语音对话（小芽）运行时配置。
 *
 * 密钥回退顺序：后台 voice.* → 后台 speech.*（同一账号，ASR/TTS 大多能直接复用）
 * → 环境变量 VOICE_* → 环境变量 SOE_*。任一层缺 AppID 都视为未配置：
 * 一句话识别与实时识别都要 AppID。
 *
 * 密钥只在服务端；电脑端与终端只拿设备令牌调 /v1/voice/*。
 */
export interface VoiceRuntime {
  enabled: boolean
  secretId: string
  secretKey: string
  appId: string
  asrEngine: string
  asrMaxSeconds: number
  ttsVoiceType: number
  ttsSampleRate: number
  ttsSpeed: number
  ttsVolume: number
  cache: boolean
  ratePerMinute: number
  moderation: boolean
  source: VoiceSource
}

/** settings=后台 voice 配置；speech-settings=复用后台评测配置；env=环境变量；none=未配置 */
export type VoiceSource = 'settings' | 'speech-settings' | 'env' | 'none'

function text(value: string | undefined): string {
  return (value ?? '').trim()
}

function bool(value: string | undefined, fallback: boolean): boolean {
  const trimmed = text(value)
  if (!trimmed) return fallback
  return /^(1|true|yes|on)$/i.test(trimmed)
}

function num(value: string | undefined, fallback: number, min: number, max: number): number {
  const trimmed = text(value)
  if (!trimmed) return fallback
  const parsed = Number(trimmed)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

export function resolveVoiceConfig(repo: Repository, config: ServerConfig): VoiceRuntime {
  const env = config.voice ?? {
    enabled: false,
    secretId: config.speech.secretId,
    secretKey: config.speech.secretKey,
    appId: config.speech.appId,
    asrEngine: '16k_zh',
    asrMaxSeconds: 55,
    ttsVoiceType: 502007,
    ttsSampleRate: 16000,
    ttsSpeed: -0.2,
    ttsVolume: 0,
    ratePerMinute: 20,
    moderation: false
  }

  const voiceId = openSecret(text(repo.getSetting('voice.secret_id', '')), config.sessionSecret)
  const voiceKey = openSecret(text(repo.getSetting('voice.secret_key', '')), config.sessionSecret)
  const voiceAppId = text(repo.getSetting('voice.app_id', ''))

  // 后台「语音评测」里存的同一套账号密钥（加密入库），语音对话直接复用
  const storedSpeechId = openSecret(text(repo.getSetting('speech.secret_id', '')), config.sessionSecret)
  const storedSpeechKey = openSecret(text(repo.getSetting('speech.secret_key', '')), config.sessionSecret)
  const storedSpeechAppId = text(repo.getSetting('speech.app_id', ''))

  const speechId = storedSpeechId || config.speech.secretId
  const speechKey = storedSpeechKey || config.speech.secretKey
  const speechAppId = storedSpeechAppId || config.speech.appId

  let secretId = ''
  let secretKey = ''
  let appId = ''
  let source: VoiceSource = 'none'

  if (voiceId && voiceKey && voiceAppId) {
    secretId = voiceId
    secretKey = voiceKey
    appId = voiceAppId
    source = 'settings'
  } else if (speechId && speechKey && speechAppId) {
    // 同一把账号密钥：后台只配了「语音评测」也能直接开语音对话
    secretId = speechId
    secretKey = speechKey
    appId = speechAppId
    source = storedSpeechId ? 'speech-settings' : 'env'
  } else if (env.secretId && env.secretKey && env.appId) {
    secretId = env.secretId
    secretKey = env.secretKey
    appId = env.appId
    source = 'env'
  }

  const enabledText = text(repo.getSetting('voice.enabled', ''))
  const enabled = enabledText ? bool(enabledText, false) : env.enabled

  return {
    // 开关打开 + 三样密钥齐全才算真的可用；后台显示「未开通」时前端不要提示能聊
    enabled: enabled && Boolean(secretId && secretKey && appId),
    secretId,
    secretKey,
    appId,
    asrEngine: text(repo.getSetting('voice.asr_engine', '')) || env.asrEngine,
    asrMaxSeconds: num(repo.getSetting('voice.asr_max_seconds', ''), env.asrMaxSeconds, 5, 60),
    ttsVoiceType: num(repo.getSetting('voice.tts_voice_type', ''), env.ttsVoiceType, 1, 999999),
    ttsSampleRate: num(repo.getSetting('voice.tts_sample_rate', ''), env.ttsSampleRate, 8000, 24000),
    ttsSpeed: num(repo.getSetting('voice.tts_speed', ''), env.ttsSpeed, -2, 2),
    ttsVolume: num(repo.getSetting('voice.tts_volume', ''), env.ttsVolume, -10, 10),
    // 固定话术缓存默认开：打卡成功、倒计时到点这类句子不该每次都花钱
    cache: bool(repo.getSetting('voice.tts_cache', ''), true),
    ratePerMinute: num(repo.getSetting('voice.rate_per_minute', ''), env.ratePerMinute, 1, 120),
    moderation: bool(repo.getSetting('voice.moderation', ''), env.moderation),
    source
  }
}
