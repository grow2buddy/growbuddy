import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import type { ServerConfig, SpeechConfig } from '../config.js'
import type { Repository } from '../db/repository.js'
import { authenticate } from '../auth/middleware.js'
import {
  MAX_AUDIO_SECONDS,
  MAX_REF_TEXT_CHARS,
  SoeError,
  evaluateSpeech,
  wavDurationSeconds
} from '../soe/client.js'
import { openSecret } from '../soe/secret.js'
import { finalizeRecite, summarizeRecite } from '../soe/score.js'

/** 单次请求体上限：90 秒 16k WAV ≈ 2.9MB，base64 后约 3.9MB */
const EVAL_BODY_LIMIT = 6 * 1024 * 1024
/** 免费额度有限，单设备每分钟最多评测 20 次，够一个孩子反复练 */
const DEVICE_WINDOW_MS = 60 * 1000
const DEVICE_MAX_PER_WINDOW = 20

interface SpeechRuntime extends SpeechConfig {
  source: 'settings' | 'env' | 'none'
}

/**
 * 后台配置（settings 表）优先于环境变量：
 * 家庭不想重启容器时，可以直接在管理后台填密钥。
 */
export function resolveSpeechConfig(repo: Repository, config: ServerConfig): SpeechRuntime {
  const env = config.speech
  const storedId = repo.getSetting('speech.secret_id', '')
  const storedKey = repo.getSetting('speech.secret_key', '')
  const storedAppId = repo.getSetting('speech.app_id', '')

  const secretId = (openSecret(storedId, config.sessionSecret) || env.secretId).trim()
  const secretKey = (openSecret(storedKey, config.sessionSecret) || env.secretKey).trim()
  const appId = (storedAppId || env.appId || '').trim()

  const enabledText = repo.getSetting('speech.enabled', '').trim()
  const enabled = enabledText ? /^(1|true|yes|on)$/i.test(enabledText) : env.enabled

  const coeff = Number(repo.getSetting('speech.score_coeff', '')) || env.scoreCoeff
  const passText = repo.getSetting('speech.pass_score', '').trim()
  const passScore = passText === '' ? env.passScore : Math.min(100, Math.max(0, Number(passText) || 0))
  const maxText = repo.getSetting('speech.max_seconds', '').trim()
  const maxSeconds = maxText === '' ? env.maxSeconds : Number(maxText) || env.maxSeconds

  const source: SpeechRuntime['source'] = storedId || storedKey ? 'settings' : env.secretId || env.secretKey ? 'env' : 'none'

  return {
    // 新版接口 SecretId / SecretKey / AppID 缺一不可
    enabled: enabled && Boolean(secretId && secretKey && appId),
    secretId,
    secretKey,
    appId,
    scoreCoeff: Math.min(4, Math.max(1, coeff)),
    passScore,
    maxSeconds: Math.min(MAX_AUDIO_SECONDS, Math.max(5, maxSeconds)),
    source
  }
}

function decodeAudio(value: unknown): Buffer | null {
  if (typeof value !== 'string' || !value) return null
  const base64 = value.replace(/^data:[^;]+;base64,/, '').trim()
  if (!base64) return null
  try {
    const buffer = Buffer.from(base64, 'base64')
    return buffer.length ? buffer : null
  } catch {
    return null
  }
}

function bodyOf(request: FastifyRequest): Record<string, unknown> {
  return (request.body ?? {}) as Record<string, unknown>
}

function friendlySoeMessage(error: SoeError): string {
  if (error.code === 'NotConfigured') return '服务端还没有配置语音评测密钥（SecretId / SecretKey / AppID），请让家长在后台填写'
  if (error.code === 'TooLong') return error.message
  if (error.code === 'BadAudio' || error.code === 'RefTextEmpty') return error.message
  if (error.code === 'Timeout' || error.code === 'NetworkError') return '语音评测没连上，检查一下网络再试'
  // 4003 / 4004 / 4007 等数字错误码在客户端里已经有对应文案
  return error.message || '这次录音没有评测成功，请再背一次'
}

