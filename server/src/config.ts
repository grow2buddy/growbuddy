import { resolve } from 'node:path'

/**
 * 语音评测（腾讯云智聆 SOE）配置。
 * 密钥只留在服务端：客户端只调用 /v1/speech/*，永远拿不到 SecretId / SecretKey。
 */
export interface SpeechConfig {
  enabled: boolean
  secretId: string
  secretKey: string
  /** 控制台 API 密钥页面里的 AppID（新版接口放在 URL 路径，必填） */
  appId: string
  /** 苛刻指数 1.0（儿童宽松）– 4.0（成人严格） */
  scoreCoeff: number
  /** 过关分数线 0–100 */
  passScore: number
  /** 单次录音最长秒数（WAV 16k 16bit 单声道） */
  maxSeconds: number
}

export interface ServerConfig {
  port: number
  host: string
  dataDir: string
  dbPath: string
  sessionSecret: string
  allowRegistration: boolean
  registrationInviteCode: string
  allowedOrigins: string[]
  adminUiDir: string
  speech: SpeechConfig
  /** 语音对话（腾讯云 ASR / TTS）环境变量回退值；未配置时用内置默认 */
  voice?: VoiceEnvConfig
}

/**
 * 语音对话（小芽）：ASR 一句话识别 + TTS 语音合成。
 * 密钥与 SOE 同账号，环境变量留空时回退 SOE_*，这样一套账号密钥能同时喂三个服务。
 */
export interface VoiceEnvConfig {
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
  ratePerMinute: number
  moderation: boolean
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback
  return /^(1|true|yes|on)$/i.test(value)
}

function parseNumber(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return fallback
  return Math.min(max, Math.max(min, parsed))
}

function loadSpeechConfig(): SpeechConfig {
  const secretId = (process.env.SOE_SECRET_ID || '').trim()
  const secretKey = (process.env.SOE_SECRET_KEY || '').trim()
  const appId = (process.env.SOE_APP_ID || '').trim()
  const scoreCoeff = parseNumber(process.env.SOE_SCORE_COEFF, 1.4, 1, 4)
  return {
    // 三样都齐了才算配好；新版接口少了 AppID 一定调不通
    enabled: parseBoolean(process.env.SOE_ENABLED, Boolean(secretId && secretKey && appId)),
    secretId,
    secretKey,
    appId,
    scoreCoeff,
    passScore: parseNumber(process.env.SOE_PASS_SCORE, 90, 0, 100),
    // 录音模式一次最多 60 秒，留点余量
    maxSeconds: parseNumber(process.env.SOE_MAX_SECONDS, 55, 5, 60)
  }
}

function loadVoiceConfig(): VoiceEnvConfig {
  const secretId = (process.env.VOICE_SECRET_ID || process.env.SOE_SECRET_ID || '').trim()
  const secretKey = (process.env.VOICE_SECRET_KEY || process.env.SOE_SECRET_KEY || '').trim()
  const appId = (process.env.VOICE_APP_ID || process.env.SOE_APP_ID || '').trim()
  return {
    enabled: parseBoolean(process.env.VOICE_ENABLED, Boolean(secretId && secretKey && appId)),
    secretId,
    secretKey,
    appId,
    asrEngine: (process.env.VOICE_ASR_ENGINE || '16k_zh').trim(),
    asrMaxSeconds: parseNumber(process.env.VOICE_ASR_MAX_SECONDS, 55, 5, 60),
    // 502007 智小虎：聊天童声、大模型音色、支持 24k，孩子听得进去
    ttsVoiceType: parseNumber(process.env.VOICE_TTS_VOICE_TYPE, 502007, 1, 999999),
    ttsSampleRate: parseNumber(process.env.VOICE_TTS_SAMPLE_RATE, 16000, 8000, 24000),
    // 儿童可略慢：-0.2 比默认慢一点，听得清
    ttsSpeed: parseNumber(process.env.VOICE_TTS_SPEED, -0.2, -2, 2),
    ttsVolume: parseNumber(process.env.VOICE_TTS_VOLUME, 0, -10, 10),
    ratePerMinute: parseNumber(process.env.VOICE_RATE_PER_MINUTE, 20, 1, 120),
    moderation: parseBoolean(process.env.VOICE_MODERATION, false)
  }
}

export function loadConfig(): ServerConfig {
  const dataDir = resolve(process.env.DATA_DIR || './data')
  const secret = process.env.SESSION_SECRET || ''
  if (!secret || secret.length < 16) {
    throw new Error('SESSION_SECRET 必须设置，且至少 16 个字符')
  }
  return {
    port: Number(process.env.PORT) || 8787,
    host: process.env.HOST || '0.0.0.0',
    dataDir,
    dbPath: resolve(dataDir, 'growup-accounts.db'),
    sessionSecret: secret,
    allowRegistration: parseBoolean(process.env.ALLOW_REGISTRATION, false),
    registrationInviteCode: process.env.REGISTRATION_INVITE_CODE || '',
    allowedOrigins: (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
    adminUiDir: resolve(process.env.ADMIN_UI_DIR || process.cwd(), 'admin-ui'),
    speech: loadSpeechConfig(),
    voice: loadVoiceConfig()
  }
}