export function registerSpeech(app: FastifyInstance, repo: Repository, config: ServerConfig): void {
  /** 设备级窗口计数，避免一次误触把免费额度刷光 */
  const windows = new Map<string, { startedAt: number; count: number }>()

  function allow(deviceId: string): boolean {
    const now = Date.now()
    const entry = windows.get(deviceId)
    if (!entry || now - entry.startedAt > DEVICE_WINDOW_MS) {
      windows.set(deviceId, { startedAt: now, count: 1 })
      return true
    }
    if (entry.count >= DEVICE_MAX_PER_WINDOW) return false
    entry.count += 1
    return true
  }

  app.get('/v1/speech/status', async (request, reply) => {
    const auth = authenticate(repo, request)
    if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })
    const speech = resolveSpeechConfig(repo, config)
    return {
      ok: true,
      provider: 'tencent-soe',
      enabled: speech.enabled,
      passScore: speech.passScore,
      maxSeconds: speech.maxSeconds,
      scoreCoeff: speech.scoreCoeff,
      configured: Boolean(speech.secretId && speech.secretKey && speech.appId)
    }
  })

  app.post(
    '/v1/speech/poem-eval',
    { bodyLimit: EVAL_BODY_LIMIT },
    async (request: FastifyRequest, reply: FastifyReply) => {
      const auth = authenticate(repo, request)
      if (!auth) return reply.code(401).send({ ok: false, error: '设备未配对' })

      const speech = resolveSpeechConfig(repo, config)
      if (!speech.enabled) {
        return reply.code(503).send({
          ok: false,
          code: 'speech_not_configured',
          error: '服务端还没有配置语音评测密钥（SecretId / SecretKey / AppID），请让家长在后台填写'
        })
      }
      if (!allow(auth.device.id)) {
        return reply.code(429).send({ ok: false, code: 'too_many', error: '背得太快啦，等一分钟再测一次' })
      }

      const body = bodyOf(request)
      const refText = typeof body.refText === 'string' ? body.refText.trim() : ''
      if (!refText) return reply.code(400).send({ ok: false, error: '缺少要评测的诗文' })
      if (refText.length > MAX_REF_TEXT_CHARS) {
        return reply
          .code(400)
          .send({ ok: false, error: `一次最多评测 ${MAX_REF_TEXT_CHARS} 个字，长诗可以分段背` })
      }
      const audio = decodeAudio(body.audio)
      if (!audio) return reply.code(400).send({ ok: false, error: '录音数据不完整，请重新录一次' })
      if (audio.length > speech.maxSeconds * 32000 + 44 + 1024) {
        return reply
          .code(413)
          .send({ ok: false, error: `录音超过 ${speech.maxSeconds} 秒，背到一半可以停下来再继续` })
      }
      if (wavDurationSeconds(audio) < 0.6) {
        return reply.code(400).send({ ok: false, error: '录音太短了，从头完整背一遍再交' })
      }

      const evalMode = body.evalMode === 1 ? 1 : 2
      const requestedPass = Number(body.passScore)
      const passScore =
        Number.isFinite(requestedPass) && requestedPass >= 0 && requestedPass <= 100
          ? requestedPass
          : speech.passScore

      try {
        const result = await evaluateSpeech(
          {
            secretId: speech.secretId,
            secretKey: speech.secretKey,
            appId: speech.appId,
            scoreCoeff: speech.scoreCoeff
          },
          {
            refText,
            audio,
            evalMode,
            sessionId: typeof body.sessionId === 'string' ? body.sessionId.slice(0, 80) : undefined
          },
          { timeoutMs: 25_000 }
        )

        // 打分收口：展示分不高于字级均分，有错字就压在过关线以下，
        // 这样「屏幕上的分数过线」和「每个字都背对了」永远是一致的。
        const summary = summarizeRecite(result.words, passScore)
        const verdict = finalizeRecite({
          suggestedScore: result.score,
          accuracy: result.accuracy,
          completion: result.completion,
          summary,
          passScore
        })
        app.log.info(
          {
            deviceId: auth.device.id,
            familyId: auth.familyId,
            score: verdict.score,
            suggestedScore: Math.round(result.score * 10) / 10,
            charAverage: Math.round((summary?.average ?? 0) * 10) / 10,
            blocking: verdict.blocking,
            weak: verdict.weak,
            chars: summary?.count ?? 0,
            completion: result.completion,
            fluency: result.fluency,
            pass: verdict.pass,
            sessionId: result.sessionId
          },
          'speech.poem-eval'
        )
        return {
          ok: true,
          provider: 'tencent-soe',
          score: verdict.score,
          suggestedScore: Math.round(result.score * 10) / 10,
          accuracy: verdict.accuracy,
          fluency: Math.round(result.fluency * 1000) / 1000,
          completion: Math.round(result.completion * 1000) / 1000,
          pass: verdict.pass,
          passScore,
          missCount: verdict.blocking,
          weakCount: verdict.weak,
          sessionId: result.sessionId,
          requestId: result.requestId,
          words: result.words
        }
      } catch (error) {
        if (error instanceof SoeError) {
          app.log.warn(
            { code: error.code, message: error.message, deviceId: auth.device.id },
            'speech.poem-eval failed'
          )
          return reply.code(502).send({
            ok: false,
            code: error.code,
            error: friendlySoeMessage(error),
            retryable: error.retryable
          })
        }
        app.log.error(error, 'speech.poem-eval error')
        return reply.code(500).send({ ok: false, error: '语音评测暂时不可用，请稍后再试' })
      }
    }
  )
}
